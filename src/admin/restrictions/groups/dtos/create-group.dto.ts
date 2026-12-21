import { Transform } from 'class-transformer';
import { IsBoolean, IsOptional, IsString, MaxLength } from 'class-validator';
import { trim } from '../../../../common/functions.js';
import { IsOptionalNotNull } from '../../../../common/validators/is-optional-not-null.validator.js';

export class CreateGroupDto {
  @Transform(trim)
  @IsString()
  @MaxLength(100)
  name!: string;

  @IsOptional()
  @Transform(trim)
  @IsString()
  @MaxLength(500)
  description?: string | null;

  @IsOptionalNotNull()
  @IsBoolean()
  isActive?: boolean;
}
