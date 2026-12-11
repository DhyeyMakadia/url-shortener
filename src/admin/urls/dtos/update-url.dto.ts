import { ApiPropertyOptional } from '@nestjs/swagger';
import { Transform } from 'class-transformer';
import {
  IsBoolean,
  IsDateString,
  IsNotEmpty,
  IsString,
  IsUrl,
  MaxLength,
  ValidateIf,
} from 'class-validator';
import { trim } from '../../../common/functions.js';

export class UpdateUrlDto {
  @ApiPropertyOptional({
    example: 'https://example.com/updated-destination',
    maxLength: 2048,
  })
  @Transform(trim)
  @ValidateIf((_object, value) => value !== undefined)
  @IsString()
  @IsNotEmpty({ message: 'URL cannot be empty.' })
  @MaxLength(2048, { message: 'URL must not exceed 2048 characters.' })
  @IsUrl(
    {
      protocols: ['http', 'https'],
      require_protocol: true,
      require_valid_protocol: true,
      require_tld: false,
    },
    { message: 'Please provide a valid URL.' },
  )
  url?: string;

  @ApiPropertyOptional({
    example: false,
    description: 'Enable or disable the short URL.',
  })
  @ValidateIf((_object, value) => value !== undefined)
  @IsBoolean()
  isActive?: boolean;

  @ApiPropertyOptional({
    type: 'string',
    format: 'date-time',
    example: '2027-01-15T18:30:00.000Z',
    nullable: true,
    description: 'New expiry date in ISO 8601 format. Use null for no expiry.',
  })
  @ValidateIf((_object, value) => value !== undefined && value !== null)
  @IsDateString(
    { strict: true },
    { message: 'Expiry date must be a valid ISO 8601 date.' },
  )
  expiresAt?: string | null;
}
