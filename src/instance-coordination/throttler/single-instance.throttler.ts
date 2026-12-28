import { SharedThrottler, type ThrottlerRecord } from './shared.throttler.js';

const CLEANUP_INTERVAL_MS = 60_000;

type Counter = { hits: number; expiresAt: number };

export class SingleInstanceThrottler extends SharedThrottler {
  private readonly counters = new Map<string, Counter>();

  constructor() {
    super();
    setInterval(() => this.removeExpired(), CLEANUP_INTERVAL_MS).unref();
  }

  increment(
    key: string,
    ttl: number,
    limit: number,
    blockDuration: number,
  ): Promise<ThrottlerRecord> {
    const now = Date.now();
    let counter = this.counters.get(key);

    if (!counter || counter.expiresAt <= now) {
      counter = { hits: 0, expiresAt: now + ttl };
      this.counters.set(key, counter);
    }

    counter.hits++;
    if (counter.hits === limit + 1) counter.expiresAt = now + blockDuration;

    return Promise.resolve(
      this.toRecord(counter.hits, limit, counter.expiresAt - now),
    );
  }

  isBlocked(key: string, limit: number): Promise<boolean> {
    const counter = this.counters.get(key);
    return Promise.resolve(
      !!counter && counter.expiresAt > Date.now() && counter.hits > limit,
    );
  }

  private removeExpired(): void {
    const now = Date.now();
    for (const [key, { expiresAt }] of this.counters) {
      if (expiresAt <= now) this.counters.delete(key);
    }
  }
}
