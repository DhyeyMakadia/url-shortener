import { Module } from '@nestjs/common';
import { UrlsRepository } from './urls.repository.js';

@Module({
  providers: [UrlsRepository],
  exports: [UrlsRepository],
})
export class UrlsModule {}
