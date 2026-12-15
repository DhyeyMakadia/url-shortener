import { Module } from '@nestjs/common';
import { UrlSafetyService } from './url-safety.service.js';
import { UrlSafetyController } from './url-safety.controller.js';
import { UrlSafetyRepository } from './url-safety.repository.js';

@Module({
  controllers: [UrlSafetyController],
  providers: [UrlSafetyService, UrlSafetyRepository],
  exports: [UrlSafetyService, UrlSafetyRepository],
})
export class UrlSafetyModule {}
