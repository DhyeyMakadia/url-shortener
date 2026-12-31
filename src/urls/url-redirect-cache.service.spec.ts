import {
  afterEach,
  beforeEach,
  describe,
  expect,
  it,
  jest,
} from '@jest/globals';
import { Logger } from '@nestjs/common';
import { UrlRedirectCacheService } from './url-redirect-cache.service.js';
import { URL_REDIRECT_CACHE } from '../common/constants.js';

const CODE = 'aB12xYz';
const KEY = `${URL_REDIRECT_CACHE.keyPrefix}${CODE}`;
const DATE = '2026-12-14T12:00:00.000Z';

const entry = {
  originalUrl: 'https://example.com/page',
  isActive: true,
  expiresAt: null as string | null,
  dateDeleted: null as string | null,
};

const mockFn = () => jest.fn<(...args: any[]) => Promise<any>>();

describe('UrlRedirectCacheService', () => {
  const cache = { get: mockFn(), set: mockFn(), delete: mockFn() };

  const createService = (ttl?: string) =>
    new UrlRedirectCacheService(cache, { get: () => ttl } as never);

  let service: UrlRedirectCacheService;

  beforeEach(() => {
    jest.resetAllMocks();
    jest.spyOn(Logger.prototype, 'log').mockImplementation(() => {});
    jest.spyOn(Logger.prototype, 'warn').mockImplementation(() => {});
    service = createService('60');
  });

  afterEach(() => {
    jest.restoreAllMocks();
  });

  describe('get', () => {
    it('should return a valid cached entry', async () => {
      const value = { ...entry, expiresAt: DATE, dateDeleted: DATE };
      cache.get.mockResolvedValue(JSON.stringify(value));

      await expect(service.get(CODE)).resolves.toEqual(value);
      expect(cache.get).toHaveBeenCalledWith(KEY);
    });

    it('should return null on a cache miss', async () => {
      cache.get.mockResolvedValue(null);

      await expect(service.get(CODE)).resolves.toBeNull();
      expect(cache.delete).not.toHaveBeenCalled();
    });

    it.each([
      ['malformed JSON', '{'],
      ['JSON null', 'null'],
      ['empty URL', JSON.stringify({ ...entry, originalUrl: '' })],
      ['non-boolean isActive', JSON.stringify({ ...entry, isActive: 'yes' })],
      ['invalid expiresAt', JSON.stringify({ ...entry, expiresAt: 'soon' })],
      ['invalid dateDeleted', JSON.stringify({ ...entry, dateDeleted: 1 })],
    ])('should discard %s', async (_case, value) => {
      cache.get.mockResolvedValue(value);

      await expect(service.get(CODE)).resolves.toBeNull();
      expect(cache.delete).toHaveBeenCalledWith(KEY);
    });
  });

  describe('set', () => {
    it('should store dates as ISO strings with the configured TTL', async () => {
      await service.set(CODE, {
        ...entry,
        expiresAt: new Date(DATE),
        dateDeleted: null,
      });

      expect(cache.set).toHaveBeenCalledWith(
        KEY,
        JSON.stringify({ ...entry, expiresAt: DATE }),
        60_000,
      );
    });

    it.each([undefined, '', '0', '-1', '1.5', 'abc'])(
      'should use the default TTL for %s',
      async (ttl) => {
        await createService(ttl).set(CODE, {
          ...entry,
          expiresAt: null,
          dateDeleted: null,
        });

        expect(cache.set).toHaveBeenCalledWith(
          KEY,
          expect.any(String),
          URL_REDIRECT_CACHE.ttlSec * 1000,
        );
      },
    );
  });

  describe('invalidation', () => {
    it('should delete one code', async () => {
      await service.invalidate(CODE);

      expect(cache.delete).toHaveBeenCalledWith(KEY);
    });

    it('should delete all codes', async () => {
      await service.invalidateAll(['a', 'b']);

      expect(cache.delete).toHaveBeenCalledTimes(2);
      expect(cache.delete).toHaveBeenCalledWith(
        `${URL_REDIRECT_CACHE.keyPrefix}b`,
      );
    });
  });

  describe('cache outage', () => {
    it('should not throw', async () => {
      cache.get.mockRejectedValue(new Error('down'));
      cache.delete.mockRejectedValue('down');

      await expect(service.get(CODE)).resolves.toBeNull();
      await expect(service.invalidate(CODE)).resolves.toBeUndefined();
    });

    it('should log once on failure and once on recovery', async () => {
      const warn = jest
        .spyOn(Logger.prototype, 'warn')
        .mockImplementation(() => {});
      const log = jest
        .spyOn(Logger.prototype, 'log')
        .mockImplementation(() => {});

      cache.get.mockRejectedValue(new Error('down'));
      await service.get(CODE);
      await service.get(CODE);

      cache.get.mockResolvedValue(null);
      await service.get(CODE);
      await service.get(CODE);

      expect(warn).toHaveBeenCalledTimes(1);
      expect(log).toHaveBeenCalledTimes(1);
    });
  });
});
