import { Module } from '@nestjs/common';
import { AdminUrlsController } from './admin-urls.controller.js';
import { AdminUrlsService } from './admin-urls.service.js';
import { UrlsModule } from '../../urls/urls.module.js';

@Module({
  imports: [UrlsModule],
  controllers: [AdminUrlsController],
  providers: [AdminUrlsService],
})
export class AdminUrlsModule {}
