import {
  ArrayMaxSize,
  IsArray,
  IsBoolean,
  IsDateString,
  IsEnum,
  IsInt,
  IsOptional,
  IsString,
  IsUUID,
  Matches,
  Max,
  MaxLength,
  Min,
} from 'class-validator';
import {
  RESTRICTION_ACTION,
  RESTRICTION_CATEGORY,
  RESTRICTION_TYPE,
} from '../../../../url-safety/url-safety.constants.js';
import type {
  RestrictionAction,
  RestrictionCategory,
  RestrictionType,
} from '../../../../url-safety/url-safety.types.js';
import { Transform } from 'class-transformer';
import { trim } from '../../../../common/functions.js';
import { IsRestrictionValue } from '../../../../url-safety/validators/is-restriction-value.validator.js';
import { IsOptionalNotNull } from '../../../../common/validators/is-optional-not-null.validator.js';

export class CreateRestrictionPolicyDto {
  @IsEnum(RESTRICTION_TYPE)
  type!: RestrictionType;

  @Transform(trim)
  @IsString()
  @MaxLength(2048)
  @IsRestrictionValue()
  value!: string;

  @IsEnum(RESTRICTION_CATEGORY)
  category!: RestrictionCategory;

  @IsOptionalNotNull()
  @IsEnum(RESTRICTION_ACTION)
  action?: RestrictionAction;

  @IsOptionalNotNull()
  @IsBoolean()
  includeSubdomains?: boolean;

  @IsOptionalNotNull()
  @IsBoolean()
  isActive?: boolean;

  @Transform(({ value }: { value: unknown }) =>
    Array.isArray(value)
      ? [
          ...new Set(
            value.map((tag: unknown) =>
              typeof tag === 'string' ? tag.trim().toLowerCase() : tag,
            ),
          ),
        ]
      : value,
  )
  @IsArray()
  @ArrayMaxSize(20)
  @IsString({ each: true })
  @MaxLength(50, { each: true })
  @Matches(/^[a-z0-9]+(?:-[a-z0-9]+)*$/, {
    each: true,
    message:
      'each tag must use lowercase letters, numbers and single hyphens (e.g. "summer-sale").',
  })
  @IsOptionalNotNull()
  tags?: string[];

  @IsOptional()
  @IsString()
  @MaxLength(500)
  reason?: string | null;

  @IsOptionalNotNull()
  @IsInt()
  @Min(1)
  @Max(1000)
  priority?: number;

  @IsOptional()
  @IsDateString({ strict: true })
  expiresAt?: string | null;

  @IsOptional()
  @IsUUID()
  groupId?: string | null;
}
