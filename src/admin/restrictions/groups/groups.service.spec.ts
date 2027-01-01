import { beforeEach, describe, expect, it, jest } from '@jest/globals';
import {
  BadRequestException,
  ConflictException,
  NotFoundException,
} from '@nestjs/common';
import { GroupsService } from './groups.service.js';
import type { GetGroupsQueryDto } from './dtos/get-groups-query.dto.js';
import { buildDateRange } from '../../../common/utils/date-range.util.js';

const mockFn = () => jest.fn<(...args: any[]) => any>();

const duplicateError = () =>
  Object.assign(new Error('duplicate'), {
    sqlState: '23505',
    constraint: 'RestrictionGroups_name_key',
  });

describe('GroupsService', () => {
  const repository = {
    findAll: mockFn(),
    findById: mockFn(),
    create: mockFn(),
    update: mockFn(),
    updateStatus: mockFn(),
    delete: mockFn(),
    deleteMany: mockFn(),
    restore: mockFn(),
    restoreMany: mockFn(),
    statistics: mockFn(),
  };
  const urlSafety = { invalidate: mockFn() };
  const active = { id: '1', name: 'group', dateDeleted: null };
  const removed = { ...active, dateDeleted: new Date() };

  let service: GroupsService;

  beforeEach(() => {
    jest.resetAllMocks();
    service = new GroupsService(repository as never, urlSafety as never);
  });

  describe('findAll', () => {
    it('should pass filters with the date range', async () => {
      const query = {
        createdFrom: '2026-01-01',
        createdTo: '2026-01-31',
      } as unknown as GetGroupsQueryDto;
      const range = buildDateRange(
        query.createdFrom,
        query.createdTo,
        'Created date',
      );
      repository.findAll.mockResolvedValue([active]);

      await expect(service.findAll(query)).resolves.toEqual([active]);
      expect(repository.findAll).toHaveBeenCalledWith({
        ...query,
        createdFrom: range.from,
        createdTo: range.to,
      });
    });
  });

  describe('findById', () => {
    it('should return the group', async () => {
      repository.findById.mockResolvedValue(active);

      await expect(service.findById('1')).resolves.toEqual(active);
    });

    it('should throw when not found', async () => {
      repository.findById.mockResolvedValue(null);

      await expect(service.findById('1')).rejects.toThrow(NotFoundException);
    });
  });

  describe('create', () => {
    it('should create the group', async () => {
      repository.create.mockResolvedValue(active);

      await expect(service.create({ name: 'group' })).resolves.toEqual(active);
      expect(repository.create).toHaveBeenCalledWith({ name: 'group' });
    });

    it('should throw conflict for a duplicate name', async () => {
      repository.create.mockRejectedValue(duplicateError());

      await expect(service.create({ name: 'group' })).rejects.toThrow(
        ConflictException,
      );
    });

    it('should rethrow other errors', async () => {
      repository.create.mockRejectedValue(new Error('db down'));

      await expect(service.create({ name: 'group' })).rejects.toThrow(
        'db down',
      );
    });
  });

  describe('update', () => {
    it('should update only provided fields and invalidate', async () => {
      const updates = { name: 'new', description: 'text', isActive: false };
      repository.findById.mockResolvedValue(active);
      repository.update.mockResolvedValue({ ...active, ...updates });

      await expect(service.update('1', updates as never)).resolves.toEqual({
        ...active,
        ...updates,
      });
      expect(repository.update).toHaveBeenCalledWith('1', updates);
      expect(urlSafety.invalidate).toHaveBeenCalled();
    });

    it.each([null, removed])(
      'should throw when the group is %p',
      async (existing) => {
        repository.findById.mockResolvedValue(existing);

        await expect(service.update('1', { name: 'new' })).rejects.toThrow(
          NotFoundException,
        );
        expect(repository.update).not.toHaveBeenCalled();
      },
    );

    it('should throw when no fields are provided', async () => {
      repository.findById.mockResolvedValue(active);

      await expect(service.update('1', {})).rejects.toThrow(
        BadRequestException,
      );
    });

    it('should throw when nothing is updated', async () => {
      repository.findById.mockResolvedValue(active);
      repository.update.mockResolvedValue(null);

      await expect(service.update('1', { name: 'new' })).rejects.toThrow(
        NotFoundException,
      );
      expect(urlSafety.invalidate).not.toHaveBeenCalled();
    });

    it('should throw conflict for a duplicate name', async () => {
      repository.findById.mockResolvedValue(active);
      repository.update.mockRejectedValue(duplicateError());

      await expect(service.update('1', { name: 'new' })).rejects.toThrow(
        ConflictException,
      );
    });
  });

  describe('updateStatus', () => {
    it.each([true, false])(
      'should update status to %s and invalidate',
      async (isActive) => {
        repository.updateStatus.mockResolvedValue(2);
        const ids = ['g1', 'g2'];

        await expect(service.updateStatus({ ids, isActive })).resolves.toEqual({
          updatedCount: 2,
        });
        expect(repository.updateStatus).toHaveBeenCalledWith(ids, isActive);
        expect(urlSafety.invalidate).toHaveBeenCalled();
      },
    );
  });

  describe('delete', () => {
    it('should delete and invalidate', async () => {
      repository.findById.mockResolvedValue(active);
      repository.delete.mockResolvedValue(removed);

      await expect(service.delete('1')).resolves.toEqual(removed);
      expect(repository.delete).toHaveBeenCalledWith('1', expect.any(Date));
      expect(urlSafety.invalidate).toHaveBeenCalled();
    });

    it.each([null, removed])(
      'should throw when the group is %p',
      async (existing) => {
        repository.findById.mockResolvedValue(existing);

        await expect(service.delete('1')).rejects.toThrow(NotFoundException);
        expect(repository.delete).not.toHaveBeenCalled();
      },
    );

    it('should throw when nothing is deleted', async () => {
      repository.findById.mockResolvedValue(active);
      repository.delete.mockResolvedValue(null);

      await expect(service.delete('1')).rejects.toThrow(NotFoundException);
      expect(urlSafety.invalidate).not.toHaveBeenCalled();
    });
  });

  describe('deleteMany', () => {
    it.each([
      [2, 1],
      [0, 0],
    ])('deleted %i -> invalidate calls %i', async (count, calls) => {
      repository.deleteMany.mockResolvedValue({ deletedGroups: count });

      await expect(service.deleteMany({ ids: ['1', '2'] })).resolves.toEqual({
        deletedGroups: count,
      });
      expect(repository.deleteMany).toHaveBeenCalledWith(
        ['1', '2'],
        expect.any(Date),
      );
      expect(urlSafety.invalidate).toHaveBeenCalledTimes(calls);
    });
  });

  describe('restore', () => {
    it('should restore and invalidate', async () => {
      repository.findById.mockResolvedValue(removed);
      repository.restore.mockResolvedValue(active);

      await expect(service.restore('1')).resolves.toEqual(active);
      expect(repository.restore).toHaveBeenCalledWith('1');
      expect(urlSafety.invalidate).toHaveBeenCalled();
    });

    it.each([null, active])(
      'should throw when the group is %p',
      async (existing) => {
        repository.findById.mockResolvedValue(existing);

        await expect(service.restore('1')).rejects.toThrow(NotFoundException);
        expect(repository.restore).not.toHaveBeenCalled();
      },
    );

    it('should throw when nothing is restored', async () => {
      repository.findById.mockResolvedValue(removed);
      repository.restore.mockResolvedValue(null);

      await expect(service.restore('1')).rejects.toThrow(NotFoundException);
      expect(urlSafety.invalidate).not.toHaveBeenCalled();
    });
  });

  describe('restoreMany', () => {
    it.each([
      [2, 1],
      [0, 0],
    ])('restored %i -> invalidate calls %i', async (count, calls) => {
      repository.restoreMany.mockResolvedValue({ restoredGroups: count });

      await expect(service.restoreMany({ ids: ['1', '2'] })).resolves.toEqual({
        restoredGroups: count,
      });
      expect(repository.restoreMany).toHaveBeenCalledWith(['1', '2']);
      expect(urlSafety.invalidate).toHaveBeenCalledTimes(calls);
    });
  });

  describe('statistics', () => {
    it('should return repository statistics', async () => {
      repository.statistics.mockResolvedValue({ total: 1 });

      await expect(service.statistics()).resolves.toEqual({ total: 1 });
    });
  });
});
