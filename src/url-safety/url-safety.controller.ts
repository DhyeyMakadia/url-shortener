import { Controller, HttpCode, HttpStatus, Post } from '@nestjs/common';
import { UrlSafetyService } from './url-safety.service.js';

@Controller('url-safety')
export class UrlSafetyController {
  constructor(private readonly urlSafetyService: UrlSafetyService) {}

  // TODO: TEMP
  @Post('invalidate')
  @HttpCode(HttpStatus.OK)
  invalidate() {
    return this.urlSafetyService.invalidate();
  }
}
