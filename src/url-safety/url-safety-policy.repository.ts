import { Injectable } from '@nestjs/common';
import { and, or } from '@prisma/orm-postgres/orm-client';
import { PrismaService } from '../prisma/prisma.service.js';
import {
  PolicyCreateInput,
  PolicyFilters,
  PolicyOrderType,
  PolicySortByType,
  PolicyUpdateInput,
} from './url-safety.types.js';

@Injectable()
export class UrlSafetyPolicyRepository {
  constructor(private readonly prisma: PrismaService) {}

  findAll(
    page: number,
    limit: number,
    sortBy: PolicySortByType,
    order: PolicyOrderType,
    filters: PolicyFilters,
  ) {
    const query = this.filteredQuery(filters);
    return query
      .limit(limit)
      .offset((page - 1) * limit)
      .orderBy([
        (q) => (order === 'asc' ? q[sortBy].asc() : q[sortBy].desc()),
        ({ id }) => id.desc(),
      ])
      .all();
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
    const { search } = filters;
    let query = this.prisma.db.orm.public.RestrictionPolicies;

    // SEARCH (value, reason, tags)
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
          q.tags.ilike(pattern),
        ),
      );
    }

    return query;
  }
}
