import {
  Controller,
  HttpCode,
  HttpStatus,
  Post,
  UseGuards,
} from '@nestjs/common';
import { UrlSafetyService } from './url-safety.service.js';
import { ThrottlerGuard } from '@nestjs/throttler';

@Controller('url-safety')
export class UrlSafetyController {
  constructor(private readonly urlSafetyService: UrlSafetyService) {}

  // TODO: TEMP
  @Post('invalidate')
  @HttpCode(HttpStatus.OK)
  @UseGuards(ThrottlerGuard)
  invalidate() {
    return this.urlSafetyService.invalidate();
  }
}
