import { IsNotEmpty, IsString, Length, Matches } from 'class-validator';
import { SHORT_CODE_REGEX } from '../../common/constants.js';
import { ApiProperty } from '@nestjs/swagger';

export class VerifyUrlCodeDto {
  @ApiProperty({
    description: 'Short URL code',
    example: 'aB12xYz',
    minLength: 7,
    maxLength: 7,
    pattern: SHORT_CODE_REGEX.source,
  })
  @IsString()
  @IsNotEmpty()
  @Length(7, 7, { message: 'Please enter a valid code' })
  @Matches(SHORT_CODE_REGEX, { message: 'Please provide a valid short code.' })
  code!: string;
}
