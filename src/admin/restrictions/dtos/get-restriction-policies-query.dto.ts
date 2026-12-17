import { ApiPropertyOptional } from '@nestjs/swagger';
import { Transform, Type } from 'class-transformer';
import {
  IsBoolean,
  IsEnum,
  IsIn,
  IsInt,
  IsOptional,
  IsString,
  Max,
  MaxLength,
  Min,
} from 'class-validator';
import { trim } from '../../../common/functions.js';
import {
  RESTRICTION_ACTION,
  RESTRICTION_CATEGORY,
  RESTRICTION_SOURCE,
  RESTRICTION_TYPE,
} from '../../../url-safety/url-safety.constants.js';
import type {
  RestrictionAction,
  RestrictionCategory,
  RestrictionSource,
  RestrictionType,
} from '../../../url-safety/url-safety.types.js';

const SORT_FIELDS = [
  'createdAt',
  'updatedAt',
  'expiresAt',
  'priority',
] as const;

const EXPIRY_STATUSES = ['valid', 'expired', 'expiringSoon', 'never'] as const;

export class GetRestrictionPoliciesQueryDto {
  @ApiPropertyOptional({ example: 1, default: 1, minimum: 1 })
  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(1)
  page = 1;

  @ApiPropertyOptional({
    example: 20,
    default: 20,
    minimum: 1,
    maximum: 100,
  })
  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(1)
  @Max(100)
  limit = 20;

  @ApiPropertyOptional({
    example: 'createdAt',
    default: 'createdAt',
    enum: ['createdAt', 'updatedAt', 'expiresAt', 'priority'],
  })
  @IsOptional()
  @Transform(trim)
  @IsIn(SORT_FIELDS)
  sortBy: (typeof SORT_FIELDS)[number] = 'createdAt';

  @ApiPropertyOptional({
    example: 'desc',
    default: 'desc',
    enum: ['asc', 'desc'],
  })
  @IsOptional()
  @Transform(trim)
  @IsIn(['asc', 'desc'])
  order: 'asc' | 'desc' = 'desc';

  @ApiPropertyOptional({
    example: 'active',
    enum: ['active', 'inactive'],
    description: 'Filter Policies by their active status.',
  })
  @IsOptional()
  @Transform(trim)
  @IsIn(['active', 'inactive'])
  status?: 'active' | 'inactive';

  @ApiPropertyOptional({
    example: false,
    default: false,
    description: 'Include soft-deleted Policy records.',
  })
  @IsOptional()
  @Transform(trim)
  @Transform(({ value }: { value: 'true' | 'false' }) => {
    if (value === 'true') return true;
    if (value === 'false') return false;
    return value;
  })
  @IsBoolean()
  deleted?: boolean;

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
    example: 'github',
    description: 'Search by value, reason etc.',
  })
  @IsOptional()
  @Transform(trim)
  @IsString()
  @MaxLength(200)
  search?: string;

  @IsOptional()
  @IsIn(EXPIRY_STATUSES)
  expiryStatus?: (typeof EXPIRY_STATUSES)[number];
}
