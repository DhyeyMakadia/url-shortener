import {
  afterEach,
  beforeEach,
  describe,
  expect,
  it,
  jest,
} from '@jest/globals';
import {
  ConflictException,
  ForbiddenException,
  GoneException,
  InternalServerErrorException,
  Logger,
  NotFoundException,
} from '@nestjs/common';
import { ShortenerService } from './shortener.service.js';
import { UnknownCodeException } from './unknown-code.exception.js';
import { encryptCounter } from '../common/utils/secret-code.util.js';
import { addDays, formatUrlResponse } from '../common/functions.js';
import {
  DEFAULT_URL_EXPIRY,
  MAX_CODE_GENERATION_ATTEMPTS,
  SECRET_KEY_HEX_LENGTH,
  URL_EXPIRY_CLEANUP_BATCH_SIZE,
  URL_EXPIRY_GRACE_PERIOD_DAYS,
} from '../common/constants.js';

const NOW = new Date('2026-12-14T12:00:00.000Z');
const PAST = new Date('2026-12-01T00:00:00.000Z');
const BASE_URL = 'https://sho.rt';
const SECRET = 'a'.repeat(SECRET_KEY_HEX_LENGTH);
const URL = 'https://example.com/page';

const mockFn = () => jest.fn<(...args: any[]) => any>();

const record = (overrides = {}) => ({
  id: 'id-1',
  code: 'aB12xYz',
  originalUrl: URL,
  counter: 5n,
  keyVersion: 1,
  isActive: true,
  expiresAt: null as Date | null,
  dateDeleted: null as Date | null,
  createdAt: NOW,
  updatedAt: NOW,
  ...overrides,
});

const violation = (constraint: string) => ({ sqlState: '23505', constraint });

