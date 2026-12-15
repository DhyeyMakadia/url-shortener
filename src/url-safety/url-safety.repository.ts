import { Injectable } from '@nestjs/common';
import { and, or } from '@prisma/orm-postgres/orm-client';
import { PrismaService } from 'src/prisma/prisma.service.js';

@Injectable()
export class UrlSafetyRepository {
  constructor(private readonly prisma: PrismaService) {}

  findAll(
    page: number,
    limit: number,
    sortBy: 'createdAt' | 'updatedAt' | 'expiresAt' | 'priority',
    order: 'asc' | 'desc',
    filters: any,
  ) {}

  create(data: any) {}

  update(id: string, data: any) {}

  delete(id: string) {}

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
}
