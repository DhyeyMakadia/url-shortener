import { Module } from '@nestjs/common';
import { AdminUrlsModule } from './urls/admin-urls.module.js';

@Module({
  imports: [AdminUrlsModule],
})
export class AdminModule {}
