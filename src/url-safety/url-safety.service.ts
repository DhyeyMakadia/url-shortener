import {
  ForbiddenException,
  GoneException,
  Injectable,
  Logger,
  OnModuleInit,
} from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { Interval } from '@nestjs/schedule';
import { randomUUID } from 'node:crypto';
import { CLS_KEYS, URL_SAFETY_CACHE } from '../common/constants.js';
import { sleep } from '../common/functions.js';
import { SharedCache } from '../instance-coordination/cache/shared.cache.js';
import { getDefaultRestrictionRules } from './default-restriction-rules.constants.js';
import { PolicyRepository } from './policy.repository.js';
import {
  CompiledRestrictionRules,
  compileRestrictionRules,
  evaluateRestrictionRules,
} from './restriction.evaluator.js';
import { RestrictionRule, RestrictionWarning } from './url-safety.types.js';
import { inspect } from 'node:util';
import { SharedPubSub } from '../instance-coordination/pub-sub/shared.pub-sub.js';
import { SharedLock } from '../instance-coordination/lock/shared.lock.js';
import {
  RESTRICTION_ACTION,
  RESTRICTION_MESSAGES,
  RESTRICTION_WARNING,
} from './url-safety.constants.js';
import { ClsService } from 'nestjs-cls';

const LOCK_ATTEMPTS = 20;
const LOCK_RETRY_DELAY_MS = 250;

@Injectable()
export class UrlSafetyService implements OnModuleInit {
  private readonly logger = new Logger(UrlSafetyService.name);
  private readonly defaults: RestrictionRule[];
  private readonly cacheTtlMs: number;

  private compiled: CompiledRestrictionRules;
  private version: string | null = null;

  private localChanges = 0;
  private publishedChanges = 0;

  private syncing: Promise<void> | null = null;
  private resync = false;
  private degraded = false;

  constructor(
    private readonly policyRepository: PolicyRepository,
    private readonly cache: SharedCache,
    private readonly pubSub: SharedPubSub,
    private readonly lock: SharedLock,
    private readonly cls: ClsService,
    config: ConfigService,
  ) {
    this.defaults = getDefaultRestrictionRules(config.getOrThrow('BASE_URL'));
    this.compiled = compileRestrictionRules(this.defaults);

    const ttl = Number(config.get('URL_SAFETY_CACHE_TTL_SECONDS'));
    this.cacheTtlMs =
      (Number.isInteger(ttl) && ttl > 0 ? ttl : URL_SAFETY_CACHE.ttlSec) * 1000;
  }

  async onModuleInit(): Promise<void> {
    this.pubSub.subscribe(URL_SAFETY_CACHE.channel, (version) => {
      if (version !== this.version) void this.sync();
    });
    await this.sync();
  }

  evaluate(url: string) {
    return evaluateRestrictionRules(url, this.compiled);
  }

  /** Call after changing rules in the database. */
  async invalidate(): Promise<void> {
    this.localChanges++;
    await this.sync();
  }

  enforceUrlSafety(url: string, context: 'SAVE' | 'REDIRECT'): void {
    const evaluation = this.evaluate(url);
    const { action, reason, policy } = evaluation;

    switch (action) {
      case RESTRICTION_ACTION.Block:
        throw context === 'REDIRECT'
          ? new GoneException('This link has been disabled.')
          : new ForbiddenException(
              RESTRICTION_MESSAGES[reason ?? 'POLICY_VIOLATION'],
            );

      case RESTRICTION_ACTION.Warn:
        if (policy) {
          const warningObj = {
            code: RESTRICTION_WARNING.Code,
            message: RESTRICTION_WARNING.Message,
            category: policy.category,
          };
          const warnings =
            this.cls.get<RestrictionWarning[]>(CLS_KEYS.WARNINGS) ?? [];
          this.cls.set(CLS_KEYS.WARNINGS, [...warnings, warningObj]);
        }
        break;

      case RESTRICTION_ACTION.Flag:
        this.logger.warn(
          `Flagged URL ${context === 'REDIRECT' ? 'visited' : 'saved'} (rule ${policy?.id}, ${policy?.category}): ${url}`,
        );
        break;
    }
  }

