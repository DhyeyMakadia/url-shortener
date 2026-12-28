import { SharedLock } from './shared.lock.js';

export class SingleInstanceLock extends SharedLock {
  private readonly running = new Set<string>();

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
}
