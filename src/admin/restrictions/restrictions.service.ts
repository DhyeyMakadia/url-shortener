import {
  BadRequestException,
  ConflictException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { UrlSafetyPolicyRepository } from '../../url-safety/url-safety-policy.repository.js';
import { UrlSafetyService } from '../../url-safety/url-safety.service.js';
import { CreateRestrictionPolicyDto } from './dtos/create-restriction-policy.dto.js';
import {
  PolicyCreateInput,
  PolicyFilters,
  PolicyUpdateInput,
  RestrictionType,
} from '../../url-safety/url-safety.types.js';
import { UpdateRestrictionPolicyDto } from './dtos/update-restriction-policy.dto.js';
import { VALUE_HINTS } from '../../url-safety/validators/is-restriction-value.validator.js';
import { isValidRuleValue } from '../../url-safety/restriction.evaluator.js';
import { RESTRICTION_TYPE } from '../../url-safety/url-safety.constants.js';
import { UrlSafetyGroupRepository } from '../../url-safety/url-safety-group.repository.js';
import { GetRestrictionPoliciesQueryDto } from './dtos/get-restriction-policies-query.dto.js';
import { buildDateRange } from '../../common/utils/date-range.util.js';

@Injectable()
export class RestrictionsService {
  constructor(
    private readonly policyRepository: UrlSafetyPolicyRepository,
    private readonly groupRepository: UrlSafetyGroupRepository,
    private readonly urlSafetyService: UrlSafetyService,
  ) {}

  async findAll(query: GetRestrictionPoliciesQueryDto) {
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

    const data: PolicyFilters = {
      ...query,
      createdFrom: createdRange.from,
      createdTo: createdRange.to,
      expiresFrom: expiryRange.from,
      expiresTo: expiryRange.to,
    };

    return this.policyRepository.findAll(data);
  }

  async findById(id: string) {
    return this.policyRepository.findById(id);
  }

  async createPolicy(dto: CreateRestrictionPolicyDto) {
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

    await this.urlSafetyService.reload();

    return response;
  }

  async updatePolicy(id: string, updates: UpdateRestrictionPolicyDto) {
    const existing = await this.policyRepository.findById(id);
    if (!existing || existing.dateDeleted !== null) {
      throw new NotFoundException('Restriction policy not found.');
    }

    const data = await this.buildUpdateData(updates, {
      type: existing.type,
      value: existing.value,
    });

    const updated = await this.policyRepository.updateById(id, data);

    if (!updated) {
      throw new NotFoundException('Restriction policy not found.');
    }

    await this.urlSafetyService.reload();

    return updated;
  }

  async deletePolicy(id: string) {
    const existing = await this.policyRepository.findById(id);

    if (!existing || existing.dateDeleted) {
      throw new NotFoundException('Restriction policy not found.');
    }

    const deleted = await this.policyRepository.delete(id, new Date());

    if (!deleted) {
      throw new NotFoundException('Restriction policy not found.');
    }

    await this.urlSafetyService.reload();

    return deleted;
  }

  async restorePolicy(id: string) {
    const existing = await this.policyRepository.findById(id);

    if (!existing || existing.dateDeleted === null) {
      throw new NotFoundException('Deleted restriction policy not found.');
    }

    if (existing.groupId !== null) {
      const group = await this.groupRepository.findById(existing.groupId);

      if (!group || group.dateDeleted) {
        throw new ConflictException(
          'Restore the restriction group before restoring this policy.',
        );
      }
    }

    const restored = await this.policyRepository.restore(id);

    if (!restored) {
      throw new NotFoundException('Deleted restriction policy not found.');
    }

    await this.urlSafetyService.reload();

    return restored;
  }

  async getPolicyStats() {
    return this.policyRepository.getStats();
  }

  private async buildUpdateData(
    updates: UpdateRestrictionPolicyDto,
    existing: { type: RestrictionType; value: string },
  ): Promise<PolicyUpdateInput> {
    const { expiresAt, ...fields } = updates;
    const data: PolicyUpdateInput = { ...fields };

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

        if (!group || group.dateDeleted !== null) {
          throw new NotFoundException('Restriction group not found.');
        }

        data.groupId = updates.groupId;
      }
    }

    if (expiresAt !== undefined) {
      if (expiresAt === null) {
        data.expiresAt = null;
      } else {
        const date = new Date(expiresAt);

        if (date <= new Date()) {
          throw new BadRequestException('Expiry date must be a future date.');
        }

        data.expiresAt = date;
      }
    }

    if (type !== 'DOMAIN') {
      if (updates.includeSubdomains !== undefined) {
        throw new BadRequestException(
          'includeSubdomains can only be set for DOMAIN restrictions.',
        );
      }
      data.includeSubdomains = false;
    }

    if (Object.keys(data).length === 0) {
      throw new BadRequestException(
        'At least one field must be provided for update.',
      );
    }

    return data;
  }
}
