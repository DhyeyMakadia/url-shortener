import { Injectable } from '@nestjs/common';
import { and, or } from '@prisma/orm-postgres/orm-client';
import { PrismaService } from '../prisma/prisma.service.js';
import {
  PolicyCreateInput,
  PolicyFilters,
  PolicyUpdateInput,
} from './url-safety.types.js';
import { URL_EXPIRING_SOON_DAYS } from '../common/constants.js';
import { addDays } from '../common/functions.js';

@Injectable()
export class UrlSafetyPolicyRepository {
  constructor(private readonly prisma: PrismaService) {}

  async findAll(filters: PolicyFilters) {
    const { page, limit, sortBy, order } = filters;

    const policies = this.filteredQuery(filters);

    const [data, total] = await Promise.all([
      policies
        .limit(limit)
        .offset((page - 1) * limit)
        .orderBy([(q) => q[sortBy][order](), ({ id }) => id.asc()])
        .all(),
      policies
        .aggregate(({ count }) => ({ total: count() }))
        .then(({ total }) => total),
    ]);

    const totalPages = Math.ceil(total / limit);

    return {
      data,
      pagination: {
        page,
        limit,
        total,
        totalPages,
        hasNextPage: page < totalPages,
        hasPreviousPage: page > 1 && total > 0,
      },
    };
  }

  findById(id: string) {
    return this.prisma.db.orm.public.RestrictionPolicies.where({ id }).first();
  }

  create(data: PolicyCreateInput) {
    return this.prisma.db.orm.public.RestrictionPolicies.create(data);
  }

  updateById(id: string, data: PolicyUpdateInput) {
    return this.prisma.db.orm.public.RestrictionPolicies.where({
      id,
      dateDeleted: null,
    }).update(data);
  }

  delete(id: string, deletedAt: Date) {
    return this.prisma.db.orm.public.RestrictionPolicies.where({
      id,
      dateDeleted: null,
    }).update({
      dateDeleted: deletedAt,
    });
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
    } = filters;
    let query = this.prisma.db.orm.public.RestrictionPolicies;

    // Deleted status
    if (deleted === true) {
      query = query.where((q) => q.dateDeleted.isNotNull());
    } else if (deleted === false) {
      query = query.where((q) => q.dateDeleted.isNull());
    }

    // Active / inactive status
    if (status === 'active') {
      query = query.where({ isActive: true });
    } else if (status === 'inactive') {
      query = query.where({ isActive: false });
    }

    if (type) {
      query = query.where({ type });
    }

    if (category) {
      query = query.where({ category });
    }

    if (action) {
      query = query.where({ action });
    }

    if (source) {
      query = query.where({ source });
    }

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
        const expiryLimit = addDays(now, URL_EXPIRING_SOON_DAYS);

        query = query.where((q) =>
          and(q.expiresAt.gt(now), q.expiresAt.lte(expiryLimit)),
        );
        break;
      }
      case 'never':
        query = query.where((q) => q.expiresAt.isNull());
        break;
    }

    return query;
  }
}
