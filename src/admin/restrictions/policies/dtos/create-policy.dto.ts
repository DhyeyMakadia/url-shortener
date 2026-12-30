import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import {
  ArrayMaxSize,
  IsArray,
  IsBoolean,
  IsDateString,
  IsEnum,
  IsInt,
  IsNotEmpty,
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

export class CreatePolicyDto {
  @ApiProperty({ description: 'Restriction type', enum: RESTRICTION_TYPE })
  @IsEnum(RESTRICTION_TYPE)
  type!: RestrictionType;

  @ApiProperty({
    description: 'Restriction value, validated by IsRestrictionValue',
    maxLength: 2048,
  })
  @Transform(trim)
  @IsString()
  @MaxLength(2048)
  @IsRestrictionValue()
  @IsNotEmpty()
  value!: string;

  @ApiProperty({
    description: 'Restriction category',
    enum: RESTRICTION_CATEGORY,
  })
  @IsEnum(RESTRICTION_CATEGORY)
  category!: RestrictionCategory;

  @ApiPropertyOptional({
    description: 'Restriction action',
    enum: RESTRICTION_ACTION,
  })
  @IsOptionalNotNull()
  @IsEnum(RESTRICTION_ACTION)
  action?: RestrictionAction;

  @ApiPropertyOptional({ description: 'Whether subdomains are included' })
  @IsOptionalNotNull()
  @IsBoolean()
  includeSubdomains?: boolean;

  @ApiPropertyOptional({ description: 'Whether the policy is active' })
  @IsOptionalNotNull()
  @IsBoolean()
  isActive?: boolean;

  @ApiPropertyOptional({
    description: 'Tags (trimmed, lowercased and de-duplicated)',
    type: [String],
    maxItems: 20,
    items: {
      type: 'string',
      maxLength: 50,
      pattern: '^[a-z0-9]+(?:-[a-z0-9]+)*$',
    },
    example: ['summer-sale'],
  })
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

  @ApiPropertyOptional({
    description: 'Reason for the policy',
    type: String,
    maxLength: 500,
    nullable: true,
  })
  @Transform(trim)
  @IsOptional()
  @IsString()
  @MaxLength(500)
  reason?: string | null;

  @ApiPropertyOptional({
    description: 'Policy priority',
    type: 'integer',
    minimum: 1,
    maximum: 1000,
  })
  @IsOptionalNotNull()
  @IsInt()
  @Min(1)
  @Max(1000)
  priority?: number;

  @ApiPropertyOptional({
    description: 'Expiry as an ISO 8601 date or date-time',
    type: String,
    nullable: true,
    example: '2027-12-31T23:59:59Z',
  })
  @IsOptional()
  @IsDateString({ strict: true })
  expiresAt?: string | null;

  @ApiPropertyOptional({
    description: 'Group ID',
    type: String,
    format: 'uuid',
    nullable: true,
  })
  @IsOptional()
  @IsUUID()
  groupId?: string | null;
}
