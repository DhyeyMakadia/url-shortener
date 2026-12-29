import {
  ConflictException,
  ForbiddenException,
  GoneException,
  Injectable,
  InternalServerErrorException,
  Logger,
  NotFoundException,
} from '@nestjs/common';
import { PrismaService } from '../prisma/prisma.service.js';
import { encryptCounter } from '../common/utils/secret-code.util.js';
import { ConfigService } from '@nestjs/config';
import {
  CLS_KEYS,
  DEFAULT_URL_EXPIRY,
  MAX_CODE_GENERATION_ATTEMPTS,
  URL_EXPIRY_CLEANUP_BATCH_SIZE,
  URL_EXPIRY_CLEANUP_CRON_KEY,
  URL_EXPIRY_CLEANUP_LOCK_KEY,
  URL_EXPIRY_CLEANUP_LOCK_TTL_MS,
  URL_EXPIRY_GRACE_PERIOD_DAYS,
} from '../common/constants.js';
import { addDays, formatUrlResponse } from '../common/functions.js';
import { Cron } from '@nestjs/schedule';
import { UrlsRepository } from '../urls/urls.repository.js';
import { isUniqueConstraintViolation } from '../common/utils/database-error.util.js';
import { UrlSafetyService } from '../url-safety/url-safety.service.js';
import {
  RESTRICTION_ACTION,
  RESTRICTION_MESSAGES,
  RESTRICTION_WARNING_CODE,
  RESTRICTION_WARNING_MESSAGE,
} from '../url-safety/url-safety.constants.js';
import { ClsService } from 'nestjs-cls';
import { RestrictionWarning } from '../url-safety/url-safety.types.js';
import { SharedLock } from '../instance-coordination/lock/shared.lock.js';
import {
  UnknownCodeException,
  URL_UNAVAILABLE_MESSAGE,
} from './unknown-code.exception.js';
import { UrlRedirectCacheService } from '../urls/url-redirect-cache.service.js';

@Injectable()
export class ShortenerService {
  private readonly logger = new Logger(ShortenerService.name);
  private readonly baseUrl: string;
  private readonly keyVersion: number;
  private readonly expiryDays: number;

  constructor(
    private readonly prisma: PrismaService,
    private readonly configService: ConfigService,
    private readonly lock: SharedLock,
    private readonly urlsRepository: UrlsRepository,
    private readonly urlSafetyService: UrlSafetyService,
    private readonly cls: ClsService,
    private readonly urlRedirectCache: UrlRedirectCacheService,
  ) {
    this.baseUrl = configService.getOrThrow<string>('BASE_URL');
    this.keyVersion = Number(
      this.configService.get<string>('CURRENT_KEY_VERSION'),
    );
    this.expiryDays =
      Number(this.configService.get<string>('URL_EXPIRY_DAYS')) ||
      DEFAULT_URL_EXPIRY;
  }

  async resolve(code: string) {
    let url = await this.urlRedirectCache.get(code);

    if (!url) {
      const databaseUrl = await this.urlsRepository.findByCode(code);
      if (!databaseUrl) throw new UnknownCodeException();

      url = {
        originalUrl: databaseUrl.originalUrl,
        isActive: databaseUrl.isActive,
        expiresAt: databaseUrl.expiresAt?.toISOString() ?? null,
        dateDeleted: databaseUrl.dateDeleted?.toISOString() ?? null,
      };

      await this.urlRedirectCache.set(code, databaseUrl);
    }

    const isExpired = url.expiresAt && new Date(url.expiresAt) <= new Date();
    if (!url.isActive || url.dateDeleted || isExpired) {
      throw new NotFoundException(URL_UNAVAILABLE_MESSAGE);
    }

    this.enforceUrlSafety(url?.originalUrl ?? '', 'REDIRECT');
    return url.originalUrl;
  }

  async create(originalUrl: string) {
    this.enforceUrlSafety(originalUrl, 'SAVE');

    const data =
      (await this.checkExisting(originalUrl)) ??
      (await this.insertUrl(originalUrl));

    return formatUrlResponse(data, this.baseUrl);
  }

  async verify(code: string) {
    const storedUrl = await this.urlsRepository.findByCode(code);

    if (!storedUrl) {
      throw new NotFoundException('Short URL not found.');
    }

    const { isActive, dateDeleted, expiresAt, originalUrl, counter } =
      storedUrl;

    const keyVersion = Number(storedUrl.keyVersion);
    const isDeleted = Boolean(dateDeleted);

    const secret = this.getSecretForVersion(keyVersion);
    const regeneratedCode = encryptCounter(counter, secret);
    const matches = code === regeneratedCode;

    const now = new Date();
    const isExpired = expiresAt !== null && expiresAt <= now;
    const isRedirectable = isActive && !isExpired && !isDeleted;

    return {
      valid: matches && isRedirectable,
      isActive,
      expiresAt,
      isDeleted,
      originalUrl,
      keyVersion,
      originalCode: code,
      regeneratedCode,
      matches,
    };
  }

