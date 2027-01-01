import { Injectable } from '@nestjs/common';
import { PrismaService } from '../prisma/prisma.service.js';
import {
  GroupCreateInput,
  GroupFilters,
  GroupUpdateInput,
} from './url-safety.types.js';
import { buildPagination } from '../common/utils/pagination.util.js';
import { or } from '@prisma/orm-postgres/orm-client';

@Injectable()
export class GroupRepository {
  constructor(private readonly prisma: PrismaService) {}

  async findAll(filters: GroupFilters) {
    const { page, limit, sortBy, order } = filters;

    const query = this.filteredQuery(filters);

    const [data, total] = await Promise.all([
      query
        .limit(limit)
        .offset((page - 1) * limit)
        .orderBy([(q) => q[sortBy][order](), ({ id }) => id.asc()])
        .all(),

      query
        .aggregate(({ count }) => ({
          total: count(),
        }))
        .then(({ total }) => total),
    ]);

    return {
      data,
      pagination: buildPagination(page, limit, total),
    };
  }

  findById(id: string) {
    return this.prisma.db.orm.public.RestrictionGroups.where({ id }).first();
  }

  create(data: GroupCreateInput) {
    return this.prisma.db.orm.public.RestrictionGroups.create(data);
  }

  update(id: string, data: GroupUpdateInput) {
    return this.prisma.db.orm.public.RestrictionGroups.where({
      id,
      dateDeleted: null,
    }).update(data);
  }

  updateStatus(ids: string[], isActive: boolean) {
    return this.prisma.db.orm.public.RestrictionGroups.where((q) =>
      q.id.in(ids),
    )
      .where({ dateDeleted: null })
      .updateAndCount({ isActive });
  }

  delete(id: string, deletedAt: Date) {
    return this.prisma.db.transaction(async (tx) => {
      const deletedGroup = await tx.orm.public.RestrictionGroups.where({
        id,
        dateDeleted: null,
      }).update({ dateDeleted: deletedAt });

      if (!deletedGroup) {
        return null;
      }

      await tx.orm.public.RestrictionPolicies.where({
        groupId: id,
        dateDeleted: null,
      }).updateAndCount({
        dateDeleted: deletedAt,
        deletedByGroup: true,
      });

      return deletedGroup;
    });
  }

  deleteMany(ids: string[], deletedAt: Date) {
    return this.prisma.db.transaction(async (tx) => {
      const groups = await tx.orm.public.RestrictionGroups.where((group) =>
        group.id.in(ids),
      )
        .where({ dateDeleted: null })
        .all();

      const groupIds = groups.map((group) => group.id);

      if (groupIds.length === 0) {
        return {
          deletedGroups: 0,
          deletedPolicies: 0,
        };
      }

      const deletedGroups = await tx.orm.public.RestrictionGroups.where(
        (group) => group.id.in(groupIds),
      )
        .where({ dateDeleted: null })
        .updateAndCount({ dateDeleted: deletedAt });

      const deletedPolicies = await tx.orm.public.RestrictionPolicies.where(
        (policy) => policy.groupId.in(groupIds),
      )
        .where({ dateDeleted: null })
        .updateAndCount({
          dateDeleted: deletedAt,
          deletedByGroup: true,
        });

      return {
        deletedGroups,
        deletedPolicies,
      };
    });
  }

  restore(id: string) {
    return this.prisma.db.transaction(async (tx) => {
      const restoredGroup = await tx.orm.public.RestrictionGroups.where({ id })
        .where((group) => group.dateDeleted.isNotNull())
        .update({ dateDeleted: null });

      if (!restoredGroup) {
        return null;
      }

      await tx.orm.public.RestrictionPolicies.where({
        groupId: id,
        deletedByGroup: true,
      })
        .where((policy) => policy.dateDeleted.isNotNull())
        .updateAndCount({
          dateDeleted: null,
          deletedByGroup: false,
        });

      return restoredGroup;
    });
  }

  restoreMany(ids: string[]) {
    return this.prisma.db.transaction(async (tx) => {
      const groups = await tx.orm.public.RestrictionGroups.where((group) =>
        group.id.in(ids),
      )
        .where((group) => group.dateDeleted.isNotNull())
        .all();

      const groupIds = groups.map((group) => group.id);

      if (groupIds.length === 0) {
        return {
          restoredGroups: 0,
          restoredPolicies: 0,
        };
      }

      const restoredGroups = await tx.orm.public.RestrictionGroups.where(
        (group) => group.id.in(groupIds),
      )
        .where((group) => group.dateDeleted.isNotNull())
        .updateAndCount({ dateDeleted: null });

      const restoredPolicies = await tx.orm.public.RestrictionPolicies.where(
        (policy) => policy.groupId.in(groupIds),
      )
        .where({ deletedByGroup: true })
        .where((policy) => policy.dateDeleted.isNotNull())
        .updateAndCount({
          dateDeleted: null,
          deletedByGroup: false,
        });

      return {
        restoredGroups,
        restoredPolicies,
      };
    });
  }

  async statistics() {
    const groups = this.prisma.db.sql.public.RestrictionGroups;

    const plan = groups
      .select((f, fns) => ({
        // All records.
        total: fns.count(),

        // P1: all deleted records.
        deleted: fns.raw`
            COUNT(*) FILTER (
              WHERE ${f.dateDeleted} IS NOT NULL
            )
          `.returns('pg/int8number@1'),

        // Active, not deleted.
        active: fns.raw`
            COUNT(*) FILTER (
              WHERE ${f.dateDeleted} IS NULL
              AND ${f.isActive} = TRUE
            )
          `.returns('pg/int8number@1'),

        // Inactive, not deleted.
        inactive: fns.raw`
            COUNT(*) FILTER (
              WHERE ${f.dateDeleted} IS NULL
              AND ${f.isActive} = FALSE
            )
          `.returns('pg/int8number@1'),
      }))
      .build();

    const [stats] = await this.prisma.db.query(plan);

    return stats;
  }

  private filteredQuery(filters: GroupFilters) {
    const { status, search, createdFrom, createdTo, deleted } = filters;
    let query = this.prisma.db.orm.public.RestrictionGroups;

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

    // SEARCH (name, description)
    if (search) {
      const pattern = `%${search}%`;
      query = query.where((q) =>
        or(q.name.ilike(pattern), q.description.ilike(pattern)),
      );
    }

    // CREATED DATE RANGE
    if (createdFrom) query = query.where((q) => q.createdAt.gte(createdFrom));
    if (createdTo) query = query.where((q) => q.createdAt.lte(createdTo));

    return query;
  }
}
