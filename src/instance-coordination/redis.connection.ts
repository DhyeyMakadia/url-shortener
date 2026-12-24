import { Logger, OnModuleDestroy, OnModuleInit } from '@nestjs/common';
import type { EventEmitter } from 'node:events';
import { createClient } from 'redis';
import { setTimeout as delay } from 'node:timers/promises';

const CONNECT_TIMEOUT_MS = 5_000;

type RedisClient = ReturnType<typeof createClient>;

export class RedisConnection implements OnModuleInit, OnModuleDestroy {
  private readonly logger = new Logger('Redis');

  readonly client: RedisClient;
  readonly subscriber: RedisClient;

  constructor(url: string) {
    this.client = createClient({
      url,
      disableOfflineQueue: true,
      socket: {
        reconnectStrategy: (retries) => Math.min(retries * 500, 30_000),
      },
    });
    this.subscriber = this.client.duplicate();

    this.watch(this.client, 'client');
    this.watch(this.subscriber, 'subscriber');
  }

  async onModuleInit(): Promise<void> {
    const connecting = Promise.all([
      this.client.connect(),
      this.subscriber.connect(),
    ]).catch(() => undefined);

    await Promise.race([
      connecting,
      delay(CONNECT_TIMEOUT_MS, undefined, { ref: false }),
    ]);

    if (!this.client.isReady || !this.subscriber.isReady) {
      this.logger.warn(
        `Not connected after ${CONNECT_TIMEOUT_MS}ms. Starting anyway; retrying in the background.`,
      );
    }
  }

  async onModuleDestroy(): Promise<void> {
    await Promise.all([this.close(this.client), this.close(this.subscriber)]);
  }

  private watch(client: EventEmitter, name: string): void {
    let down = false;

    client.on('error', (error: Error) => {
      if (down) return;
      down = true;
      this.logger.error(
        `${name} unavailable (${error.message}); retrying in the background.`,
      );
    });

    client.on('ready', () => {
      this.logger.log(`${name} ${down ? 'reconnected' : 'connected'}.`);
      down = false;
    });
  }

  private async close(client: RedisClient): Promise<void> {
    if (!client.isOpen) return;
    try {
      if (client.isReady) await client.quit();
      else client.destroy();
    } catch (error) {
      this.logger.warn(`Error closing Redis: ${(error as Error).message}`);
    }
  }
}
