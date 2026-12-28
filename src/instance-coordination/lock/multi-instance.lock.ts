import { Logger } from '@nestjs/common';
import { randomUUID } from 'node:crypto';
import { RedisConnection } from '../redis.connection.js';
import { SharedLock } from './shared.lock.js';

const RENEW_LOCK_SCRIPT = `
  if redis.call('GET', KEYS[1]) == ARGV[1] then
    return redis.call('PEXPIRE', KEYS[1], ARGV[2])
  end
  return 0
`;

const RELEASE_LOCK_SCRIPT = `
  if redis.call('GET', KEYS[1]) == ARGV[1] then
    return redis.call('DEL', KEYS[1])
  end
  return 0
`;

export class MultiInstanceLock extends SharedLock {
  private readonly logger = new Logger('Lock');

  constructor(private readonly redis: RedisConnection) {
    super();
  }

  async runExclusive(
    key: string,
    ttlMs: number,
    task: (signal: AbortSignal) => Promise<void>,
  ): Promise<boolean> {
    const token = randomUUID();
    const acquired = await this.redis.client.set(key, token, {
      NX: true,
      PX: ttlMs,
    });
    if (acquired !== 'OK') return false;

    const lock = new AbortController();
    const loseLock = () => lock.abort(new Error(`Lost lock: ${key}`));

    const expiry = setTimeout(loseLock, ttlMs);
    const heartbeat = setInterval(
      () => {
        this.renewLock(key, token, ttlMs)
          .then((renewed) => {
            if (renewed) expiry.refresh();
            else loseLock();
          })
          .catch((error: Error) =>
            this.logger.warn(`Cannot renew lock ${key}: ${error.message}`),
          );
      },
      Math.floor(ttlMs / 3),
    );

    try {
      await task(lock.signal);
    } finally {
      clearInterval(heartbeat);
      clearTimeout(expiry);
      await this.releaseLock(key, token);
    }

    lock.signal.throwIfAborted();
    return true;
  }

  private async renewLock(
    key: string,
    token: string,
    ttlMs: number,
  ): Promise<boolean> {
    const result = await this.redis.client.eval(RENEW_LOCK_SCRIPT, {
      keys: [key],
      arguments: [token, String(ttlMs)],
    });
    return Number(result) === 1;
  }

  private async releaseLock(key: string, token: string): Promise<void> {
    try {
      await this.redis.client.eval(RELEASE_LOCK_SCRIPT, {
        keys: [key],
        arguments: [token],
      });
    } catch (error) {
      this.logger.warn(
        `Cannot release lock ${key}; it will expire: ${(error as Error).message}`,
      );
    }
  }
}
