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
  MaxLength,
  Min,
} from 'class-validator';
import { trim } from '../../../common/functions.js';

export class GetUrlsQueryDto {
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
    enum: ['createdAt', 'updatedAt', 'expiresAt', 'code'],
  })
  @IsOptional()
  @Transform(trim)
  @IsIn(['createdAt', 'updatedAt', 'expiresAt', 'code'])
  sortBy: 'createdAt' | 'updatedAt' | 'expiresAt' | 'code' = 'createdAt';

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
    description: 'Filter URLs by their active status.',
  })
  @IsOptional()
  @Transform(trim)
  @IsIn(['active', 'inactive'])
  status?: 'active' | 'inactive';

  @ApiPropertyOptional({
    example: false,
    default: false,
    description: 'Include soft-deleted URL records.',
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
    example: 'github',
    description: 'Search by short code or original URL.',
  })
  @IsOptional()
  @Transform(trim)
  @IsString()
  @MaxLength(2048)
  search?: string;

  @ApiPropertyOptional({
    example: 'expiringSoon',
    enum: ['valid', 'expiringSoon', 'expired', 'never'],
    description: 'Filter URL records by expiry status.',
  })
  @IsOptional()
  @Transform(trim)
  @IsIn(['valid', 'expiringSoon', 'expired', 'never'])
  expiryStatus?: 'valid' | 'expiringSoon' | 'expired' | 'never';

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
    description: 'Filter URLs expiring on or after this date (YYYY-MM-DD).',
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
    description: 'Filter URLs expiring on or before this date (YYYY-MM-DD).',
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
