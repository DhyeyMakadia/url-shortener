import { Module } from '@nestjs/common';
import { UrlSafetyService } from './url-safety.service.js';
import { UrlSafetyController } from './url-safety.controller.js';
import { UrlSafetyPolicyRepository } from './url-safety-policy.repository.js';
import { UrlSafetyGroupRepository } from './url-safety-group.repository.js';

@Module({
  controllers: [UrlSafetyController],
  providers: [
    UrlSafetyService,
    UrlSafetyPolicyRepository,
    UrlSafetyGroupRepository,
  ],
  exports: [
    UrlSafetyService,
    UrlSafetyPolicyRepository,
    UrlSafetyGroupRepository,
  ],
})
export class UrlSafetyModule {}
