import { Injectable, Logger, OnModuleInit } from '@nestjs/common';
import { RestrictionRule } from './url-safety.types.js';
import {
  compileRestrictionRules,
  evaluateRestrictionRules,
} from './restriction.evaluator.js';
import { UrlSafetyRepository } from './url-safety.repository.js';
import { ConfigService } from '@nestjs/config';
import { getDefaultRestrictionRules } from './default-restriction-rules.constants.js';

@Injectable()
export class UrlSafetyService implements OnModuleInit {
  private readonly logger = new Logger(UrlSafetyService.name);
  private readonly defaults: RestrictionRule[];
  private compiled = compileRestrictionRules([]);

  constructor(
    private readonly repository: UrlSafetyRepository,
    config: ConfigService,
  ) {
    this.defaults = getDefaultRestrictionRules(config.getOrThrow('BASE_URL'));
  }

  onModuleInit() {
    return this.reload();
  }

  async reload() {
    const live = await this.repository.activeRules();
    const compiled = compileRestrictionRules([...this.defaults, ...live]);
    compiled.invalid.forEach((r) =>
      this.logger.warn(`Invalid rule ${r.id}: ${r.matchValue}`),
    );
    this.compiled = compiled;
  }

  evaluate(url: string) {
    return evaluateRestrictionRules(url, this.compiled);
  }
}
