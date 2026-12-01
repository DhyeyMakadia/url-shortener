import { Module } from '@nestjs/common';
import { ShortenerService } from './shortener.service.js';
import { ShortenerController } from './shortener.controller.js';

@Module({
  controllers: [ShortenerController],
  providers: [ShortenerService],
})
export class ShortenerModule {}
