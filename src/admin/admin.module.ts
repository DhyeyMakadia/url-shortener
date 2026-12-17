import { Module } from '@nestjs/common';
import { AdminUrlsModule } from './urls/admin-urls.module.js';
import { RestrictionsModule } from './restrictions/restrictions.module.js';

@Module({
  imports: [AdminUrlsModule, RestrictionsModule],
})
export class AdminModule {}
