import { Global, Module } from '@nestjs/common';
import { RedisService } from './redis.service.js';
import { RedisController } from './redis.controller.js';
import { RedisLockService } from './redis-lock.service.js';

@Global()
@Module({
  controllers: [RedisController],
  providers: [RedisService, RedisLockService],
  exports: [RedisService, RedisLockService],
})
export class RedisModule {}
