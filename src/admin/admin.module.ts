import { Module } from '@nestjs/common';
import { UrlsModule } from './urls/urls.module.js';
import { RestrictionsModule } from './restrictions/restrictions.module.js';

@Module({
  imports: [UrlsModule, RestrictionsModule],
})
export class AdminModule {}
