import { Transform } from 'class-transformer';
import { IsIn, IsOptional, IsString, MaxLength } from 'class-validator';
import { BaseListQueryDto } from '../../../../common/dtos/base-list-query.dto.js';
import type { GroupSortBy } from '../../../../url-safety/url-safety.types.js';
import { trim } from '../../../../common/functions.js';
import { ApiPropertyOptional } from '@nestjs/swagger';

const SORT_FIELDS = ['createdAt', 'updatedAt', 'name'] as const;

export class GetGroupsQueryDto extends BaseListQueryDto {
  @ApiPropertyOptional({
    description: 'Field to sort by',
    default: 'createdAt',
    enum: SORT_FIELDS,
  })
  @IsOptional()
  @Transform(trim)
  @IsIn(SORT_FIELDS)
  sortBy: GroupSortBy = 'createdAt';

  @ApiPropertyOptional({ description: 'Search term', maxLength: 200 })
  @IsOptional()
  @Transform(trim)
  @IsString()
  @MaxLength(200)
  search?: string;
}
