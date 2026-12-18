import { ApiPropertyOptional } from '@nestjs/swagger';
import { Transform, Type } from 'class-transformer';
import {
  IsBoolean,
  IsDateString,
  IsIn,
  IsInt,
  IsOptional,
  IsString,
  Matches,
  Max,
  Min,
} from 'class-validator';
import { trim } from '../functions.js';
import type { ExpiryStatus, SortOrder } from '../types/list-filters.types.js';

const EXPIRY_STATUSES = ['valid', 'expired', 'expiringSoon', 'never'] as const;

export abstract class BaseListQueryDto {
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
    example: 'desc',
    default: 'desc',
    enum: ['asc', 'desc'],
  })
  @IsOptional()
  @Transform(trim)
  @IsIn(['asc', 'desc'])
  order: SortOrder = 'desc';

  @ApiPropertyOptional({
    example: 'active',
    enum: ['active', 'inactive'],
    description: 'Filter records by their active status.',
  })
  @IsOptional()
  @Transform(trim)
  @IsIn(['active', 'inactive'])
  status?: 'active' | 'inactive';

  @ApiPropertyOptional({
    example: false,
    description: 'Filter records by their soft-deletion status.',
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

  @ApiPropertyOptional({
    example: 'expiringSoon',
    enum: EXPIRY_STATUSES,
    description: 'Filter records by expiry status.',
  })
  @IsOptional()
  @Transform(trim)
  @IsIn(EXPIRY_STATUSES)
  expiryStatus?: ExpiryStatus;

  @ApiPropertyOptional({
    example: '2026-12-01',
    description: 'Filter records created on or after this date (YYYY-MM-DD).',
  })
  @IsOptional()
  @Transform(trim)
  @IsString()
  @Matches(/^\d{4}-\d{2}-\d{2}$/, {
    message: 'createdFrom must be in YYYY-MM-DD format.',
  })
  @IsDateString({ strict: true })
  createdFrom?: string;

  @ApiPropertyOptional({
    example: '2026-12-11',
    description: 'Filter records created on or before this date (YYYY-MM-DD).',
  })
  @IsOptional()
  @Transform(trim)
  @IsString()
  @Matches(/^\d{4}-\d{2}-\d{2}$/, {
    message: 'createdTo must be in YYYY-MM-DD format.',
  })
  @IsDateString({ strict: true })
  createdTo?: string;

  @ApiPropertyOptional({
    example: '2026-12-01',
    description: 'Filter records expiring on or after this date (YYYY-MM-DD).',
  })
  @IsOptional()
  @Transform(trim)
  @IsString()
  @Matches(/^\d{4}-\d{2}-\d{2}$/, {
    message: 'expiresFrom must be in YYYY-MM-DD format.',
  })
  @IsDateString({ strict: true })
  expiresFrom?: string;

  @ApiPropertyOptional({
    example: '2026-12-31',
    description: 'Filter records expiring on or before this date (YYYY-MM-DD).',
  })
  @IsOptional()
  @Transform(trim)
  @IsString()
  @Matches(/^\d{4}-\d{2}-\d{2}$/, {
    message: 'expiresTo must be in YYYY-MM-DD format.',
  })
  @IsDateString({ strict: true })
  expiresTo?: string;
}
