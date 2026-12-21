import { Module } from '@nestjs/common';
import { UrlSafetyService } from './url-safety.service.js';
import { UrlSafetyController } from './url-safety.controller.js';
import { PolicyRepository } from './policy.repository.js';
import { GroupRepository } from './group.repository.js';

@Module({
  controllers: [UrlSafetyController],
  providers: [UrlSafetyService, PolicyRepository, GroupRepository],
  exports: [UrlSafetyService, PolicyRepository, GroupRepository],
})
export class UrlSafetyModule {}
