import type { ThrottlerStorage } from '@nestjs/throttler';

export type ThrottlerRecord = Awaited<
  ReturnType<ThrottlerStorage['increment']>
>;

export abstract class SharedThrottler implements ThrottlerStorage {
  // Counts one request. ttl and blockDuration are in milliseconds.
  abstract increment(
    key: string,
    ttl: number,
    limit: number,
    blockDuration: number,
    throttlerName: string,
  ): Promise<ThrottlerRecord>;

  protected toRecord(
    hits: number,
    limit: number,
    remainingMs: number,
  ): ThrottlerRecord {
    const seconds = Math.ceil(remainingMs / 1000);
    const isBlocked = hits > limit;
    return {
      totalHits: hits,
      timeToExpire: seconds,
      isBlocked,
      timeToBlockExpire: isBlocked ? seconds : 0,
    };
  }

  abstract isBlocked(key: string, limit: number): Promise<boolean>;
}