  private async insertUrl(originalUrl: string) {
    for (let attempt = 1; attempt <= MAX_CODE_GENERATION_ATTEMPTS; attempt++) {
      const { code, counter } = await this.generateCode();
      try {
        return await this.urlsRepository.create({
          code,
          originalUrl,
          expiresAt: this.getExpiryDate(),
          counter,
          keyVersion: this.keyVersion,
        });
      } catch (error) {
        if (isUniqueConstraintViolation(error, 'Urls_originalUrl_key')) {
          const existing = await this.checkExisting(originalUrl);
          if (existing) return existing;
        }
        if (
          isUniqueConstraintViolation(error, 'Urls_code_key') &&
          attempt < MAX_CODE_GENERATION_ATTEMPTS
        ) {
          continue;
        }
        throw error;
      }
    }
    throw new InternalServerErrorException(
      'Unable to generate a unique short URL.',
    );
  }

  private async checkExisting(originalUrl: string) {
    const existing = await this.urlsRepository.findByOriginalUrl(originalUrl);

    if (!existing) return null;

    if (existing.dateDeleted) {
      throw new ConflictException(
        'This URL was removed and cannot be shortened again. Please contact the administrator.',
      );
    }

    if (!existing.isActive) {
      throw new ConflictException(
        'This URL is inactive. Please contact the administrator.',
      );
    }

    if (existing.expiresAt && new Date(existing.expiresAt) <= new Date()) {
      const updated = this.urlsRepository.updateExpiry(
        existing.id,
        this.getExpiryDate(),
      );
      await this.urlRedirectCache.invalidate(existing.code);
      return updated;
    }

    return existing;
  }

  private async generateCode() {
    const secret = this.getSecretForVersion(this.keyVersion);
    const counter = await this.getNextCounter();
    const code = encryptCounter(counter, secret);
    return { code, counter };
  }

  private async getNextCounter(): Promise<bigint> {
    const query = this.prisma.db.raw
      .sql`SELECT nextval('public.url_code_counter') AS counter`
      .returnsRow({ counter: 'pg/int8@1' })
      .build();

    const [result] = await this.prisma.db.query(query);

    return result.counter;
  }

  private getSecretForVersion(version: number): string {
    const secret = this.configService.get<string>(`SECRET_KEY_V${version}`)!;
    if (!secret) {
      throw new Error(`Secret key version ${version} is not configured.`);
    }
    return secret;
  }

  private getExpiryDate(): Date {
    const now = new Date();
    return addDays(now, this.expiryDays);
  }

  private enforceUrlSafety(url: string, context: 'SAVE' | 'REDIRECT'): void {
    const evaluation = this.urlSafetyService.evaluate(url);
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
            code: RESTRICTION_WARNING_CODE,
            message: RESTRICTION_WARNING_MESSAGE,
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

  @Cron('0 0 2 * * *', {
    name: URL_EXPIRY_CLEANUP_CRON_KEY,
    timeZone: 'Asia/Kolkata',
    waitForCompletion: true,
  })
  private async cleanUpExpiredUrls() {
    const ran = await this.lock.runExclusive(
      URL_EXPIRY_CLEANUP_LOCK_KEY,
      URL_EXPIRY_CLEANUP_LOCK_TTL_MS,
      (signal) => this.softDeleteExpiredUrls(signal),
    );

    if (!ran) {
      this.logger.debug(
        'Expired URL cleanup skipped because another instance is running it.',
      );
    }
  }

  private async softDeleteExpiredUrls(signal: AbortSignal): Promise<void> {
    const now = new Date();
    const gracePeriodCutoff = addDays(now, -URL_EXPIRY_GRACE_PERIOD_DAYS);
    let total = 0;
    let batchSize: number;

    do {
      signal.throwIfAborted();
      const ids = await this.urlsRepository.findExpiredIds(
        gracePeriodCutoff,
        URL_EXPIRY_CLEANUP_BATCH_SIZE,
      );

      const codes = await this.urlsRepository.findCodesByIds(ids);

      total += await this.urlsRepository.softDeleteExpired(
        ids,
        gracePeriodCutoff,
        now,
      );
      batchSize = ids.length;

      await this.urlRedirectCache.invalidateAll(codes);
    } while (batchSize === URL_EXPIRY_CLEANUP_BATCH_SIZE);

    this.logger.log(
      `Expired URL cleanup completed. Soft deleted URLs: ${total}.`,
    );
  }
}
