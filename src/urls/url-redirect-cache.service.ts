import { Injectable, Logger } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { URL_REDIRECT_CACHE } from '../common/constants.js';
import { SharedCache } from '../instance-coordination/cache/shared.cache.js';

export interface CachedRedirectUrl {
  originalUrl: string;
  isActive: boolean;
  expiresAt: string | null;
  dateDeleted: string | null;
}

type RedirectUrl = {
  originalUrl: string;
  isActive: boolean;
  expiresAt: Date | null;
  dateDeleted: Date | null;
};

@Injectable()
export class UrlRedirectCacheService {
  private readonly logger = new Logger(UrlRedirectCacheService.name);
  private readonly ttlMs: number;
  private isDown = false;

  constructor(
    private readonly cache: SharedCache,
    config: ConfigService,
  ) {
    const ttl = Number(config.get('URL_REDIRECT_CACHE_TTL_SECONDS'));
    const isValidTtl = Number.isSafeInteger(ttl) && ttl > 0;
    this.ttlMs = (isValidTtl ? ttl : URL_REDIRECT_CACHE.ttlSec) * 1000;
  }

  async get(code: string): Promise<CachedRedirectUrl | null> {
    const value = await this.run(() => this.cache.get(this.key(code)));
    if (value === null) return null;

    const url = this.parse(value);
    if (!url) await this.invalidate(code);

    return url;
  }

  async set(code: string, url: RedirectUrl): Promise<void> {
    const value: CachedRedirectUrl = {
      originalUrl: url.originalUrl,
      isActive: url.isActive,
      expiresAt: url.expiresAt?.toISOString() ?? null,
      dateDeleted: url.dateDeleted?.toISOString() ?? null,
    };

    await this.run(() =>
      this.cache.set(this.key(code), JSON.stringify(value), this.ttlMs),
    );
  }

  async invalidate(code: string): Promise<void> {
    await this.run(() => this.cache.delete(this.key(code)));
  }

  async invalidateAll(codes: string[]): Promise<void> {
    await Promise.all(codes.map((code) => this.invalidate(code)));
  }

  private async run<T>(operation: () => Promise<T>): Promise<T | null> {
    try {
      const result = await operation();
      if (this.isDown) this.logger.log('Redirect cache recovered.');
      this.isDown = false;
      return result;
    } catch (error) {
      if (!this.isDown) {
        const reason = error instanceof Error ? error.message : String(error);
        this.logger.warn(
          `Redirect cache unavailable; using PostgreSQL. ${reason}`,
        );
      }
      this.isDown = true;
      return null;
    }
  }

  private key(code: string): string {
    return `${URL_REDIRECT_CACHE.keyPrefix}${code}`;
  }

  private parse(value: string): CachedRedirectUrl | null {
    try {
      const url = JSON.parse(value) as Partial<CachedRedirectUrl> | null;
      const isDate = (date: unknown) =>
        date === null ||
        (typeof date === 'string' && !Number.isNaN(Date.parse(date)));

      const isValid =
        typeof url?.originalUrl === 'string' &&
        url.originalUrl !== '' &&
        typeof url.isActive === 'boolean' &&
        isDate(url.expiresAt) &&
        isDate(url.dateDeleted);

      return isValid ? (url as CachedRedirectUrl) : null;
    } catch {
      return null;
    }
  }
}