describe('ShortenerService', () => {
  const build = mockFn();
  const prisma = {
    db: {
      raw: { sql: () => ({ returnsRow: () => ({ build }) }) },
      query: mockFn(),
    },
  };
  const lock = { runExclusive: mockFn() };
  const repository = {
    findByCode: mockFn(),
    findByOriginalUrl: mockFn(),
    create: mockFn(),
    updateExpiry: mockFn(),
    findExpiredIds: mockFn(),
    findCodesByIds: mockFn(),
    softDeleteExpired: mockFn(),
  };
  const safety = { enforceUrlSafety: mockFn() };
  const cache = {
    get: mockFn(),
    set: mockFn(),
    invalidate: mockFn(),
    invalidateAll: mockFn(),
  };

  const createService = (env: Record<string, string> = {}) => {
    const values: Record<string, string> = {
      BASE_URL,
      CURRENT_KEY_VERSION: '1',
      URL_EXPIRY_DAYS: '10',
      SECRET_KEY_V1: SECRET,
      ...env,
    };
    const config = {
      get: (key: string) => values[key],
      getOrThrow: (key: string) => values[key],
    };

    return new ShortenerService(
      prisma as never,
      config as never,
      lock,
      repository as never,
      safety as never,
      cache as never,
    );
  };

  let service: ShortenerService;

  beforeEach(() => {
    jest.resetAllMocks();
    jest.useFakeTimers({ now: NOW });
    prisma.db.query.mockResolvedValue([{ counter: 5n }]);
    service = createService();
  });

  afterEach(() => {
    jest.useRealTimers();
    jest.restoreAllMocks();
  });

  describe('resolve', () => {
    const cached = {
      originalUrl: URL,
      isActive: true,
      expiresAt: null,
      dateDeleted: null,
    };

    it('should return a cached URL without querying the database', async () => {
      cache.get.mockResolvedValue(cached);

      await expect(service.resolve('aB12xYz')).resolves.toBe(URL);
      expect(repository.findByCode).not.toHaveBeenCalled();
      expect(safety.enforceUrlSafety).toHaveBeenCalledWith(URL, 'REDIRECT');
    });

    it('should load from the database and cache it', async () => {
      const stored = record();
      repository.findByCode.mockResolvedValue(stored);

      await expect(service.resolve(stored.code)).resolves.toBe(URL);
      expect(cache.set).toHaveBeenCalledWith(stored.code, stored);
    });

    it('should throw UnknownCodeException for an unknown code', async () => {
      await expect(service.resolve('unknown')).rejects.toThrow(
        UnknownCodeException,
      );
    });

    it.each([
      ['inactive', { isActive: false }],
      ['deleted', { dateDeleted: PAST.toISOString() }],
      ['expired', { expiresAt: PAST.toISOString() }],
      ['expiring now', { expiresAt: NOW.toISOString() }],
    ])('should reject an %s URL', async (_case, overrides) => {
      cache.get.mockResolvedValue({ ...cached, ...overrides });

      await expect(service.resolve('aB12xYz')).rejects.toThrow(
        NotFoundException,
      );
      expect(safety.enforceUrlSafety).not.toHaveBeenCalled();
    });

    it('should propagate a safety block', async () => {
      cache.get.mockResolvedValue(cached);
      safety.enforceUrlSafety.mockImplementation(() => {
        throw new GoneException();
      });

      await expect(service.resolve('aB12xYz')).rejects.toThrow(GoneException);
    });
  });

  describe('create', () => {
    it('should insert a new URL', async () => {
      const stored = record();
      repository.create.mockResolvedValue(stored);

      await expect(service.create(URL)).resolves.toEqual(
        formatUrlResponse(stored as never, BASE_URL),
      );
      expect(safety.enforceUrlSafety).toHaveBeenCalledWith(URL, 'SAVE');
      expect(repository.create).toHaveBeenCalledWith({
        code: encryptCounter(5n, SECRET),
        originalUrl: URL,
        expiresAt: addDays(NOW, 10),
        counter: 5n,
        keyVersion: 1,
      });
    });

    it('should use the default expiry when not configured', async () => {
      repository.create.mockResolvedValue(record());

      await createService({ URL_EXPIRY_DAYS: '' }).create(URL);

      expect(repository.create).toHaveBeenCalledWith(
        expect.objectContaining({
          expiresAt: addDays(NOW, DEFAULT_URL_EXPIRY),
        }),
      );
    });

    it('should not touch the database when the URL is blocked', async () => {
      safety.enforceUrlSafety.mockImplementation(() => {
        throw new ForbiddenException();
      });

      await expect(service.create(URL)).rejects.toThrow(ForbiddenException);
      expect(repository.findByOriginalUrl).not.toHaveBeenCalled();
    });

    it('should reuse an existing URL', async () => {
      repository.findByOriginalUrl.mockResolvedValue(record());

      await service.create(URL);

      expect(repository.create).not.toHaveBeenCalled();
      expect(repository.updateExpiry).not.toHaveBeenCalled();
    });

    it.each([
      ['removed', { dateDeleted: PAST }],
      ['inactive', { isActive: false }],
    ])('should reject a %s existing URL', async (_case, overrides) => {
      repository.findByOriginalUrl.mockResolvedValue(record(overrides));

      await expect(service.create(URL)).rejects.toThrow(ConflictException);
    });

    it('should renew an expired URL and invalidate its cache', async () => {
      const expired = record({ expiresAt: PAST });
      repository.findByOriginalUrl.mockResolvedValue(expired);
      repository.updateExpiry.mockResolvedValue(
        record({ expiresAt: addDays(NOW, 10) }),
      );

      await service.create(URL);

      expect(repository.updateExpiry).toHaveBeenCalledWith(
        expired.id,
        addDays(NOW, 10),
      );
      expect(cache.invalidate).toHaveBeenCalledWith(expired.code);
    });

    it('should return the record created by a concurrent request', async () => {
      repository.findByOriginalUrl
        .mockResolvedValueOnce(null)
        .mockResolvedValueOnce(record());
      repository.create.mockRejectedValue(violation('Urls_originalUrl_key'));

      await expect(service.create(URL)).resolves.toEqual(
        formatUrlResponse(record() as never, BASE_URL),
      );
    });

    it('should retry on a code collision', async () => {
      repository.create
        .mockRejectedValueOnce(violation('Urls_code_key'))
        .mockResolvedValue(record());

      await service.create(URL);

      expect(repository.create).toHaveBeenCalledTimes(2);
    });

    it('should stop after the maximum attempts', async () => {
      const error = violation('Urls_code_key');
      repository.create.mockRejectedValue(error);

      await expect(service.create(URL)).rejects.toBe(error);
      expect(repository.create).toHaveBeenCalledTimes(
        MAX_CODE_GENERATION_ATTEMPTS,
      );
    });

    it.each([
      ['an unrelated error', new Error('db down')],
      ['a URL conflict with no record', violation('Urls_originalUrl_key')],
    ])('should rethrow %s', async (_case, error) => {
      repository.create.mockRejectedValue(error);

      await expect(service.create(URL)).rejects.toBe(error);
      expect(repository.create).toHaveBeenCalledTimes(1);
    });

    it('should fail when the secret key is missing', async () => {
      await expect(
        createService({ SECRET_KEY_V1: '' }).create(URL),
      ).rejects.toThrow('Secret key version 1 is not configured.');
    });

    it('should not return InternalServerErrorException on success', async () => {
      repository.create.mockResolvedValue(record());

      await expect(service.create(URL)).resolves.not.toBeInstanceOf(
        InternalServerErrorException,
      );
    });
  });

  describe('cleanUpExpiredUrls', () => {
    const runWithLock = () =>
      lock.runExclusive.mockImplementation(
        async (
          _key: string,
          _ttl: number,
          task: (signal: AbortSignal) => Promise<void>,
        ) => {
          await task(new AbortController().signal);
          return true;
        },
      );

    it('should soft delete in batches and invalidate the cache', async () => {
      jest.spyOn(Logger.prototype, 'log').mockImplementation(() => {});
      runWithLock();
      const fullBatch = Array.from(
        { length: URL_EXPIRY_CLEANUP_BATCH_SIZE },
        (_, i) => `id-${i}`,
      );
      repository.findExpiredIds
        .mockResolvedValueOnce(fullBatch)
        .mockResolvedValueOnce(['last']);
      repository.findCodesByIds.mockResolvedValue(['code']);
      repository.softDeleteExpired.mockResolvedValue(1);

      await service['cleanUpExpiredUrls']();

      expect(repository.findExpiredIds).toHaveBeenCalledTimes(2);
      expect(repository.softDeleteExpired).toHaveBeenLastCalledWith(
        ['last'],
        addDays(NOW, -URL_EXPIRY_GRACE_PERIOD_DAYS),
        NOW,
      );
      expect(cache.invalidateAll).toHaveBeenCalledTimes(2);
    });

    it('should skip when another instance holds the lock', async () => {
      const debug = jest
        .spyOn(Logger.prototype, 'debug')
        .mockImplementation(() => {});
      lock.runExclusive.mockResolvedValue(false);

      await service['cleanUpExpiredUrls']();

      expect(repository.findExpiredIds).not.toHaveBeenCalled();
      expect(debug).toHaveBeenCalled();
    });
  });
});
