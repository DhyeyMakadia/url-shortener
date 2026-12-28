export abstract class SharedLock {
  abstract runExclusive(
    key: string,
    ttlMs: number,
    task: (signal: AbortSignal) => Promise<void>,
  ): Promise<boolean>;
}
