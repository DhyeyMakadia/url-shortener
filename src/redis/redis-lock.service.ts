import { Injectable, Logger } from '@nestjs/common';
import { RedisService } from './redis.service.js';
import { randomUUID } from 'crypto';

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

@Injectable()
export class RedisLockService {
  private readonly logger = new Logger(RedisLockService.name);

  constructor(private readonly redis: RedisService) {}

  async executeWithLock(
    key: string,
    ttlMs: number,
    task: () => Promise<void>,
  ): Promise<boolean> {
    const token = randomUUID();

    const acquired: string | null = await this.redis.client.sendCommand([
      'SET',
      key,
      token,
      'NX',
      'PX',
      String(ttlMs),
    ]);

    if (acquired !== 'OK') {
      return false;
    }

    let lockLost = false;
    let renewalInProgress = false;
    let renewalPromise: Promise<void> = Promise.resolve();

    const heartbeat = setInterval(
      () => {
        if (renewalInProgress || lockLost) {
          return;
        }
        renewalInProgress = true;
        renewalPromise = this.renewLock(key, token, ttlMs)
          .then((renewed) => {
            if (!renewed) {
              lockLost = true;
              this.logger.error(`Lost distributed lock: ${key}`);
            }
          })
          .catch((error: unknown) => {
            lockLost = true;

            this.logger.error(
              `Failed to renew distributed lock: ${key}`,
              error instanceof Error ? error.stack : String(error),
            );
          })
          .finally(() => {
            renewalInProgress = false;
          });
      },
      Math.floor(ttlMs / 3),
    );

    heartbeat.unref();

    try {
      await task();
    } finally {
      clearInterval(heartbeat);
      await renewalPromise;
      await this.releaseLock(key, token);
    }

    if (lockLost) {
      throw new Error(`Distributed lock was lost during execution: ${key}`);
    }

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
      this.logger.error(
        `Failed to release distributed lock: ${key}. It will expire automatically.`,
        error instanceof Error ? error.stack : String(error),
      );
    }
  }
}
