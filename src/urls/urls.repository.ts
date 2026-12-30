import { Injectable } from '@nestjs/common';
import { PrismaService } from '../prisma/prisma.service.js';
import type {
  UrlUpdateData,
  UrlFilters,
  UrlCreateInput,
} from './urls.types.js';
import { and, or } from '@prisma/orm-postgres/orm-client';
import { param } from '@prisma/orm-postgres/relational-core';
import { buildPagination } from '../common/utils/pagination.util.js';
import { getExpiryFilterBoundaries } from '../common/utils/expiry-filter.util.js';

@Injectable()
export class UrlsRepository {
  constructor(private readonly prisma: PrismaService) {}

  async findAll(filters: UrlFilters) {
    const { page, limit, sortBy, order } = filters;

    const query = this.filteredQuery(filters);

    const [data, total] = await Promise.all([
      query
        .limit(limit)
        .offset((page - 1) * limit)
        .orderBy([(q) => q[sortBy][order](), ({ id }) => id.asc()])
        .all(),
      query
        .aggregate(({ count }) => ({ total: count() }))
        .then(({ total }) => total),
    ]);

    return {
      data,
      pagination: buildPagination(page, limit, total),
    };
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

  async statistics() {
    const { now, expiryWithGrace } = getExpiryFilterBoundaries();

    const urls = this.prisma.db.sql.public.Urls;

    const nowParam = param(now, {
      codecId: urls.columns.expiresAt.codecId,
    });

    const expiryWithGraceParam = param(expiryWithGrace, {
      codecId: urls.columns.expiresAt.codecId,
    });

    const plan = urls
      .select((f, fns) => ({
        // All records.
        total: fns.count(),

        // P1: all deleted records.
        deleted: fns.raw`
        COUNT(*) FILTER (
          WHERE ${f.dateDeleted} IS NOT NULL
        )
      `.returns('pg/int8number@1'),

        // P2: expired and not deleted.
        expired: fns.raw`
        COUNT(*) FILTER (
          WHERE ${f.dateDeleted} IS NULL
          AND ${f.expiresAt} <= ${nowParam}
        )
      `.returns('pg/int8number@1'),

        // Active, not deleted, and not expired.
        active: fns.raw`
        COUNT(*) FILTER (
          WHERE ${f.dateDeleted} IS NULL
          AND ${f.isActive} = TRUE
          AND (
            ${f.expiresAt} > ${nowParam}
            OR ${f.expiresAt} IS NULL
          )
        )
      `.returns('pg/int8number@1'),

        // Inactive, not deleted, and not expired.
        inactive: fns.raw`
        COUNT(*) FILTER (
          WHERE ${f.dateDeleted} IS NULL
          AND ${f.isActive} = FALSE
          AND (
            ${f.expiresAt} > ${nowParam}
            OR ${f.expiresAt} IS NULL
          )
        )
      `.returns('pg/int8number@1'),

        // Subset of active.
        expiringSoon: fns.raw`
        COUNT(*) FILTER (
          WHERE ${f.dateDeleted} IS NULL
          AND ${f.isActive} = TRUE
          AND ${f.expiresAt} > ${nowParam}
          AND ${f.expiresAt} <= ${expiryWithGraceParam}
        )
      `.returns('pg/int8number@1'),

        // Subset of active.
        neverExpiring: fns.raw`
        COUNT(*) FILTER (
          WHERE ${f.dateDeleted} IS NULL
          AND ${f.isActive} = TRUE
          AND ${f.expiresAt} IS NULL
        )
      `.returns('pg/int8number@1'),
      }))
      .build();

    const [stats] = await this.prisma.db.query(plan);

    return stats;
  }

  create(data: UrlCreateInput) {
    return this.prisma.db.orm.public.Urls.create(data);
  }

  updateById(id: string, data: UrlUpdateData) {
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

  updateStatus(ids: string[], isActive: boolean) {
    return this.prisma.db.orm.public.Urls.where((q) => q.id.in(ids))
      .where({ dateDeleted: null })
      .updateAndCount({ isActive });
  }

  deleteById(id: string, deletedAt: Date) {
    return this.prisma.db.orm.public.Urls.where({
      id,
      dateDeleted: null,
    }).update({ dateDeleted: deletedAt });
  }

  deleteMany(ids: string[], deletedAt: Date) {
    return this.prisma.db.orm.public.Urls.where((q) => q.id.in(ids))
      .where({ dateDeleted: null })
      .updateAndCount({ dateDeleted: deletedAt });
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

  restoreMany(ids: string[]) {
    return this.prisma.db.orm.public.Urls.where((q) => q.id.in(ids))
      .where(({ dateDeleted }) => dateDeleted.isNotNull())
      .updateAndCount({ dateDeleted: null });
  }

  async findExpiredIds(gracePeriodCutoff: Date, limit: number) {
    const urls = await this.expiredBefore(gracePeriodCutoff)
      .select('id')
      .limit(limit)
      .all();
    return urls.map(({ id }) => id);
  }

  softDeleteExpired(
    ids: Awaited<ReturnType<UrlsRepository['findExpiredIds']>>,
    gracePeriodCutoff: Date,
    deletedAt: Date,
  ) {
    return this.expiredBefore(gracePeriodCutoff)
      .where(({ id }) => id.in(ids))
      .updateAndCount({ dateDeleted: deletedAt });
  }

  async findCodesByIds(
    ids: string[],
    { deleted = false } = {},
  ): Promise<string[]> {
    const records = await this.prisma.db.orm.public.Urls.where((q) =>
      deleted ? q.dateDeleted.isNotNull() : q.dateDeleted.isNull(),
    )
      .where((q) => q.id.in(ids))
      .select('code')
      .all();

    return records.map((record) => record.code);
  }

  private expiredBefore(cutoff: Date) {
    return this.prisma.db.orm.public.Urls.where({ dateDeleted: null }).where(
      ({ expiresAt }) => expiresAt.lt(cutoff),
    );
  }

  private filteredQuery(filters: UrlFilters) {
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
      const pattern = `%${search}%`;
      query = query.where((q) =>
        or(q.code.ilike(pattern), q.originalUrl.ilike(pattern)),
      );
    }

    // EXPIRY STATUS (exipresAt)
    const { now, expiryWithGrace } = getExpiryFilterBoundaries();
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
    if (createdFrom) query = query.where((q) => q.createdAt.gte(createdFrom));
    if (createdTo) query = query.where((q) => q.createdAt.lte(createdTo));

    // EXPIRY DATE RANGE
    if (expiresFrom) query = query.where((q) => q.expiresAt.gte(expiresFrom));
    if (expiresTo) query = query.where((q) => q.expiresAt.lte(expiresTo));

    return query;
  }
}
