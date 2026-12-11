import { Injectable } from '@nestjs/common';
import { PrismaService } from '../prisma/prisma.service.js';
import type { UpdateUrlData, UrlFilters } from './types.js';
import { and, or } from '@prisma/orm-postgres/orm-client';
import { addDays } from '../common/functions.js';
import { URL_EXPIRING_SOON_DAYS } from '../common/constants.js';

@Injectable()
export class UrlsRepository {
  constructor(private readonly prisma: PrismaService) {}

  countAll(filters: UrlFilters) {
    const query = this.getFilteredUrlsQuery(filters);
    return query
      .aggregate(({ count }) => ({ total: count() }))
      .then(({ total }) => total);
  }

  findAll(
    page: number,
    limit: number,
    sortBy: 'createdAt' | 'updatedAt' | 'expiresAt' | 'code',
    order: 'asc' | 'desc',
    filters: UrlFilters,
  ) {
    const query = this.getFilteredUrlsQuery(filters);
    return query
      .limit(limit)
      .offset((page - 1) * limit)
      .orderBy([
        (p) => (order === 'asc' ? p[sortBy].asc() : p[sortBy].desc()),
        ({ id }) => id.desc(),
      ])
      .all();
  }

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

  private getFilteredUrlsQuery(filters: UrlFilters) {
    const {
      status,
      deleted,
      search,
      expiryStatus,
      createdFrom,
      createdTo,
      expiresFrom,
      expiresTo,
    } = filters;
    let query = this.prisma.db.orm.public.Urls;

    // DELETE (dateDeleted)
    if (deleted === true) {
      query = query.where((q) => q.dateDeleted.isNotNull());
    } else if (deleted === false) {
      query = query.where((q) => q.dateDeleted.isNull());
    }

    // STATUS (isActive)
    if (status === 'active') {
      query = query.where({ isActive: true });
    } else if (status === 'inactive') {
      query = query.where({ isActive: false });
    }

    // SEARCH (code, originalUrl)
    if (search) {
      query = query.where((q) =>
        or(q.code.ilike(`%${search}%`), q.originalUrl.ilike(`%${search}%`)),
      );
    }

    // EXPIRY STATUS (exipresAt)
    const now = new Date();
    switch (expiryStatus) {
      case 'valid':
        query = query.where((q) =>
          or(q.expiresAt.gt(now), q.expiresAt.isNull()),
        );
        break;
      case 'expired':
        query = query.where((q) => q.expiresAt.lte(now));
        break;
      case 'expiringSoon': {
        const expiryWithGrace = addDays(now, URL_EXPIRING_SOON_DAYS);
        query = query.where((q) =>
          and(q.expiresAt.gt(now), q.expiresAt.lte(expiryWithGrace)),
        );
        break;
      }
      case 'never':
        query = query.where((q) => q.expiresAt.isNull());
        break;
    }

    // CREATED DATE RANGE
    if (createdFrom) {
      query = query.where(({ createdAt }) => createdAt.gte(createdFrom));
    }
    if (createdTo) {
      query = query.where(({ createdAt }) => createdAt.lte(createdTo));
    }

    // EXPIRY DATE RANGE
    if (expiresFrom) {
      query = query.where(({ expiresAt }) => expiresAt.gte(expiresFrom));
    }
    if (expiresTo) {
      query = query.where(({ expiresAt }) => expiresAt.lte(expiresTo));
    }

    return query;
  }
}
