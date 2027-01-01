import {
  BadRequestException,
  ConflictException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { GroupRepository } from '../../../url-safety/group.repository.js';
import { CreateGroupDto } from './dtos/create-group.dto.js';
import { UpdateGroupDto } from './dtos/update-group.dto.js';
import {
  GroupCreateInput,
  GroupFilters,
  GroupUpdateInput,
} from '../../../url-safety/url-safety.types.js';
import { UrlSafetyService } from '../../../url-safety/url-safety.service.js';
import { BulkGroupIdsDto } from './dtos/bulk-group-ids.dto.js';
import { GetGroupsQueryDto } from './dtos/get-groups-query.dto.js';
import { buildDateRange } from '../../../common/utils/date-range.util.js';
import { isUniqueConstraintViolation } from '../../../common/utils/database-error.util.js';
import { BulkUpdateStatusDto } from '../../../common/dtos/bulk-update-status.dto.js';

@Injectable()
export class GroupsService {
  constructor(
    private readonly groupRepository: GroupRepository,
    private readonly urlSafetyService: UrlSafetyService,
  ) {}

  async findAll(query: GetGroupsQueryDto) {
    const createdRange = buildDateRange(
      query.createdFrom,
      query.createdTo,
      'Created date',
    );

    const filters: GroupFilters = {
      ...query,
      createdFrom: createdRange.from,
      createdTo: createdRange.to,
    };

    return this.groupRepository.findAll(filters);
  }

  async findById(id: string) {
    const response = await this.groupRepository.findById(id);
    if (!response) throw new NotFoundException('Record not found.');
    return response;
  }

  async create(dto: CreateGroupDto) {
    const data: GroupCreateInput = { ...dto };
    return this.groupRepository.create(data).catch(handleDuplicateName);
  }

  async update(id: string, updates: UpdateGroupDto) {
    const existing = await this.groupRepository.findById(id);

    if (!existing || existing.dateDeleted) {
      throw new NotFoundException('Restriction group not found.');
    }

    const data = this.buildUpdateData(updates);

    const updated = await this.groupRepository
      .update(id, data)
      .catch(handleDuplicateName);

    if (!updated) {
      throw new NotFoundException('Restriction group not found.');
    }

    await this.urlSafetyService.invalidate();

    return updated;
  }

  async updateStatus({ ids, isActive }: BulkUpdateStatusDto) {
    const updatedCount = await this.groupRepository.updateStatus(ids, isActive);

    await this.urlSafetyService.invalidate();
    return { updatedCount };
  }

  async delete(id: string) {
    const existing = await this.groupRepository.findById(id);

    if (!existing || existing.dateDeleted) {
      throw new NotFoundException('Restriction group not found.');
    }

    const deleted = await this.groupRepository.delete(id, new Date());

    if (!deleted) {
      throw new NotFoundException('Restriction group not found.');
    }

    await this.urlSafetyService.invalidate();

    return deleted;
  }

  async deleteMany({ ids }: BulkGroupIdsDto) {
    const deleted = await this.groupRepository.deleteMany(ids, new Date());

    if (deleted.deletedGroups > 0) {
      await this.urlSafetyService.invalidate();
    }

    return deleted;
  }

  async restore(id: string) {
    const existing = await this.groupRepository.findById(id);

    if (!existing || existing.dateDeleted === null) {
      throw new NotFoundException('Deleted restriction group not found.');
    }

    const restored = await this.groupRepository.restore(id);

    if (!restored) {
      throw new NotFoundException('Deleted restriction group not found.');
    }

    await this.urlSafetyService.invalidate();

    return restored;
  }

  async restoreMany(dto: BulkGroupIdsDto) {
    const restored = await this.groupRepository.restoreMany(dto.ids);

    if (restored.restoredGroups > 0) {
      await this.urlSafetyService.invalidate();
    }

    return restored;
  }

  async statistics() {
    return this.groupRepository.statistics();
  }

  private buildUpdateData(updates: UpdateGroupDto) {
    const data: GroupUpdateInput = {};

    if (updates.name !== undefined) {
      data.name = updates.name;
    }

    if (updates.description !== undefined) {
      data.description = updates.description;
    }

    if (updates.isActive !== undefined) {
      data.isActive = updates.isActive;
    }

    if (Object.keys(data).length === 0) {
      throw new BadRequestException(
        'At least one field must be provided for update.',
      );
    }

    return data;
  }
}

const handleDuplicateName = (error: unknown): never => {
  if (isUniqueConstraintViolation(error, 'RestrictionGroups_name_key')) {
    throw new ConflictException('Restriction group name already exists.');
  }
  throw error;
};
