import { RedisConnection } from '../redis.connection.js';
import { SharedCache } from './shared.cache.js';

export class MultiInstanceCache extends SharedCache {
  constructor(private readonly redis: RedisConnection) {
    super();
  }

  get(key: string): Promise<string | null> {
    return this.redis.client.get(key);
  }

  async set(key: string, value: string, ttlMs: number): Promise<void> {
    await this.redis.client.set(key, value, { PX: ttlMs });
  }

  async delete(key: string): Promise<void> {
    await this.redis.client.del(key);
  }
}
