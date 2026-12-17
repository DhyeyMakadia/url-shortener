import { Module } from '@nestjs/common';
import { RestrictionsService } from './restrictions.service.js';
import { RestrictionsController } from './restrictions.controller.js';
import { UrlSafetyModule } from '../../url-safety/url-safety.module.js';

@Module({
  imports: [UrlSafetyModule],
  controllers: [RestrictionsController],
  providers: [RestrictionsService],
})
export class RestrictionsModule {}
