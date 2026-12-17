import { Module } from '@nestjs/common';
import { ShortenerService } from './shortener.service.js';
import { ShortenerController } from './shortener.controller.js';
import { UrlsModule } from '../urls/urls.module.js';
import { UrlSafetyModule } from '../url-safety/url-safety.module.js';

@Module({
  imports: [UrlsModule, UrlSafetyModule],
  controllers: [ShortenerController],
  providers: [ShortenerService],
})
export class ShortenerModule {}
