import {
  Body,
  Controller,
  Delete,
  Get,
  HttpCode,
  HttpStatus,
  Param,
  Post,
  Res,
  UseGuards,
} from '@nestjs/common';
import { ShortenerService } from './shortener.service.js';
import type { Response } from 'express';
import { CreateUrlDto } from './dtos/create-url.dto.js';
import { VerifyUrlCodeDto } from './dtos/verify-url-code.dto.js';
import { ThrottlerGuard } from '@nestjs/throttler';
import { ApiParam, ApiSecurity } from '@nestjs/swagger';
import { AdminApiKeyGuard } from '../common/guards/admin-api-key.guard.js';

@Controller()
export class ShortenerController {
  constructor(private readonly shortenerService: ShortenerService) {}

  @Get(':code')
  @ApiParam({
    name: 'code',
    description: 'The 7-character short URL code',
    example: 'aB12xYz',
  })
  async redirectToOriginalUrl(
    @Param() { code }: VerifyUrlCodeDto,
    @Res() res: Response,
  ) {
    const originalUrl = await this.shortenerService.redirectToOriginalUrl(code);
    res.setHeader('Cache-Control', 'no-store');
    return res.redirect(HttpStatus.FOUND, originalUrl);
  }

  @Post()
  @HttpCode(HttpStatus.CREATED)
  @UseGuards(ThrottlerGuard)
  createShortUrl(@Body() body: CreateUrlDto) {
    return this.shortenerService.createShortUrl(body.url);
  }

  @Post('verify')
  @HttpCode(HttpStatus.OK)
  @UseGuards(ThrottlerGuard)
  verifyUrlCode(@Body() { code }: VerifyUrlCodeDto) {
    return this.shortenerService.verifyStoredCode(code);
  }

  @Delete('delete')
  @ApiSecurity('admin-api-key')
  @HttpCode(HttpStatus.OK)
  @UseGuards(AdminApiKeyGuard)
  cleanDeletedUrls() {
    return this.shortenerService.cleanDeletedUrls();
  }
}
