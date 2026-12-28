import {
  Body,
  Controller,
  Get,
  Header,
  HttpCode,
  HttpStatus,
  Param,
  Post,
  Res,
  UseInterceptors,
} from '@nestjs/common';
import { ShortenerService } from './shortener.service.js';
import { CreateUrlDto } from './dtos/create-url.dto.js';
import { VerifyUrlCodeDto } from './dtos/verify-url-code.dto.js';
import { SkipThrottle } from '@nestjs/throttler';
import { ApiParam } from '@nestjs/swagger';
import {
  ResponseMessage,
  SkipResponseWrap,
} from '../common/decorators/http-response.decorators.js';
import { ClsService } from 'nestjs-cls';
import { RestrictionWarning } from '../url-safety/url-safety.types.js';
import { CLS_KEYS } from '../common/constants.js';
import type { Response } from 'express';
import { UnknownCodeInterceptor } from '../common/interceptors/unknown-code.interceptor.js';

@Controller()
export class ShortenerController {
  constructor(
    private readonly shortenerService: ShortenerService,
    private readonly cls: ClsService,
  ) {}

  @Get(':code')
  @UseInterceptors(UnknownCodeInterceptor)
  @SkipThrottle()
  @SkipResponseWrap()
  @Header('Cache-Control', 'no-store')
  @ApiParam({
    name: 'code',
    description: 'The 7-character short URL code',
    example: 'aB12xYz',
  })
  async redirect(
    @Param() { code }: VerifyUrlCodeDto,
    @Res() response: Response,
  ) {
    const url = await this.shortenerService.resolve(code);
    const warnings = this.cls.get<RestrictionWarning[] | null>(
      CLS_KEYS.WARNINGS,
    );
    if (warnings?.length) {
      response.setHeader('X-URL-Safety-Warnings', JSON.stringify(warnings));
    }
    return response.redirect(HttpStatus.FOUND, url);
  }

  @Post('create')
  @HttpCode(HttpStatus.CREATED)
  @ResponseMessage('Short-Url created.')
  createShortUrl(@Body() body: CreateUrlDto) {
    return this.shortenerService.create(body.url);
  }

  @Post('verify')
  @HttpCode(HttpStatus.OK)
  verifyUrlCode(@Body() { code }: VerifyUrlCodeDto) {
    return this.shortenerService.verify(code);
  }
}
