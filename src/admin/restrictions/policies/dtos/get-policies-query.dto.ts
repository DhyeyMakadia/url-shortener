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
import { ExpiryListQueryDto } from '../../../../common/dtos/expiry-list-query.dto.js';

const SORT_FIELDS = [
  'createdAt',
  'updatedAt',
  'expiresAt',
  'priority',
] as const;

export class GetPoliciesQueryDto extends ExpiryListQueryDto {
  @ApiPropertyOptional({
    description: 'Field to sort by',
    default: 'createdAt',
    enum: SORT_FIELDS,
  })
  @IsOptional()
  @Transform(trim)
  @IsIn(SORT_FIELDS)
  sortBy: PolicySortBy = 'createdAt';

  @ApiPropertyOptional({
    description: 'Filter by restriction type',
    enum: RESTRICTION_TYPE,
  })
  @IsOptional()
  @IsEnum(RESTRICTION_TYPE)
  type?: RestrictionType;

  @ApiPropertyOptional({
    description: 'Filter by restriction category',
    enum: RESTRICTION_CATEGORY,
  })
  @IsOptional()
  @IsEnum(RESTRICTION_CATEGORY)
  category?: RestrictionCategory;

  @ApiPropertyOptional({
    description: 'Filter by restriction action',
    enum: RESTRICTION_ACTION,
  })
  @IsOptional()
  @IsEnum(RESTRICTION_ACTION)
  action?: RestrictionAction;

  @ApiPropertyOptional({
    description: 'Filter by restriction source',
    enum: RESTRICTION_SOURCE,
  })
  @IsOptional()
  @IsEnum(RESTRICTION_SOURCE)
  source?: RestrictionSource;

  @ApiPropertyOptional({
    example: 'github.com',
    description: 'Search by value, reason, type, category, action, or source.',
    maxLength: 200,
  })
  @IsOptional()
  @Transform(trim)
  @IsString()
  @MaxLength(200)
  search?: string;

  @ApiPropertyOptional({
    description: 'Filter by group ID',
    type: String,
    format: 'uuid',
    nullable: true,
  })
  @Transform(({ value }: { value: unknown }) =>
    value === 'null' ? null : value,
  )
  @IsOptional()
  @IsUUID()
  groupId?: string | null;
}
