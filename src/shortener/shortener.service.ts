import { Injectable, NotFoundException } from '@nestjs/common';
import { PrismaService } from '../prisma/prisma.service.js';
import { encryptCounter } from '../common/utils/secret-code.util.js';
import { ConfigService } from '@nestjs/config';
import { MAX_CODE_GENERATION_ATTEMPTS } from '../common/constants.js';
import { or } from '@prisma/orm-postgres/orm-client';

@Injectable()
export class ShortenerService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly configService: ConfigService,
  ) {}

  async redirectToOriginalUrl(code: string) {
    const now = new Date();

    const response = await this.prisma.db.orm.public.Urls.where({
      code,
      isActive: true,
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
    const existingUrlData = await this.findExistingUrl(originalUrl);
    if (existingUrlData) {
      return this.formShortUrl(existingUrlData.code);
    }

    for (let attempt = 1; attempt <= MAX_CODE_GENERATION_ATTEMPTS; attempt++) {
      const { code, counter, keyVersion } = await this.generateCode();
      try {
        const response = await this.prisma.db.orm.public.Urls.create({
          code,
          originalUrl,
          // expiresAt: new Date(),
          counter,
          keyVersion,
        });
        return this.formShortUrl(response.code);
      } catch (error) {
        if (isUniqueConstraintViolation(error, 'Urls_originalUrl_key')) {
          const existingUrl = await this.findExistingUrl(originalUrl);
          if (existingUrl) {
            return this.formShortUrl(existingUrl.code);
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
      .select('counter', 'keyVersion', 'originalUrl', 'isActive', 'expiresAt')
      .first();

    if (!storedUrl) {
      throw new NotFoundException('Short URL code not found.');
    }

    const secret = this.getSecretForVersion(Number(storedUrl.keyVersion));
    const regeneratedCode = encryptCounter(storedUrl.counter, secret);
    const matches = code === regeneratedCode;
    const now = new Date();
    const isExpired =
      storedUrl.expiresAt !== null && storedUrl.expiresAt <= now;
    const isRedirectable = storedUrl.isActive && !isExpired;

    return {
      originalCode: code,
      regeneratedCode,
      matches,
      valid: isRedirectable,
      originalUrl: storedUrl.originalUrl,
      isActive: storedUrl.isActive,
      expiresAt: storedUrl.expiresAt,
      keyVersion: Number(storedUrl.keyVersion),
    };
  }

  private async findExistingUrl(originalUrl: string) {
    return this.prisma.db.orm.public.Urls.whereUnique({ originalUrl })
      .select('code')
      .first();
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
