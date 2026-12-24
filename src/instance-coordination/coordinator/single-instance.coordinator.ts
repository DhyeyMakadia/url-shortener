import { Logger, OnModuleInit } from '@nestjs/common';
import { InstanceCoordinator } from './instance.coordinator.js';

export class SingleInstanceCoordinator
  extends InstanceCoordinator
  implements OnModuleInit
{
  private readonly logger = new Logger('Coordinator');
  private readonly running = new Set<string>();

  onModuleInit(): void {
    this.logger.warn(
      'No connection provided. Running in single-instance mode. Do not scale horizontally without Redis',
    );
  }

  async runExclusive(
    key: string,
    _ttlMs: number,
    task: (signal: AbortSignal) => Promise<void>,
  ): Promise<boolean> {
    if (this.running.has(key)) return false;

    this.running.add(key);
    try {
      await task(new AbortController().signal);
      return true;
    } finally {
      this.running.delete(key);
    }
  }

  publish(): Promise<void> {
    // No other instances, so there is nothing to publish.
    return Promise.resolve();
  }

  subscribe(): void {
    // No other instances, so there is nothing to listen for.
  }
}
