import { Transform } from 'class-transformer';
import {
  IsBoolean,
  IsNotEmpty,
  IsOptional,
  IsString,
  MaxLength,
} from 'class-validator';
import { trim } from '../../../../common/functions.js';
import { IsOptionalNotNull } from '../../../../common/validators/is-optional-not-null.validator.js';
import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';

export class CreateGroupDto {
  @ApiProperty({ description: 'Group name', maxLength: 100 })
  @Transform(trim)
  @IsString()
  @MaxLength(100)
  @IsNotEmpty()
  name!: string;

  @ApiPropertyOptional({
    description: 'Group description',
    type: String,
    maxLength: 500,
    nullable: true,
  })
  @IsOptional()
  @Transform(trim)
  @IsString()
  @MaxLength(500)
  description?: string | null;

  @ApiPropertyOptional({ description: 'Whether the group is active' })
  @IsOptionalNotNull()
  @IsBoolean()
  isActive?: boolean;
}
