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
import { or } from '@prisma/orm-postgres/orm-client';
import { addDays } from '../common/functions.js';
import { Cron } from '@nestjs/schedule';
import { RedisLockService } from '../redis/redis-lock.service.js';

@Injectable()
export class ShortenerService {
  private readonly logger = new Logger(ShortenerService.name);

  constructor(
    private readonly prisma: PrismaService,
    private readonly configService: ConfigService,
    private readonly redisLockService: RedisLockService,
  ) {}

  async redirectToOriginalUrl(code: string) {
    const now = new Date();

    const response = await this.prisma.db.orm.public.Urls.where({
      code,
      isActive: true,
      dateDeleted: null,
    })
      .where(({ expiresAt }) => or(expiresAt.isNull(), expiresAt.gt(now)))
      .select('originalUrl')
      .first();

    if (!response) {
      throw new NotFoundException(
        'This short URL is invalid or no longer available.',
      );
    }

    return response.originalUrl;
  }

  async createShortUrl(url: string) {
    const originalUrl = url.trim();
    // .replace(/\/+$/, ''); // Keeping trailing slashes and url INTACT
    const existingUrl = await this.getShortUrl(originalUrl);
    if (existingUrl) {
      return existingUrl;
    }

    for (let attempt = 1; attempt <= MAX_CODE_GENERATION_ATTEMPTS; attempt++) {
      const { code, counter, keyVersion } = await this.generateCode();
      try {
        const response = await this.prisma.db.orm.public.Urls.create({
          code,
          originalUrl,
          expiresAt: this.getExpiryDate(),
          counter,
          keyVersion,
        });
        return this.formShortUrl(response.code);
      } catch (error) {
        if (isUniqueConstraintViolation(error, 'Urls_originalUrl_key')) {
          const existingUrl = await this.getShortUrl(originalUrl);
          if (existingUrl) {
            return existingUrl;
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

  async verifyStoredCode(code: string) {
    const storedUrl = await this.prisma.db.orm.public.Urls.whereUnique({
      code,
    })
      .select(
        'counter',
        'keyVersion',
        'originalUrl',
        'isActive',
        'expiresAt',
        'dateDeleted',
      )
      .first();

    if (!storedUrl) {
      throw new NotFoundException('Short URL code not found.');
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

  async cleanDeletedUrls() {
    const deletedCount = await this.prisma.db.orm.public.Urls.where(
      ({ dateDeleted }) => dateDeleted.isNotNull(),
    ).deleteAndCount();

    return {
      message: 'Soft-deleted URLs permanently deleted.',
      deletedCount,
    };
  }

  @Cron('0 0 2 * * *', {
    name: 'expired-url-cleanup',
    timeZone: 'Asia/Kolkata',
    waitForCompletion: true,
  })
  private async softDeleteExpiredUrls() {
    const deleteFn = async () => {
      const now = new Date();

      const gracePeriodCutoff = addDays(now, -URL_EXPIRY_GRACE_PERIOD_DAYS);

      const deletedCount = await this.prisma.db.orm.public.Urls.where({
        dateDeleted: null,
      })
        .where(({ expiresAt }) => expiresAt.lt(gracePeriodCutoff))
        .updateAndCount({
          dateDeleted: now,
        });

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

  private async getShortUrl(originalUrl: string): Promise<null | string> {
    const existingUrl = await this.prisma.db.orm.public.Urls.where({
      originalUrl,
      dateDeleted: null,
    })
      .select('id', 'code', 'expiresAt', 'isActive')
      .first();

    if (!existingUrl) {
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
      await this.prisma.db.orm.public.Urls.whereUnique({
        id: existingUrl.id,
      }).update({
        expiresAt: this.getExpiryDate(),
      });
    }

    return this.formShortUrl(existingUrl.code);
  }

  private async generateCode() {
    const keyVersion = Number(
      this.configService.get<string>('CURRENT_KEY_VERSION')!,
    );
    const secret = this.getSecretForVersion(keyVersion);
    const counter = await this.getNextCounter();
    const code = encryptCounter(counter, secret);
    return { code, counter, keyVersion };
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

  private formShortUrl(code: string): string {
    const baseUrl = this.configService.get<string>('BASE_URL');

    if (!baseUrl) {
      throw new Error(`BASE_URL is not configured.`);
    }

    return `${baseUrl}/${code}`;
  }

  private getExpiryDate(): Date {
    const expiryDays =
      Number(this.configService.get<string>('URL_EXPIRY_DAYS')) ||
      DEFAULT_URL_EXPIRY;
    const now = new Date();
    return addDays(now, expiryDays);
  }
}

function isUniqueConstraintViolation(
  error: unknown,
  constraint: string,
): boolean {
  if (typeof error !== 'object' || error === null) {
    return false;
  }

  const dbError = error as {
    sqlState?: string;
    constraint?: string;
  };

  return dbError.sqlState === '23505' && dbError.constraint === constraint;
}
