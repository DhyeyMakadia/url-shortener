import { Module } from '@nestjs/common';
import { UrlsRepository } from './urls.repository.js';
import { UrlRedirectCacheService } from './url-redirect-cache.service.js';

@Module({
  providers: [UrlsRepository, UrlRedirectCacheService],
  exports: [UrlsRepository, UrlRedirectCacheService],
})
export class UrlsModule {}
