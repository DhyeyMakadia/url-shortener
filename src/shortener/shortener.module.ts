import { Module } from '@nestjs/common';
import { ShortenerService } from './shortener.service.js';
import { ShortenerController } from './shortener.controller.js';
import { UrlsModule } from '../urls/urls.module.js';
import { UrlSafetyService } from './url-safety.service.js';

@Module({
  imports: [UrlsModule],
  controllers: [ShortenerController],
  providers: [ShortenerService, UrlSafetyService],
})
export class ShortenerModule {}
