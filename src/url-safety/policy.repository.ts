import { Injectable } from '@nestjs/common';
import { and, or } from '@prisma/orm-postgres/orm-client';
import { PrismaService } from '../prisma/prisma.service.js';
import {
  PolicyCreateInput,
  PolicyFilters,
  PolicyUpdateInput,
} from './url-safety.types.js';
import { buildPagination } from '../common/utils/pagination.util.js';
import { getExpiryFilterBoundaries } from '../common/utils/expiry-filter.util.js';
import { param } from '@prisma/orm-postgres/relational-core';

@Injectable()
export class PolicyRepository {
  constructor(private readonly prisma: PrismaService) {}

  async findAll(filters: PolicyFilters) {
    const { page, limit, sortBy, order } = filters;

    const query = this.filteredQuery(filters);

    const [data, total] = await Promise.all([
      query
        .include('group')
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
    return this.prisma.db.orm.public.RestrictionPolicies.where({ id })
      .include('group')
      .first();
  }

  create(data: PolicyCreateInput) {
    return this.prisma.db.orm.public.RestrictionPolicies.create(data);
  }

  update(id: string, data: PolicyUpdateInput) {
    return this.prisma.db.orm.public.RestrictionPolicies.where({
      id,
      dateDeleted: null,
    }).update(data);
  }

  updateStatus(ids: string[], isActive: boolean) {
    return this.prisma.db.orm.public.RestrictionPolicies.where((q) =>
      q.id.in(ids),
    )
      .where({ dateDeleted: null })
      .updateAndCount({ isActive });
  }

  delete(id: string, deletedAt: Date) {
    return this.prisma.db.orm.public.RestrictionPolicies.where({
      id,
      dateDeleted: null,
    }).update({ dateDeleted: deletedAt });
  }

  deleteMany(ids: string[], deletedAt: Date) {
    return this.prisma.db.orm.public.RestrictionPolicies.where((policy) =>
      policy.id.in(ids),
    )
      .where({ dateDeleted: null })
      .updateAndCount({
        dateDeleted: deletedAt,
        deletedByGroup: false,
      });
  }

  restore(id: string) {
    return this.prisma.db.orm.public.RestrictionPolicies.where({ id })
      .where(({ dateDeleted }) => dateDeleted.isNotNull())
      .where({ deletedByGroup: false })
      .update({ dateDeleted: null });
  }

  restoreMany(ids: string[]) {
    return this.prisma.db.orm.public.RestrictionPolicies.where((policy) =>
      policy.id.in(ids),
    )
      .where({ deletedByGroup: false })
      .where((policy) => policy.dateDeleted.isNotNull())
      .updateAndCount({ dateDeleted: null });
  }

  async statistics() {
    const { now, expiryWithGrace } = getExpiryFilterBoundaries();

    const policies = this.prisma.db.sql.public.RestrictionPolicies;

    const nowParam = param(now, {
      codecId: policies.columns.expiresAt.codecId,
    });

    const expiryWithGraceParam = param(expiryWithGrace, {
      codecId: policies.columns.expiresAt.codecId,
    });

    const plan = policies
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

  assignGroup(ids: string[], groupId: string | null) {
    const query = this.prisma.db.orm.public.RestrictionPolicies.where(
      (policy) => policy.id.in(ids),
    ).where({ dateDeleted: null });

    if (groupId === null) {
      return query
        .where((policy) => policy.groupId.isNotNull())
        .updateAndCount({ groupId: null });
    }

    return query
      .where((policy) =>
        or(policy.groupId.isNull(), policy.groupId.neq(groupId)),
      )
      .updateAndCount({ groupId });
  }

  activeRules() {
    const now = new Date();
    return this.prisma.db.orm.public.RestrictionPolicies.where({
      dateDeleted: null,
      isActive: true,
    })
      .where((q) => or(q.expiresAt.isNull(), q.expiresAt.gt(now)))
      .where((q) =>
        or(
          q.groupId.isNull(),
          q.group.some((g) => and(g.isActive.eq(true), g.dateDeleted.isNull())),
        ),
      )
      .all();
  }

  private filteredQuery(filters: PolicyFilters) {
    const {
      search,
      deleted,
      status,
      type,
      category,
      action,
      source,
      expiryStatus,
      createdFrom,
      createdTo,
      expiresFrom,
      expiresTo,
      groupId,
    } = filters;
    let query = this.prisma.db.orm.public.RestrictionPolicies;

    // Deleted status
    if (deleted === true) {
      query = query.where((q) => q.dateDeleted.isNotNull());
    } else if (deleted === false) {
      query = query.where((q) => q.dateDeleted.isNull());
    }

    // Active / inactive status
    if (status !== undefined) {
      query = query.where({ isActive: status === 'active' });
    }

    if (type) query = query.where({ type });
    if (category) query = query.where({ category });
    if (action) query = query.where({ action });
    if (source) query = query.where({ source });

    // SEARCH (value, reason, type, category, action, source)
    if (search) {
      const pattern = `%${search}%`;
      query = query.where((q) =>
        or(
          q.type.ilike(pattern),
          q.value.ilike(pattern),
          q.category.ilike(pattern),
          q.action.ilike(pattern),
          q.source.ilike(pattern),
          q.reason.ilike(pattern),
        ),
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

    // GROUP ID
    if (groupId !== undefined) query = query.where({ groupId });

    return query;
  }
}
