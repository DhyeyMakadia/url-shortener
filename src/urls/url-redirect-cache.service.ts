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

@Injectable()
export class UrlRedirectCacheService {
  private readonly logger = new Logger(UrlRedirectCacheService.name);
  private readonly ttlMs: number;

  private isCacheUnavailable = false;

  constructor(
    private readonly cache: SharedCache,
    config: ConfigService,
  ) {
    const ttl = Number(config.get('URL_REDIRECT_CACHE_TTL_SECONDS'));

    this.ttlMs =
      (Number.isSafeInteger(ttl) && ttl > 0 ? ttl : URL_REDIRECT_CACHE.ttlSec) *
      1000;
  }

  async get(code: string): Promise<CachedRedirectUrl | null> {
    const key = this.key(code);
    let value: string | null;

    try {
      value = await this.cache.get(key);
      this.cacheAvailable();
    } catch (error) {
      this.cacheUnavailable(error);
      return null;
    }

    if (value === null) return null;

    let parsed: unknown;

    try {
      parsed = JSON.parse(value);
    } catch {
      await this.delete(key);
      return null;
    }

    if (!this.validate(parsed)) {
      await this.delete(key);
      return null;
    }

    return parsed;
  }

  async set(
    code: string,
    url: {
      originalUrl: string;
      isActive: boolean;
      expiresAt: Date | null;
      dateDeleted: Date | null;
    },
  ): Promise<void> {
    const value: CachedRedirectUrl = {
      originalUrl: url.originalUrl,
      isActive: url.isActive,
      expiresAt: url.expiresAt?.toISOString() ?? null,
      dateDeleted: url.dateDeleted?.toISOString() ?? null,
    };

    try {
      await this.cache.set(this.key(code), JSON.stringify(value), this.ttlMs);
      this.cacheAvailable();
    } catch (error) {
      this.cacheUnavailable(error);
    }
  }

  async invalidate(code: string): Promise<void> {
    try {
      await this.cache.delete(this.key(code));
      this.cacheAvailable();
    } catch (error) {
      this.cacheUnavailable(error);
    }
  }

  async invalidateAll(codes: string[]): Promise<void> {
    await Promise.all(codes.map((code) => this.invalidate(code)));
  }

  private async delete(key: string): Promise<void> {
    try {
      await this.cache.delete(key);
      this.cacheAvailable();
    } catch (error) {
      this.cacheUnavailable(error);
    }
  }

  private cacheUnavailable(error: unknown): void {
    if (this.isCacheUnavailable) return;

    this.isCacheUnavailable = true;

    const message = error instanceof Error ? error.message : String(error);

    this.logger.warn(
      `Redirect cache unavailable; falling back to PostgreSQL. ${message}`,
    );
  }

  private cacheAvailable(): void {
    if (!this.isCacheUnavailable) return;

    this.isCacheUnavailable = false;
    this.logger.log('Redirect cache connection recovered.');
  }

  private key(code: string): string {
    return `${URL_REDIRECT_CACHE.keyPrefix}${code}`;
  }

  private validate(value: unknown): value is CachedRedirectUrl {
    if (typeof value !== 'object' || value === null) return false;

    const url = value as Record<string, unknown>;

    return (
      typeof url.originalUrl === 'string' &&
      typeof url.isActive === 'boolean' &&
      this.isValidDate(url.expiresAt) &&
      this.isValidDate(url.dateDeleted)
    );
  }

  private isValidDate(value: unknown): value is string | null {
    return (
      value === null ||
      (typeof value === 'string' && Number.isFinite(Date.parse(value)))
    );
  }
}
