import { Logger } from '@nestjs/common';
import { randomUUID } from 'node:crypto';
import { RedisConnection } from '../redis.connection.js';
import { SharedPubSub } from './shared.pub-sub.js';

type Envelope = { sender: string; message: string };

export class MultiInstancePubSub extends SharedPubSub {
  private readonly logger = new Logger('PubSub');
  private readonly instanceId = randomUUID();
  private readonly listeners = new Map<string, (message: string) => void>();

  constructor(private readonly redis: RedisConnection) {
    super();
    this.redis.subscriber.on('ready', () => void this.subscribeAll());
  }

  async publish(channel: string, message: string): Promise<void> {
    const envelope: Envelope = { sender: this.instanceId, message };
    try {
      await this.redis.client.publish(channel, JSON.stringify(envelope));
    } catch (error) {
      this.logger.warn(
        `Cannot publish to ${channel}: ${(error as Error).message}`,
      );
    }
  }

  subscribe(channel: string, listener: (message: string) => void): void {
    if (this.listeners.has(channel)) {
      throw new Error(`Channel "${channel}" already has a listener.`);
    }
    this.listeners.set(channel, listener);
    void this.subscribeAll();
  }

  private async subscribeAll(): Promise<void> {
    if (!this.redis.subscriber.isReady) return;

    for (const channel of this.listeners.keys()) {
      try {
        await this.redis.subscriber.subscribe(channel, this.onMessage);
      } catch (error) {
        this.logger.warn(
          `Cannot subscribe to ${channel}: ${(error as Error).message}`,
        );
      }
    }
  }

  private readonly onMessage = (payload: string, channel: string): void => {
    try {
      const { sender, message } = JSON.parse(payload) as Envelope;
      if (sender === this.instanceId) return;
      this.listeners.get(channel)?.(message);
    } catch (error) {
      this.logger.warn(
        `Cannot handle message on ${channel}: ${(error as Error).message}`,
      );
    }
  };
}
