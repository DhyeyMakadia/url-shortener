import { beforeEach, describe, expect, it, jest } from '@jest/globals';
import {
  BadRequestException,
  ConflictException,
  ForbiddenException,
  NotFoundException,
} from '@nestjs/common';
import { UrlsService } from './urls.service.js';
import { GetUrlsQueryDto } from './dtos/get-urls-query.dto.js';

const PAST = '2000-01-01T00:00:00.000Z';
const FUTURE = '2999-01-01T00:00:00.000Z';

const mockFn = () => jest.fn<(...args: any[]) => any>();

const record = (overrides = {}) => ({
  id: 'u1',
  code: 'aB12xYz',
  originalUrl: 'https://example.com/page',
  dateDeleted: null as Date | null,
  ...overrides,
});

describe('UrlsService', () => {
  const repository = {
    findAll: mockFn(),
    findById: mockFn(),
    statistics: mockFn(),
    updateById: mockFn(),
    findCodesByIds: mockFn(),
    updateStatus: mockFn(),
    deleteById: mockFn(),
    deleteMany: mockFn(),
    purgeDeleted: mockFn(),
    restoreById: mockFn(),
    restoreMany: mockFn(),
  };
  const cache = { invalidate: mockFn(), invalidateAll: mockFn() };
  const safety = { enforceUrlSafety: mockFn() };

  let service: UrlsService;

  beforeEach(() => {
    jest.resetAllMocks();
    service = new UrlsService(
      repository as never,
      cache as never,
      safety as never,
      { getOrThrow: () => 'https://sho.rt' } as never,
    );
  });

  describe('reads', () => {
    it('should convert date filters', async () => {
      const query = Object.assign(new GetUrlsQueryDto(), {
        createdFrom: '2026-12-01',
        expiresTo: '2026-12-31',
      });

      await service.findAll(query);

      expect(repository.findAll).toHaveBeenCalledWith(
        expect.objectContaining({
          createdFrom: new Date('2026-12-01T00:00:00.000Z'),
          expiresTo: new Date('2026-12-31T23:59:59.999Z'),
        }),
      );
    });

    it('should reject a reversed date range', async () => {
      const query = Object.assign(new GetUrlsQueryDto(), {
        createdFrom: '2026-12-31',
        createdTo: '2026-12-01',
      });

      await expect(service.findAll(query)).rejects.toThrow(BadRequestException);
    });

    it('should return a record by id', async () => {
      repository.findById.mockResolvedValue(record());

      await expect(service.findById('u1')).resolves.toEqual(record());
    });

    it('should throw when the record is missing', async () => {
      await expect(service.findById('u1')).rejects.toThrow(NotFoundException);
    });

    it('should return statistics', async () => {
      repository.statistics.mockResolvedValue({ total: 1 });

      await expect(service.statistics()).resolves.toEqual({ total: 1 });
    });
  });

  describe('update', () => {
    beforeEach(() => {
      repository.findById.mockResolvedValue(record());
      repository.updateById.mockResolvedValue(record());
    });

    it('should update a new destination and invalidate the cache', async () => {
      const url = 'https://example.com/new';

      await service.update('u1', { url, isActive: false, expiresAt: FUTURE });

      expect(safety.enforceUrlSafety).toHaveBeenCalledWith(url, 'SAVE');
      expect(repository.updateById).toHaveBeenCalledWith('u1', {
        originalUrl: url,
        isActive: false,
        expiresAt: new Date(FUTURE),
      });
      expect(cache.invalidate).toHaveBeenCalledWith(record().code);
    });

    it('should not check an unchanged destination', async () => {
      await service.update('u1', { url: record().originalUrl });

      expect(safety.enforceUrlSafety).not.toHaveBeenCalled();
    });

    it('should clear the expiry', async () => {
      await service.update('u1', { expiresAt: null });

      expect(repository.updateById).toHaveBeenCalledWith('u1', {
        expiresAt: null,
      });
    });

    it('should not save a blocked destination', async () => {
      safety.enforceUrlSafety.mockImplementation(() => {
        throw new ForbiddenException();
      });

      await expect(
        service.update('u1', { url: 'https://evil.com/' }),
      ).rejects.toThrow(ForbiddenException);
      expect(repository.updateById).not.toHaveBeenCalled();
    });

    it.each([
      ['a past expiry', { expiresAt: PAST }],
      ['an empty update', {}],
    ])('should reject %s', async (_case, updates) => {
      await expect(service.update('u1', updates)).rejects.toThrow(
        BadRequestException,
      );
      expect(repository.updateById).not.toHaveBeenCalled();
    });

    it.each([
      ['missing', null],
      ['deleted', record({ dateDeleted: new Date() })],
    ])('should reject a %s record', async (_case, existing) => {
      repository.findById.mockResolvedValue(existing);

      await expect(service.update('u1', { isActive: true })).rejects.toThrow(
        NotFoundException,
      );
    });

    it('should map a duplicate destination to a conflict', async () => {
      repository.updateById.mockRejectedValue({
        sqlState: '23505',
        constraint: 'Urls_originalUrl_key',
      });

      await expect(service.update('u1', { isActive: true })).rejects.toThrow(
        ConflictException,
      );
    });

    it('should rethrow other errors', async () => {
      const error = new Error('db down');
      repository.updateById.mockRejectedValue(error);

      await expect(service.update('u1', { isActive: true })).rejects.toBe(
        error,
      );
    });

    it('should throw when nothing was updated', async () => {
      repository.updateById.mockResolvedValue(null);

      await expect(service.update('u1', { isActive: true })).rejects.toThrow(
        NotFoundException,
      );
      expect(cache.invalidate).not.toHaveBeenCalled();
    });
  });

  describe('delete and restore', () => {
    it('should soft delete and invalidate the cache', async () => {
      repository.findById.mockResolvedValue(record());
      repository.deleteById.mockResolvedValue(record());

      await service.delete('u1');

      expect(repository.deleteById).toHaveBeenCalledWith(
        'u1',
        expect.any(Date),
      );
      expect(cache.invalidate).toHaveBeenCalledWith(record().code);
    });

    it('should restore and invalidate the cache', async () => {
      repository.findById.mockResolvedValue(
        record({ dateDeleted: new Date() }),
      );
      repository.restoreById.mockResolvedValue(record());

      await service.restore('u1');

      expect(repository.restoreById).toHaveBeenCalledWith('u1');
      expect(cache.invalidate).toHaveBeenCalledWith(record().code);
    });

    it.each([
      ['delete', null],
      ['delete', record({ dateDeleted: new Date() })],
      ['delete', record()],
      ['restore', null],
      ['restore', record()],
      ['restore', record({ dateDeleted: new Date() })],
    ] as const)(
      'should throw NotFound on %s when not possible (%#)',
      async (method, existing) => {
        repository.findById.mockResolvedValue(existing);

        await expect(service[method]('u1')).rejects.toThrow(NotFoundException);
        expect(cache.invalidate).not.toHaveBeenCalled();
      },
    );
  });

  describe('bulk operations', () => {
    const ids = ['u1', 'u2'];
    const codes = ['a', 'b'];

    beforeEach(() => {
      repository.findCodesByIds.mockResolvedValue(codes);
    });

    it('should update status', async () => {
      repository.updateStatus.mockResolvedValue(2);

      await expect(
        service.updateStatus({ ids, isActive: false }),
      ).resolves.toEqual({ updatedCount: 2 });
      expect(repository.updateStatus).toHaveBeenCalledWith(ids, false);
      expect(cache.invalidateAll).toHaveBeenCalledWith(codes);
    });

    it('should delete many', async () => {
      repository.deleteMany.mockResolvedValue(2);

      await expect(service.deleteMany({ ids })).resolves.toEqual({
        deletedCount: 2,
      });
      expect(cache.invalidateAll).toHaveBeenCalledWith(codes);
    });

    it('should restore many using deleted records', async () => {
      repository.restoreMany.mockResolvedValue(2);

      await expect(service.restoreMany({ ids })).resolves.toEqual({
        restoredCount: 2,
      });
      expect(repository.findCodesByIds).toHaveBeenCalledWith(ids, {
        deleted: true,
      });
      expect(cache.invalidateAll).toHaveBeenCalledWith(codes);
    });

    it('should purge deleted records', async () => {
      repository.purgeDeleted.mockResolvedValue(3);

      await expect(service.purgeDeleted()).resolves.toEqual({
        deletedCount: 3,
      });
    });
  });
});
