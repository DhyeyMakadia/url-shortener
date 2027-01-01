import {
  BadRequestException,
  ConflictException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { PolicyRepository } from '../../../url-safety/policy.repository.js';
import { GroupRepository } from '../../../url-safety/group.repository.js';
import { UrlSafetyService } from '../../../url-safety/url-safety.service.js';
import { buildDateRange } from '../../../common/utils/date-range.util.js';
import { isValidRuleValue } from '../../../url-safety/restriction.evaluator.js';
import { RESTRICTION_TYPE } from '../../../url-safety/url-safety.constants.js';
import {
  PolicyFilters,
  PolicyCreateInput,
  RestrictionType,
  PolicyUpdateInput,
} from '../../../url-safety/url-safety.types.js';
import { VALUE_HINTS } from '../../../url-safety/validators/is-restriction-value.validator.js';
import { CreatePolicyDto } from './dtos/create-policy.dto.js';
import { GetPoliciesQueryDto } from './dtos/get-policies-query.dto.js';
import { UpdatePolicyDto } from './dtos/update-policy.dto.js';
import { BulkPolicyIdsDto } from './dtos/bulk-policy-ids.dto.js';
import { AssignPoliciesToGroupDto } from './dtos/assign-policies-to-group.dto.js';
import { BulkUpdateStatusDto } from '../../../common/dtos/bulk-update-status.dto.js';

@Injectable()
export class PoliciesService {
  constructor(
    private readonly policyRepository: PolicyRepository,
    private readonly groupRepository: GroupRepository,
    private readonly urlSafetyService: UrlSafetyService,
  ) {}

  async findAll(query: GetPoliciesQueryDto) {
    const createdRange = buildDateRange(
      query.createdFrom,
      query.createdTo,
      'Created date',
    );
    const expiryRange = buildDateRange(
      query.expiresFrom,
      query.expiresTo,
      'Expiry date',
    );

    const filters: PolicyFilters = {
      ...query,
      createdFrom: createdRange.from,
      createdTo: createdRange.to,
      expiresFrom: expiryRange.from,
      expiresTo: expiryRange.to,
    };

    return this.policyRepository.findAll(filters);
  }

  async findById(id: string) {
    const response = await this.policyRepository.findById(id);
    if (!response) throw new NotFoundException('Record not found.');
    return response;
  }

  async create(dto: CreatePolicyDto) {
    const now = new Date();
    const { expiresAt, ...fields } = dto;
    const data: PolicyCreateInput = {
      ...fields,
      includeSubdomains:
        dto.type === RESTRICTION_TYPE.Domain
          ? (dto.includeSubdomains ?? true)
          : false,
      tags: dto.tags ?? undefined,
      priority: dto.priority ?? undefined,
    };

    if (
      dto.type !== RESTRICTION_TYPE.Domain &&
      dto.includeSubdomains !== undefined
    ) {
      throw new BadRequestException(
        'includeSubdomains can only be set for DOMAIN restrictions.',
      );
    }

    if (expiresAt != null) {
      data.expiresAt = new Date(expiresAt);

      if (Number.isNaN(data.expiresAt.getTime()) || data.expiresAt <= now) {
        throw new BadRequestException('Expiry date must be a future date.');
      }
    }

    if (dto.groupId != null) {
      const group = await this.groupRepository.findById(dto.groupId);

      if (!group || group.dateDeleted !== null) {
        throw new NotFoundException('Restriction group not found.');
      }

      data.groupId = dto.groupId;
    }

    const response = await this.policyRepository.create(data);

    await this.urlSafetyService.invalidate();

    return response;
  }

  async update(id: string, updates: UpdatePolicyDto) {
    const existing = await this.policyRepository.findById(id);

    if (!existing || existing.dateDeleted !== null) {
      throw new NotFoundException('Restriction policy not found.');
    }

    const data = await this.buildUpdateData(updates, {
      type: existing.type,
      value: existing.value,
    });

    const updated = await this.policyRepository.update(id, data);

    if (!updated) {
      throw new NotFoundException('Restriction policy not found.');
    }

    await this.urlSafetyService.invalidate();

    return updated;
  }

  async updateStatus({ ids, isActive }: BulkUpdateStatusDto) {
    const updatedCount = await this.policyRepository.updateStatus(
      ids,
      isActive,
    );

    await this.urlSafetyService.invalidate();
    return { updatedCount };
  }

  async delete(id: string) {
    const existing = await this.policyRepository.findById(id);

    if (!existing || existing.dateDeleted) {
      throw new NotFoundException('Restriction policy not found.');
    }

    const deleted = await this.policyRepository.delete(id, new Date());

    if (!deleted) {
      throw new NotFoundException('Restriction policy not found.');
    }

    await this.urlSafetyService.invalidate();

    return deleted;
  }

  async deleteMany({ ids }: BulkPolicyIdsDto) {
    const deletedCount = await this.policyRepository.deleteMany(
      ids,
      new Date(),
    );

    if (deletedCount > 0) {
      await this.urlSafetyService.invalidate();
    }

    return { deletedCount };
  }

  async restore(id: string) {
    const existing = await this.policyRepository.findById(id);

    if (!existing || existing.dateDeleted === null) {
      throw new NotFoundException('Deleted restriction policy not found.');
    }

    if (existing.deletedByGroup) {
      throw new ConflictException(
        'This policy was deleted with its group. Restore the group instead.',
      );
    }

    const restored = await this.policyRepository.restore(id);

    if (!restored) {
      throw new NotFoundException('Deleted restriction policy not found.');
    }

    await this.urlSafetyService.invalidate();

    return restored;
  }

  async restoreMany({ ids }: BulkPolicyIdsDto) {
    const restoredCount = await this.policyRepository.restoreMany(ids);

    if (restoredCount > 0) {
      await this.urlSafetyService.invalidate();
    }

    return { restoredCount };
  }

  async statistics() {
    return this.policyRepository.statistics();
  }

  async assignGroup(data: AssignPoliciesToGroupDto) {
    if (data.groupId !== null) {
      const group = await this.groupRepository.findById(data.groupId);

      if (!group || group.dateDeleted) {
        throw new NotFoundException('Restriction group not found.');
      }
    }

    const updatedCount = await this.policyRepository.assignGroup(
      data.ids,
      data.groupId,
    );

    if (updatedCount > 0) {
      await this.urlSafetyService.invalidate();
    }

    return { updatedCount };
  }

  private async buildUpdateData(
    updates: UpdatePolicyDto,
    existing: { type: RestrictionType; value: string },
  ): Promise<PolicyUpdateInput> {
    const { expiresAt, ...fields } = updates;
    const data: PolicyUpdateInput = { ...fields };

    if (Object.values(updates).every((value) => value === undefined)) {
      throw new BadRequestException(
        'At least one field must be provided for update.',
      );
    }

    const type = updates.type ?? existing.type;
    const value = updates.value ?? existing.value;
    if (updates.type !== undefined || updates.value !== undefined) {
      if (!isValidRuleValue(type, value)) {
        throw new BadRequestException(
          `value must be ${VALUE_HINTS[type]} for type ${type}.`,
        );
      }
    }

    if (updates.groupId !== undefined) {
      if (updates.groupId === null) {
        data.groupId = null;
      } else {
        const group = await this.groupRepository.findById(updates.groupId);

        if (!group || group.dateDeleted) {
          throw new NotFoundException('Restriction group not found.');
        }

        data.groupId = updates.groupId;
      }
    }

    if (expiresAt !== undefined) {
      const date = expiresAt === null ? null : new Date(expiresAt);
      if (date && date <= new Date()) {
        throw new BadRequestException('Expiry date must be a future date.');
      }
      data.expiresAt = date;
    }

    if (type !== 'DOMAIN') {
      if (updates.includeSubdomains !== undefined) {
        throw new BadRequestException(
          'includeSubdomains can only be set for DOMAIN restrictions.',
        );
      }
      data.includeSubdomains = false;
    }

    return data;
  }
}
