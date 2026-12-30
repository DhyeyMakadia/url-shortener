import {
  IsDateString,
  IsIn,
  IsOptional,
  IsString,
  Matches,
} from 'class-validator';
import { BaseListQueryDto } from './base-list-query.dto.js';
import type { ExpiryStatus } from '../types/list-filters.types.js';
import { ApiPropertyOptional } from '@nestjs/swagger';
import { trim } from '../functions.js';
import { Transform } from 'class-transformer';

const EXPIRY_STATUSES = ['valid', 'expired', 'expiringSoon', 'never'] as const;

export class ExpiryListQueryDto extends BaseListQueryDto {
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
    format: 'date',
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
    format: 'date',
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
