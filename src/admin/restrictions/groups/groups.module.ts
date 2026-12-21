import { Module } from '@nestjs/common';
import { GroupsService } from './groups.service.js';
import { GroupsController } from './groups.controller.js';
import { UrlSafetyModule } from '../../../url-safety/url-safety.module.js';

@Module({
  imports: [UrlSafetyModule],
  controllers: [GroupsController],
  providers: [GroupsService],
})
export class GroupsModule {}
