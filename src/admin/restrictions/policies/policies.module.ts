import { Module } from '@nestjs/common';
import { PoliciesService } from './policies.service.js';
import { PoliciesController } from './policies.controller.js';
import { UrlSafetyModule } from '../../../url-safety/url-safety.module.js';

@Module({
  imports: [UrlSafetyModule],
  controllers: [PoliciesController],
  providers: [PoliciesService],
})
export class PoliciesModule {}
