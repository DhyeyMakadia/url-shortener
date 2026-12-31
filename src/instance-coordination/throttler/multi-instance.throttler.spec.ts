import {
  afterEach,
  beforeEach,
  describe,
  expect,
  it,
  jest,
} from '@jest/globals';
import { Logger } from '@nestjs/common';
import { MultiInstanceThrottler } from './multi-instance.throttler.js';
import type { SingleInstanceThrottler } from './single-instance.throttler.js';

const mockFn = () => jest.fn<(...args: any[]) => any>();

type Internals = {
  fallback: SingleInstanceThrottler;
  toRecord: (hits: number, limit: number, ttlMs: number) => unknown;
};

describe('MultiInstanceThrottler', () => {
  const client = { eval: mockFn(), get: mockFn(), isReady: true };
  let throttler: MultiInstanceThrottler;
  let internals: Internals;
  let warn: ReturnType<typeof spyWarn>;

  const spyWarn = () =>
    jest.spyOn(Logger.prototype, 'warn').mockImplementation(() => {});

  beforeEach(() => {
    jest.resetAllMocks();
    jest.useFakeTimers();
    client.isReady = true;
    warn = spyWarn();
    throttler = new MultiInstanceThrottler({ client } as never);
    internals = throttler as unknown as Internals;
  });

  afterEach(() => {
    jest.clearAllTimers();
    jest.useRealTimers();
    jest.restoreAllMocks();
  });

  describe('increment', () => {
    it('should count the request in Redis', async () => {
      client.eval.mockResolvedValue([2, 500]);
      const toRecord = jest.spyOn(internals, 'toRecord');

      await throttler.increment('key', 1000, 5, 2000);

      expect(client.eval).toHaveBeenCalledWith(expect.any(String), {
        keys: ['throttler:key'],
        arguments: ['1000', '5', '2000'],
      });
      expect(toRecord).toHaveBeenCalledWith(2, 5, 500);
    });

    it.each([
      [true, 1],
      [false, 0],
    ])(
      'should fall back when Redis fails (ready: %p)',
      async (isReady, warnings) => {
        client.isReady = isReady;
        client.eval.mockRejectedValue(new Error('down'));
        const fallback = jest.spyOn(internals.fallback, 'increment');

        await throttler.increment('key', 1000, 5, 2000);

        expect(fallback).toHaveBeenCalledWith('key', 1000, 5, 2000);
        expect(warn).toHaveBeenCalledTimes(warnings);
      },
    );
  });

  describe('isBlocked', () => {
    it.each([
      ['6', true],
      ['5', false],
      [null, false],
    ])('hits %p -> %p', async (hits, expected) => {
      client.get.mockResolvedValue(hits);

      await expect(throttler.isBlocked('key', 5)).resolves.toBe(expected);
      expect(client.get).toHaveBeenCalledWith('throttler:key');
    });

    it('should use the fallback when Redis fails', async () => {
      client.get.mockRejectedValue(new Error('down'));
      const fallback = jest
        .spyOn(internals.fallback, 'isBlocked')
        .mockResolvedValue(true);

      await expect(throttler.isBlocked('key', 5)).resolves.toBe(true);
      expect(fallback).toHaveBeenCalledWith('key', 5);
    });
  });
});
