import {
  Body,
  Controller,
  Get,
  Header,
  HttpCode,
  HttpStatus,
  Param,
  Post,
  Redirect,
  UseGuards,
} from '@nestjs/common';
import { ShortenerService } from './shortener.service.js';
import { CreateUrlDto } from './dtos/create-url.dto.js';
import { VerifyUrlCodeDto } from './dtos/verify-url-code.dto.js';
import { ThrottlerGuard } from '@nestjs/throttler';
import { ApiParam } from '@nestjs/swagger';
import {
  ResponseMessage,
  SkipResponseWrap,
} from '../common/decorators/http-response.decorators.js';

@Controller()
export class ShortenerController {
  constructor(private readonly shortenerService: ShortenerService) {}

  @Get(':code')
  @SkipResponseWrap()
  @Redirect('', HttpStatus.FOUND)
  @Header('Cache-Control', 'no-store')
  @ApiParam({
    name: 'code',
    description: 'The 7-character short URL code',
    example: 'aB12xYz',
  })
  async redirect(@Param() { code }: VerifyUrlCodeDto) {
    const url = await this.shortenerService.resolve(code);
    return { url };
  }

  @Post('create')
  @UseGuards(ThrottlerGuard)
  @HttpCode(HttpStatus.CREATED)
  @ResponseMessage('Short-Url created.')
  createShortUrl(@Body() body: CreateUrlDto) {
    return this.shortenerService.create(body.url);
  }

  @Post('verify')
  @HttpCode(HttpStatus.OK)
  @UseGuards(ThrottlerGuard)
  verifyUrlCode(@Body() { code }: VerifyUrlCodeDto) {
    return this.shortenerService.verify(code);
  }
}
