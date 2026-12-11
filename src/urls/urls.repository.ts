import { Injectable } from '@nestjs/common';
import { PrismaService } from '../prisma/prisma.service.js';
import type { UpdateUrlData } from './types.js';

@Injectable()
export class UrlsRepository {
  constructor(private readonly prisma: PrismaService) {}

  findById(id: string) {
    return this.prisma.db.orm.public.Urls.where({
      id,
    }).first();
  }

  findByCode(code: string) {
    return this.prisma.db.orm.public.Urls.where({
      code,
    }).first();
  }

  findByOriginalUrl(originalUrl: string) {
    return this.prisma.db.orm.public.Urls.where({
      originalUrl,
    }).first();
  }

  create(data: {
    code: string;
    originalUrl: string;
    expiresAt: Date;
    counter: bigint;
    keyVersion: number;
  }) {
    return this.prisma.db.orm.public.Urls.create(data);
  }

  updateById(id: string, data: UpdateUrlData) {
    return this.prisma.db.orm.public.Urls.where({
      id,
      dateDeleted: null,
    }).update(data);
  }

  updateExpiry(id: string, expiresAt: Date) {
    return this.prisma.db.orm.public.Urls.where({
      id,
      dateDeleted: null,
    }).update({
      expiresAt,
    });
  }

  deleteById(id: string, deletedAt: Date) {
    return this.prisma.db.orm.public.Urls.where({
      id,
      dateDeleted: null,
    }).update({
      dateDeleted: deletedAt,
    });
  }

  bulkDeleteExpired(gracePeriodCutoff: Date, deletedAt: Date) {
    return this.prisma.db.orm.public.Urls.where({
      dateDeleted: null,
    })
      .where(({ expiresAt }) => expiresAt.lt(gracePeriodCutoff))
      .updateAndCount({
        dateDeleted: deletedAt,
      });
  }

  purgeDeleted() {
    return this.prisma.db.orm.public.Urls.where(({ dateDeleted }) =>
      dateDeleted.isNotNull(),
    ).deleteAndCount();
  }

  restoreById(id: string) {
    return this.prisma.db.orm.public.Urls.where({ id })
      .where(({ dateDeleted }) => dateDeleted.isNotNull())
      .update({ dateDeleted: null });
  }
}
