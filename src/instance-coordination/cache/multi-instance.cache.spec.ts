import { beforeEach, describe, expect, it, jest } from '@jest/globals';
import { MultiInstanceCache } from './multi-instance.cache.js';

const mockFn = () => jest.fn<(...args: any[]) => any>();

describe('MultiInstanceCache', () => {
  const client = { get: mockFn(), set: mockFn(), del: mockFn() };
  let cache: MultiInstanceCache;

  beforeEach(() => {
    jest.resetAllMocks();
    cache = new MultiInstanceCache({ client } as never);
  });

  describe('get', () => {
    it.each(['value', null])('should return %p', async (value) => {
      client.get.mockResolvedValue(value);

      await expect(cache.get('key')).resolves.toBe(value);
      expect(client.get).toHaveBeenCalledWith('key');
    });

    it('should propagate Redis errors', async () => {
      client.get.mockRejectedValue(new Error('down'));

      await expect(cache.get('key')).rejects.toThrow('down');
    });
  });

  describe('set', () => {
    it('should store the value with a TTL', async () => {
      client.set.mockResolvedValue('OK');

      await expect(cache.set('key', 'value', 1000)).resolves.toBeUndefined();
      expect(client.set).toHaveBeenCalledWith('key', 'value', { PX: 1000 });
    });

    it('should propagate Redis errors', async () => {
      client.set.mockRejectedValue(new Error('down'));

      await expect(cache.set('key', 'value', 1000)).rejects.toThrow('down');
    });
  });

  describe('delete', () => {
    it('should delete the key', async () => {
      client.del.mockResolvedValue(1);

      await expect(cache.delete('key')).resolves.toBeUndefined();
      expect(client.del).toHaveBeenCalledWith('key');
    });

    it('should propagate Redis errors', async () => {
      client.del.mockRejectedValue(new Error('down'));

      await expect(cache.delete('key')).rejects.toThrow('down');
    });
  });
});
