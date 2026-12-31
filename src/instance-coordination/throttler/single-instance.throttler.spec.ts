import {
  afterEach,
  beforeEach,
  describe,
  expect,
  it,
  jest,
} from '@jest/globals';
import { SingleInstanceThrottler } from './single-instance.throttler.js';

type Internals = {
  counters: Map<string, unknown>;
  toRecord: (hits: number, limit: number, ttlMs: number) => unknown;
};

const TTL = 1000;
const LIMIT = 2;
const BLOCK = 5000;

describe('SingleInstanceThrottler', () => {
  let throttler: SingleInstanceThrottler;
  let internals: Internals;

  const hit = (key = 'key') => throttler.increment(key, TTL, LIMIT, BLOCK);

  const hitTimes = async (times: number) => {
    for (let i = 0; i < times; i++) await hit();
  };

  beforeEach(() => {
    jest.useFakeTimers();
    throttler = new SingleInstanceThrottler();
    internals = throttler as unknown as Internals;
  });

  afterEach(() => {
    jest.clearAllTimers();
    jest.useRealTimers();
    jest.restoreAllMocks();
  });

  describe('increment', () => {
    it('should count hits within the window', async () => {
      const toRecord = jest.spyOn(internals, 'toRecord');

      await hit();
      jest.advanceTimersByTime(400);
      await hit();

      expect(toRecord).toHaveBeenNthCalledWith(1, 1, LIMIT, TTL);
      expect(toRecord).toHaveBeenNthCalledWith(2, 2, LIMIT, TTL - 400);
    });

    it('should reset the count after the window expires', async () => {
      const toRecord = jest.spyOn(internals, 'toRecord');

      await hit();
      jest.advanceTimersByTime(TTL);
      await hit();

      expect(toRecord).toHaveBeenLastCalledWith(1, LIMIT, TTL);
    });

    it('should apply the block duration once the limit is exceeded', async () => {
      const toRecord = jest.spyOn(internals, 'toRecord');

      await hitTimes(LIMIT + 1);
      expect(toRecord).toHaveBeenLastCalledWith(LIMIT + 1, LIMIT, BLOCK);

      jest.advanceTimersByTime(1000);
      await hit();
      expect(toRecord).toHaveBeenLastCalledWith(LIMIT + 2, LIMIT, BLOCK - 1000);
    });
  });

  describe('isBlocked', () => {
    it('should be false for an unknown key', async () => {
      await expect(throttler.isBlocked('missing', LIMIT)).resolves.toBe(false);
    });

    it('should be false up to the limit', async () => {
      await hitTimes(LIMIT);

      await expect(throttler.isBlocked('key', LIMIT)).resolves.toBe(false);
    });

    it('should be true until the block expires', async () => {
      await hitTimes(LIMIT + 1);

      jest.advanceTimersByTime(BLOCK - 1);
      await expect(throttler.isBlocked('key', LIMIT)).resolves.toBe(true);

      jest.advanceTimersByTime(1);
      await expect(throttler.isBlocked('key', LIMIT)).resolves.toBe(false);
    });
  });

  describe('cleanup', () => {
    it('should remove only expired counters', async () => {
      await hit('old');
      await throttler.increment('active', 120_000, LIMIT, BLOCK);

      jest.advanceTimersByTime(60_000);

      expect([...internals.counters.keys()]).toEqual(['active']);
    });
  });
});
