import { Global, Logger, Module } from '@nestjs/common';
import type { Abstract, Provider } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { RedisConnection } from './redis.connection.js';
import { MultiInstanceCache } from './cache/multi-instance.cache.js';
import { SharedCache } from './cache/shared.cache.js';
import { SingleInstanceCache } from './cache/single-instance.cache.js';
import { SharedLock } from './lock/shared.lock.js';
import { SingleInstanceLock } from './lock/single-instance.lock.js';
import { MultiInstanceLock } from './lock/multi-instance.lock.js';
import { SharedPubSub } from './pub-sub/shared.pub-sub.js';
import { SingleInstancePubSub } from './pub-sub/single-instance.pub-sub.js';
import { MultiInstancePubSub } from './pub-sub/multi-instance.pub-sub.js';
import { MultiInstanceThrottler } from './throttler/multi-instance.throttler.js';
import { SharedThrottler } from './throttler/shared.throttler.js';
import { SingleInstanceThrottler } from './throttler/single-instance.throttler.js';

const redisConnectionProvider: Provider = {
  provide: RedisConnection,
  inject: [ConfigService],
  useFactory: (config: ConfigService) => {
    const url = config.get<string>('REDIS_URL');
    if (url) return new RedisConnection(url);

    new Logger('Coordinator').warn(
      'No connection provided. Running in single-instance mode. Do not scale horizontally without Redis',
    );
    return null;
  },
};

const byMode = <T>(
  contract: Abstract<T>,
  SingleInstance: new () => T,
  MultiInstance: new (redis: RedisConnection) => T,
): Provider => ({
  provide: contract,
  inject: [RedisConnection],
  useFactory: (redis: RedisConnection | null) =>
    redis ? new MultiInstance(redis) : new SingleInstance(),
});

@Global()
@Module({
  providers: [
    redisConnectionProvider,
    byMode(SharedLock, SingleInstanceLock, MultiInstanceLock),
    byMode(SharedPubSub, SingleInstancePubSub, MultiInstancePubSub),
    byMode(SharedCache, SingleInstanceCache, MultiInstanceCache),
    byMode(SharedThrottler, SingleInstanceThrottler, MultiInstanceThrottler),
  ],
  exports: [SharedLock, SharedPubSub, SharedCache, SharedThrottler],
})
export class InstanceCoordinationModule {}
