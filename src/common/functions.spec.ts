import { describe, expect, it, jest } from '@jest/globals';
import {
  addDays,
  formatUrlResponse,
  serializeBigInt,
  sleep,
  trim,
} from './functions.js';

describe('addDays', () => {
  it.each([
    [1, '2026-01-02T00:00:00.000Z'],
    [0, '2026-01-01T00:00:00.000Z'],
    [-1, '2025-12-31T00:00:00.000Z'],
  ])('should add %i days', (days, expected) => {
    const date = new Date('2026-01-01T00:00:00.000Z');

    expect(addDays(date, days).toISOString()).toBe(expected);
    expect(date.toISOString()).toBe('2026-01-01T00:00:00.000Z');
  });
});

describe('trim', () => {
  it.each([
    ['  value  ', 'value'],
    [1, 1],
    [null, null],
    [undefined, undefined],
  ])('%p -> %p', (value, expected) => {
    expect(trim({ value })).toBe(expected);
  });
});

describe('formatUrlResponse', () => {
  it('should return the public fields with the short URL', () => {
    const data = {
      id: '1',
      code: 'abc',
      expiresAt: null,
      isActive: true,
      originalUrl: 'https://example.com',
    };

    expect(
      formatUrlResponse(
        { ...data, dateDeleted: null } as never,
        'https://sho.rt',
      ),
    ).toEqual({ ...data, shortUrl: 'https://sho.rt/abc' });
  });
});

describe('serializeBigInt', () => {
  it('should convert a bigint to a string', () => {
    expect(serializeBigInt('key', BigInt(10))).toBe('10');
  });

  it.each([1, 'value', null])('should keep %p', (value) => {
    expect(serializeBigInt('key', value)).toBe(value);
  });
});

describe('sleep', () => {
  it('should resolve after the delay', async () => {
    jest.useFakeTimers();
    const done = jest.fn();
    const result = sleep(1000).then(done);

    await jest.advanceTimersByTimeAsync(999);
    expect(done).not.toHaveBeenCalled();

    await jest.advanceTimersByTimeAsync(1);
    await result;
    expect(done).toHaveBeenCalled();

    jest.useRealTimers();
  });
});
