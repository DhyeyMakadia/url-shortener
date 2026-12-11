import {
  ConflictException,
  Injectable,
  Logger,
  NotFoundException,
} from '@nestjs/common';
import { PrismaService } from '../prisma/prisma.service.js';
import { encryptCounter } from '../common/utils/secret-code.util.js';
import { ConfigService } from '@nestjs/config';
import {
  DEFAULT_URL_EXPIRY,
  MAX_CODE_GENERATION_ATTEMPTS,
  URL_EXPIRY_CLEANUP_LOCK_TTL_MS,
  URL_EXPIRY_GRACE_PERIOD_DAYS,
} from '../common/constants.js';
import { addDays, formatUrlResponse } from '../common/functions.js';
import { Cron } from '@nestjs/schedule';
import { RedisLockService } from '../redis/redis-lock.service.js';
import { UrlsRepository } from '../urls/urls.repository.js';
import { isUniqueConstraintViolation } from '../common/utils/database-error.util.js';

@Injectable()
export class ShortenerService {
  private readonly logger = new Logger(ShortenerService.name);
  private readonly baseUrl: string;
  private readonly keyVersion: number;
  private readonly expiryDays: number;

  constructor(
    private readonly prisma: PrismaService,
    private readonly configService: ConfigService,
    private readonly redisLockService: RedisLockService,
    private readonly urlsRepository: UrlsRepository,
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
    const url = await this.urlsRepository.findByCode(code);
    const now = new Date();

    if (
      !url ||
      !url.isActive ||
      url.dateDeleted ||
      (url.expiresAt && new Date(url.expiresAt) <= now)
    ) {
      throw new NotFoundException(
        'This short URL is invalid or no longer available.',
      );
    }

    return url.originalUrl;
  }

  async create(originalUrl: string) {
    const urlData = await this.getShortUrl(originalUrl);
    if (urlData) {
      return urlData;
    }

    for (let attempt = 1; attempt <= MAX_CODE_GENERATION_ATTEMPTS; attempt++) {
      const { code, counter } = await this.generateCode();
      try {
        const response = await this.urlsRepository.create({
          code,
          originalUrl,
          expiresAt: this.getExpiryDate(),
          counter,
          keyVersion: this.keyVersion,
        });
        return formatUrlResponse(response, this.baseUrl);
      } catch (error) {
        if (isUniqueConstraintViolation(error, 'Urls_originalUrl_key')) {
          const urlData = await this.getShortUrl(originalUrl);
          if (urlData) {
            return urlData;
          }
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

  @Cron('0 0 2 * * *', {
    name: 'expired-url-cleanup',
    timeZone: 'Asia/Kolkata',
    waitForCompletion: true,
  })
  private async bulkDeleteExpiredUrls() {
    const deleteFn = async () => {
      const now = new Date();
      const gracePeriodCutoff = addDays(now, -URL_EXPIRY_GRACE_PERIOD_DAYS);

      const deletedCount = await this.urlsRepository.bulkDeleteExpired(
        gracePeriodCutoff,
        now,
      );

      this.logger.log(
        `Expired URL cleanup completed successfully. Soft deleted urls: ${deletedCount}.`,
      );
    };

    const isLockAvailable = await this.redisLockService.executeWithLock(
      'locks:url-shortener:expired-url-cleanup',
      URL_EXPIRY_CLEANUP_LOCK_TTL_MS,
      deleteFn,
    );

    if (!isLockAvailable) {
      this.logger.debug(
        'Expired URL cleanup skipped because another instance holds the lock.',
      );
    }
  }

  private async getShortUrl(originalUrl: string) {
    const existingUrl =
      await this.urlsRepository.findByOriginalUrl(originalUrl);

    if (!existingUrl || existingUrl.dateDeleted) {
      return null;
    }

    if (!existingUrl.isActive) {
      throw new ConflictException(
        'This URL is inactive. Please contact the administrator.',
      );
    }

    if (
      existingUrl.expiresAt &&
      new Date(existingUrl.expiresAt) <= new Date()
    ) {
      await this.urlsRepository.updateExpiry(
        existingUrl.id,
        this.getExpiryDate(),
      );
    }

    return formatUrlResponse(existingUrl, this.baseUrl);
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
}
