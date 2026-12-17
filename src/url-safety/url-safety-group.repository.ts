import { Injectable } from '@nestjs/common';
import { PrismaService } from '../prisma/prisma.service.js';

@Injectable()
export class UrlSafetyGroupRepository {
  constructor(private readonly prisma: PrismaService) {}

  findById(id: string) {
    return this.prisma.db.orm.public.RestrictionGroups.where({ id }).first();
  }

  create(data: any) {
    return this.prisma.db.orm.public.RestrictionGroups.create(data);
  }

  updateById(id: string, data: any) {
    return this.prisma.db.orm.public.RestrictionGroups.where({
      id,
      dateDeleted: null,
    }).update(data);
  }

  delete(id: string, deletedAt: Date) {
    return this.prisma.db.orm.public.RestrictionGroups.where({
      id,
      dateDeleted: null,
    }).update({
      dateDeleted: deletedAt,
    });
  }
}
