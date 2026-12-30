import {
  Body,
  Controller,
  Get,
  Header,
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
import {
  ResponseMessage,
  SkipResponseWrap,
} from '../common/decorators/http-response.decorators.js';
import { ClsService } from 'nestjs-cls';
import { RestrictionWarning } from '../url-safety/url-safety.types.js';
import { CLS_KEYS } from '../common/constants.js';
import type { Response } from 'express';
import { UnknownCodeInterceptor } from '../common/interceptors/unknown-code.interceptor.js';
import { ApiTags } from '@nestjs/swagger';
import { ApiDocs } from '../common/decorators/api-docs.decorator.js';

@Controller()
@ApiTags('Shortener')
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
  @ApiDocs({
    summary: 'Redirect to the original URL',
    status: HttpStatus.FOUND,
    ok: 'Redirects to the original URL.',
    badRequest: 'Invalid short code.',
    notFound: 'Short URL is unknown or unavailable.',
    gone: 'Link disabled by a restriction policy.',
    tooMany: 'Too many invalid requests.',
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
  @ResponseMessage('Short-Url created.')
  @ApiDocs({
    summary: 'Create a short URL',
    status: HttpStatus.CREATED,
    ok: 'Short URL created or existing one returned.',
    badRequest: 'Invalid URL.',
    forbidden: 'URL is blocked by a restriction policy.',
    conflict: 'URL exists but was removed or is inactive.',
    tooMany: 'Rate limit exceeded.',
  })
  createShortUrl(@Body() body: CreateUrlDto) {
    return this.shortenerService.create(body.url);
  }
}
