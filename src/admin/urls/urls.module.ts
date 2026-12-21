import { Module } from '@nestjs/common';
import { UrlsController } from './urls.controller.js';
import { UrlsService } from './urls.service.js';
import { UrlsModule as SharedUrlsModule } from '../../urls/urls.module.js';

@Module({
  imports: [SharedUrlsModule],
  controllers: [UrlsController],
  providers: [UrlsService],
})
export class UrlsModule {}
