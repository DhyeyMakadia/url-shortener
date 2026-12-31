import {
  afterEach,
  beforeEach,
  describe,
  expect,
  it,
  jest,
} from '@jest/globals';
import { SingleInstanceCache } from './single-instance.cache.js';

const MAX_ENTRIES = 10_000;
const MAX_TIMER_MS = 2_147_483_647;

describe('SingleInstanceCache', () => {
  let cache: SingleInstanceCache;

  const fill = async () => {
    for (let i = 0; i < MAX_ENTRIES; i++) {
      await cache.set(`key${i}`, `value${i}`, 60_000);
    }
  };

  beforeEach(() => {
    jest.useFakeTimers();
    cache = new SingleInstanceCache();
  });

  afterEach(() => {
    jest.clearAllTimers();
    jest.useRealTimers();
  });

  it('should return null for a missing key', async () => {
    await expect(cache.get('missing')).resolves.toBeNull();
  });

  it('should store and return a value', async () => {
    await cache.set('key', 'value', 1000);

    await expect(cache.get('key')).resolves.toBe('value');
  });

  it('should expire a value after its TTL', async () => {
    await cache.set('key', 'value', 1000);

    jest.advanceTimersByTime(999);
    await expect(cache.get('key')).resolves.toBe('value');

    jest.advanceTimersByTime(1);
    await expect(cache.get('key')).resolves.toBeNull();
  });

  it('should replace the value and TTL on overwrite', async () => {
    await cache.set('key', 'old', 1000);
    await cache.set('key', 'new', 5000);

    jest.advanceTimersByTime(1000);

    await expect(cache.get('key')).resolves.toBe('new');
    expect(jest.getTimerCount()).toBe(1);
  });

  it('should cap the TTL at the longest timer delay', async () => {
    await cache.set('key', 'value', MAX_TIMER_MS + 1000);

    jest.advanceTimersByTime(MAX_TIMER_MS - 1);
    await expect(cache.get('key')).resolves.toBe('value');

    jest.advanceTimersByTime(1);
    await expect(cache.get('key')).resolves.toBeNull();
  });

  it('should delete a value and clear its timer', async () => {
    await cache.set('key', 'value', 1000);
    await cache.delete('key');

    await expect(cache.get('key')).resolves.toBeNull();
    expect(jest.getTimerCount()).toBe(0);
  });

  it('should ignore deleting a missing key', async () => {
    await expect(cache.delete('missing')).resolves.toBeUndefined();
  });

  it('should evict the oldest entry when full', async () => {
    await fill();
    await cache.set('extra', 'value', 60_000);

    await expect(cache.get('key0')).resolves.toBeNull();
    await expect(cache.get('key1')).resolves.toBe('value1');
    await expect(cache.get('extra')).resolves.toBe('value');
    expect(jest.getTimerCount()).toBe(MAX_ENTRIES);
  });

  it('should keep a recently read entry when evicting', async () => {
    await fill();
    await cache.get('key0');
    await cache.set('extra', 'value', 60_000);

    await expect(cache.get('key0')).resolves.toBe('value0');
    await expect(cache.get('key1')).resolves.toBeNull();
  });

  it('should not evict when overwriting at capacity', async () => {
    await fill();
    await cache.set('key5', 'new', 60_000);

    await expect(cache.get('key0')).resolves.toBe('value0');
    await expect(cache.get('key5')).resolves.toBe('new');
  });
});
