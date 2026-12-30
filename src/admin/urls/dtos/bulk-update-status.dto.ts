import { ApiPropertyOptional } from '@nestjs/swagger';
import {
  ArrayMaxSize,
  ArrayMinSize,
  ArrayUnique,
  IsArray,
  IsBoolean,
  IsUUID,
} from 'class-validator';

export class BulkUpdateStatusDto {
  @ApiPropertyOptional({
    example: false,
    description: 'Enable or disable the short URL.',
  })
  @IsBoolean()
  isActive!: boolean;

  @ApiPropertyOptional({
    example: ['id_1', 'id_2'],
    description: 'List of Ids.',
  })
  @IsArray()
  @ArrayMinSize(1)
  @ArrayMaxSize(100)
  @ArrayUnique()
  @IsUUID('all', { each: true })
  ids!: string[];
}
