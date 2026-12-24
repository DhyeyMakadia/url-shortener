import { SharedCache } from './shared.cache.js';

const MAX_ENTRIES = 10_000;
const MAX_TIMER_MS = 2_147_483_647; // Longest delay setTimeout supports (~24 days).

type Entry = { value: string; timer: NodeJS.Timeout };

export class SingleInstanceCache extends SharedCache {
  private readonly entries = new Map<string, Entry>();

  get(key: string): Promise<string | null> {
    return Promise.resolve(this.entries.get(key)?.value ?? null);
  }

  set(key: string, value: string, ttlMs: number): Promise<void> {
    this.remove(key);
    if (this.entries.size >= MAX_ENTRIES) this.removeOldest();

    const timer = setTimeout(
      () => this.entries.delete(key),
      Math.min(ttlMs, MAX_TIMER_MS),
    );
    timer.unref();
    this.entries.set(key, { value, timer });
    return Promise.resolve();
  }

  delete(key: string): Promise<void> {
    this.remove(key);
    return Promise.resolve();
  }

  private remove(key: string): void {
    clearTimeout(this.entries.get(key)?.timer);
    this.entries.delete(key);
  }

  private removeOldest(): void {
    const [oldest] = this.entries.keys();
    if (oldest !== undefined) this.remove(oldest);
  }
}
