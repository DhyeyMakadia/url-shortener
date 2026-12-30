import { ApiProperty } from '@nestjs/swagger';
import { Transform } from 'class-transformer';
import { IsNotEmpty, IsString, IsUrl, MaxLength } from 'class-validator';
import { trim } from '../../common/functions.js';

export class CreateUrlDto {
  @ApiProperty({
    description: 'Destination URL to shorten (http or https)',
    example: 'https://example.com/some-long-url',
    maxLength: 2048,
  })
  @Transform(trim)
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
  url!: string;
}
