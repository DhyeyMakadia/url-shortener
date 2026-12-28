import { Logger } from '@nestjs/common';
import { RedisConnection } from '../redis.connection.js';
import { SharedThrottler, type ThrottlerRecord } from './shared.throttler.js';
import { SingleInstanceThrottler } from './single-instance.throttler.js';

const INCREMENT_SCRIPT = `
  local hits = redis.call('INCR', KEYS[1])
  if hits == 1 then
    redis.call('PEXPIRE', KEYS[1], ARGV[1])
  elseif hits == tonumber(ARGV[2]) + 1 then
    redis.call('PEXPIRE', KEYS[1], ARGV[3])
  end
  return { hits, redis.call('PTTL', KEYS[1]) }
`;

export class MultiInstanceThrottler extends SharedThrottler {
  private readonly logger = new Logger('Throttler');
  private readonly fallback = new SingleInstanceThrottler();

  constructor(private readonly redis: RedisConnection) {
    super();
  }

  async increment(
    key: string,
    ttl: number,
    limit: number,
    blockDuration: number,
  ): Promise<ThrottlerRecord> {
    try {
      const [hits, remainingMs] = (await this.redis.client.eval(
        INCREMENT_SCRIPT,
        {
          keys: [`throttler:${key}`],
          arguments: [String(ttl), String(limit), String(blockDuration)],
        },
      )) as [number, number];
      return this.toRecord(hits, limit, remainingMs);
    } catch (error) {
      if (this.redis.client.isReady) {
        this.logger.warn(`Cannot count request: ${(error as Error).message}`);
      }
      return this.fallback.increment(key, ttl, limit, blockDuration);
    }
  }

  async isBlocked(key: string, limit: number): Promise<boolean> {
    try {
      const hits = await this.redis.client.get(`throttler:${key}`);
      return Number(hits) > limit;
    } catch {
      return this.fallback.isBlocked(key, limit);
    }
  }
}
