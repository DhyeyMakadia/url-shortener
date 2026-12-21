import { ApiPropertyOptional } from '@nestjs/swagger';
import { Transform } from 'class-transformer';
import { IsIn, IsOptional, IsString, MaxLength } from 'class-validator';
import { trim } from '../../../common/functions.js';
import type { UrlSortBy } from '../../../urls/urls.types.js';
import { ExpiryListQueryDto } from '../../../common/dtos/expiry-list-query.dto.js';

const SORT_FIELDS = ['createdAt', 'updatedAt', 'expiresAt', 'code'] as const;

export class GetUrlsQueryDto extends ExpiryListQueryDto {
  @ApiPropertyOptional({
    example: 'createdAt',
    default: 'createdAt',
    enum: SORT_FIELDS,
  })
  @IsOptional()
  @Transform(trim)
  @IsIn(SORT_FIELDS)
  sortBy: UrlSortBy = 'createdAt';

  @ApiPropertyOptional({
    example: 'github',
    description: 'Search by short code or original URL.',
  })
  @IsOptional()
  @Transform(trim)
  @IsString()
  @MaxLength(2048)
  search?: string;
}