  @Interval(URL_SAFETY_CACHE.pollIntervalMs)
  async poll(): Promise<void> {
    await this.sync();
  }

  private sync(): Promise<void> {
    if (this.syncing) {
      this.resync = true;
      return this.syncing;
    }
    this.syncing = this.runSync();
    return this.syncing;
  }

  private async runSync(): Promise<void> {
    try {
      do {
        this.resync = false;
        await this.refresh();
      } while (this.resync);
    } finally {
      this.syncing = null;
    }
  }

  private async refresh(): Promise<void> {
    try {
      if (!(await this.loadFromCache())) await this.rebuildWithLock();

      if (this.degraded) this.logger.log('Shared rules sync recovered.');
      this.degraded = false;
    } catch (error) {
      if (!this.degraded) {
        this.logger.warn(
          `Shared rules sync failed (${(error as Error).message}); using the database until it recovers.`,
        );
      }
      this.degraded = true;

      await this.loadFromDatabase().catch((dbError: unknown) =>
        this.logger.error(
          `Database load failed; keeping current rules. ${inspect(dbError)}`,
        ),
      );
    }
  }

  private async loadFromCache(): Promise<boolean> {
    if (this.localChanges > this.publishedChanges) return false;

    const version = await this.cache.get(URL_SAFETY_CACHE.versionKey);
    if (!version) return false;
    if (version === this.version) return true;

    const rules = await this.cache.get(this.rulesKey(version));
    if (!rules) return false;

    this.compile(this.parseRules(rules));
    this.version = version;
    return true;
  }

  private async rebuildWithLock(): Promise<void> {
    for (let attempt = 0; attempt < LOCK_ATTEMPTS; attempt++) {
      const ran = await this.lock.runExclusive(
        URL_SAFETY_CACHE.lockKey,
        URL_SAFETY_CACHE.lockTtlMs,
        (signal) => this.rebuild(signal),
      );
      if (ran) return;

      await sleep(LOCK_RETRY_DELAY_MS);
      if (await this.loadFromCache()) return;
    }
    throw new Error('Timed out waiting for the rules lock.');
  }

  private async rebuild(signal: AbortSignal): Promise<void> {
    if (await this.loadFromCache()) return;

    const changes = this.localChanges;
    const rules = await this.loadFromDatabase();
    const version = randomUUID();

    signal.throwIfAborted();
    await this.cache.set(
      this.rulesKey(version),
      JSON.stringify(rules),
      this.cacheTtlMs,
    );
    await this.cache.set(URL_SAFETY_CACHE.versionKey, version, this.cacheTtlMs);

    this.version = version;
    this.publishedChanges = changes;
    await this.pubSub.publish(URL_SAFETY_CACHE.channel, version);
  }

  private async loadFromDatabase(): Promise<RestrictionRule[]> {
    const rules = await this.policyRepository.activeRules();
    this.compile(rules);
    return rules;
  }

  private compile(live: RestrictionRule[]): void {
    const compiled = compileRestrictionRules([...this.defaults, ...live]);
    compiled.invalid.forEach((rule) =>
      this.logger.warn(`Invalid rule ${rule.id}: ${rule.value}`),
    );
    this.compiled = compiled;
  }

  private rulesKey(version: string): string {
    return `${URL_SAFETY_CACHE.rulesKeyPrefix}${version}`;
  }

  private parseRules(value: string): RestrictionRule[] {
    const rules = JSON.parse(value) as Array<
      Omit<RestrictionRule, 'expiresAt'> & { expiresAt: string | null }
    >;
    return rules.map((rule) => ({
      ...rule,
      expiresAt: rule.expiresAt ? new Date(rule.expiresAt) : null,
    }));
  }
}
