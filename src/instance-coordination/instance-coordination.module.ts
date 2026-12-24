import { Global, Module } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { RedisConnection } from './redis.connection.js';
import { MultiInstanceCache } from './cache/multi-instance.cache.js';
import { SharedCache } from './cache/shared.cache.js';
import { SingleInstanceCache } from './cache/single-instance.cache.js';
import { InstanceCoordinator } from './coordinator/instance.coordinator.js';
import { MultiInstanceCoordinator } from './coordinator/multi-instance.coordinator.js';
import { SingleInstanceCoordinator } from './coordinator/single-instance.coordinator.js';

@Global()
@Module({
  providers: [
    {
      provide: RedisConnection,
      inject: [ConfigService],
      useFactory: (config: ConfigService) => {
        const url = config.get<string>('REDIS_URL');
        return url ? new RedisConnection(url) : null;
      },
    },
    {
      provide: InstanceCoordinator,
      inject: [RedisConnection],
      useFactory: (redis: RedisConnection | null) =>
        redis
          ? new MultiInstanceCoordinator(redis)
          : new SingleInstanceCoordinator(),
    },
    {
      provide: SharedCache,
      inject: [RedisConnection],
      useFactory: (redis: RedisConnection | null) =>
        redis ? new MultiInstanceCache(redis) : new SingleInstanceCache(),
    },
  ],
  exports: [InstanceCoordinator, SharedCache],
})
export class InstanceCoordinationModule {}
