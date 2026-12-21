import { ApiPropertyOptional } from '@nestjs/swagger';
import { Transform } from 'class-transformer';
import {
  IsEnum,
  IsIn,
  IsOptional,
  IsString,
  IsUUID,
  MaxLength,
} from 'class-validator';
import { trim } from '../../../../common/functions.js';
import { BaseListQueryDto } from '../../../../common/dtos/base-list-query.dto.js';
import {
  RESTRICTION_ACTION,
  RESTRICTION_CATEGORY,
  RESTRICTION_SOURCE,
  RESTRICTION_TYPE,
} from '../../../../url-safety/url-safety.constants.js';
import type {
  PolicySortBy,
  RestrictionAction,
  RestrictionCategory,
  RestrictionSource,
  RestrictionType,
} from '../../../../url-safety/url-safety.types.js';
import { IsOptionalNotNull } from '../../../../common/validators/is-optional-not-null.validator.js';

const SORT_FIELDS = [
  'createdAt',
  'updatedAt',
  'expiresAt',
  'priority',
] as const;

export class GetRestrictionPoliciesQueryDto extends BaseListQueryDto {
  @ApiPropertyOptional({
    example: 'createdAt',
    default: 'createdAt',
    enum: SORT_FIELDS,
  })
  @IsOptional()
  @Transform(trim)
  @IsIn(SORT_FIELDS)
  sortBy: PolicySortBy = 'createdAt';

  @IsOptional()
  @IsEnum(RESTRICTION_TYPE)
  type?: RestrictionType;

  @IsOptional()
  @IsEnum(RESTRICTION_CATEGORY)
  category?: RestrictionCategory;

  @IsOptional()
  @IsEnum(RESTRICTION_ACTION)
  action?: RestrictionAction;

  @IsOptional()
  @IsEnum(RESTRICTION_SOURCE)
  source?: RestrictionSource;

  @ApiPropertyOptional({
    example: 'github.com',
    description: 'Search by value, reason, type, category, action, or source.',
  })
  @IsOptional()
  @Transform(trim)
  @IsString()
  @MaxLength(200)
  search?: string;

  @Transform(({ value }: { value: unknown }) =>
    value === 'null' ? null : value,
  )
  @IsOptionalNotNull()
  @IsUUID()
  groupId?: string | null;
}
