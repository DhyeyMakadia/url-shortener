import { beforeEach, describe, expect, it, jest } from '@jest/globals';
import {
  BadRequestException,
  ConflictException,
  NotFoundException,
} from '@nestjs/common';
import { PoliciesService } from './policies.service.js';
import { CreatePolicyDto } from './dtos/create-policy.dto.js';
import { GetPoliciesQueryDto } from './dtos/get-policies-query.dto.js';
import { plainToInstance } from 'class-transformer';

const PAST = '2000-01-01T00:00:00.000Z';
const FUTURE = '2999-01-01T00:00:00.000Z';

const mockFn = () => jest.fn<(...args: any[]) => any>();

const createDto = (
  overrides: Partial<CreatePolicyDto> = {},
): CreatePolicyDto => ({
  type: 'DOMAIN',
  value: 'evil.com',
  category: 'PHISHING',
  ...overrides,
});

const policy = (overrides = {}) => ({
  id: 'p1',
  type: 'DOMAIN',
  value: 'evil.com',
  dateDeleted: null as Date | null,
  deletedByGroup: false,
  ...overrides,
});

describe('PoliciesService', () => {
  const policies = {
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
    assignGroup: mockFn(),
  };
  const groups = { findById: mockFn() };
  const safety = { invalidate: mockFn() };

  let service: PoliciesService;

  beforeEach(() => {
    jest.resetAllMocks();
    service = new PoliciesService(
      policies as never,
      groups as never,
      safety as never,
    );
  });

  describe('reads', () => {
    it('should convert date filters', async () => {
      const query = Object.assign(new GetPoliciesQueryDto(), {
        createdFrom: '2026-12-01',
        expiresTo: '2026-12-31',
      });

      await service.findAll(query);

      expect(policies.findAll).toHaveBeenCalledWith(
        expect.objectContaining({
          createdFrom: new Date('2026-12-01T00:00:00.000Z'),
          expiresTo: new Date('2026-12-31T23:59:59.999Z'),
        }),
      );
    });

    it('should reject a reversed date range', async () => {
      const query = Object.assign(new GetPoliciesQueryDto(), {
        expiresFrom: '2026-12-31',
        expiresTo: '2026-12-01',
      });

      await expect(service.findAll(query)).rejects.toThrow(BadRequestException);
    });

    it('should return a policy by id', async () => {
      policies.findById.mockResolvedValue(policy());

      await expect(service.findById('p1')).resolves.toEqual(policy());
    });

    it('should throw when the policy is missing', async () => {
      await expect(service.findById('p1')).rejects.toThrow(NotFoundException);
    });

    it('should return statistics', async () => {
      policies.statistics.mockResolvedValue({ total: 1 });

      await expect(service.statistics()).resolves.toEqual({ total: 1 });
    });
  });

  describe('create', () => {
    it('should default includeSubdomains for DOMAIN', async () => {
      await service.create(createDto({ expiresAt: FUTURE }));

      expect(policies.create).toHaveBeenCalledWith(
        expect.objectContaining({
          includeSubdomains: true,
          expiresAt: new Date(FUTURE),
        }),
      );
      expect(safety.invalidate).toHaveBeenCalled();
    });

    it('should disable includeSubdomains for other types', async () => {
      await service.create(createDto({ type: 'IP', value: '8.8.8.8' }));

      expect(policies.create).toHaveBeenCalledWith(
        expect.objectContaining({ includeSubdomains: false }),
      );
    });

    it.each([
      ['includeSubdomains on IP', { type: 'IP', includeSubdomains: false }],
      ['a past expiry', { expiresAt: PAST }],
      ['an invalid expiry', { expiresAt: 'soon' }],
    ] as const)('should reject %s', async (_case, overrides) => {
      await expect(service.create(createDto(overrides))).rejects.toThrow(
        BadRequestException,
      );
      expect(policies.create).not.toHaveBeenCalled();
    });

    it('should assign an existing group', async () => {
      groups.findById.mockResolvedValue({ dateDeleted: null });

      await service.create(createDto({ groupId: 'g1' }));

      expect(policies.create).toHaveBeenCalledWith(
        expect.objectContaining({ groupId: 'g1' }),
      );
    });

    it.each([
      ['missing', null],
      ['deleted', { dateDeleted: new Date() }],
    ])('should reject a %s group', async (_case, group) => {
      groups.findById.mockResolvedValue(group);

      await expect(
        service.create(createDto({ groupId: 'g1' })),
      ).rejects.toThrow(NotFoundException);
    });
  });

  describe('update', () => {
    beforeEach(() => {
      policies.findById.mockResolvedValue(policy());
      policies.update.mockResolvedValue(policy());
    });

    it.each([
      ['missing', null],
      ['deleted', policy({ dateDeleted: new Date() })],
    ])('should reject a %s policy', async (_case, existing) => {
      policies.findById.mockResolvedValue(existing);

      await expect(service.update('p1', { priority: 1 })).rejects.toThrow(
        NotFoundException,
      );
    });

    it('should throw when nothing was updated', async () => {
      policies.update.mockResolvedValue(null);

      await expect(service.update('p1', { priority: 1 })).rejects.toThrow(
        NotFoundException,
      );
      expect(safety.invalidate).not.toHaveBeenCalled();
    });

    it('should reject an empty update', async () => {
      await expect(service.update('p1', {})).rejects.toThrow(
        'At least one field must be provided for update.',
      );
    });

    it('should update and invalidate', async () => {
      await service.update('p1', { priority: 5, expiresAt: FUTURE });

      expect(policies.update).toHaveBeenCalledWith('p1', {
        priority: 5,
        expiresAt: new Date(FUTURE),
      });
      expect(safety.invalidate).toHaveBeenCalled();
    });

    it('should clear expiry and group', async () => {
      await service.update('p1', { expiresAt: null, groupId: null });

      expect(policies.update).toHaveBeenCalledWith('p1', {
        expiresAt: null,
        groupId: null,
      });
    });

    it('should disable includeSubdomains when changing type', async () => {
      await service.update('p1', {
        type: 'URL',
        value: 'https://evil.com/page',
      });

      expect(policies.update).toHaveBeenCalledWith(
        'p1',
        expect.objectContaining({ includeSubdomains: false }),
      );
    });

    it.each([
      ['a value not valid for the type', { type: 'URL' }],
      ['a past expiry', { expiresAt: PAST }],
      [
        'includeSubdomains on IP',
        {
          type: 'IP',
          value: '8.8.8.8',
          includeSubdomains: true,
        },
      ],
    ] as const)('should reject %s', async (_case, updates) => {
      await expect(service.update('p1', updates)).rejects.toThrow(
        BadRequestException,
      );
    });

    it('should assign an existing group', async () => {
      groups.findById.mockResolvedValue({ dateDeleted: null });

      await service.update('p1', { groupId: 'g1' });

      expect(policies.update).toHaveBeenCalledWith('p1', { groupId: 'g1' });
    });

    it('should reject a missing group', async () => {
      await expect(service.update('p1', { groupId: 'g1' })).rejects.toThrow(
        NotFoundException,
      );
    });
  });

  describe('delete and restore', () => {
    it('should delete a policy', async () => {
      policies.findById.mockResolvedValue(policy());
      policies.delete.mockResolvedValue(policy());

      await service.delete('p1');

      expect(policies.delete).toHaveBeenCalledWith('p1', expect.any(Date));
      expect(safety.invalidate).toHaveBeenCalled();
    });

    it('should restore a policy', async () => {
      policies.findById.mockResolvedValue(policy({ dateDeleted: new Date() }));
      policies.restore.mockResolvedValue(policy());

      await service.restore('p1');

      expect(policies.restore).toHaveBeenCalledWith('p1');
      expect(safety.invalidate).toHaveBeenCalled();
    });

    it.each([
      ['delete', null],
      ['delete', policy({ dateDeleted: new Date() })],
      ['delete', policy()],
      ['restore', null],
      ['restore', policy()],
      ['restore', policy({ dateDeleted: new Date() })],
    ] as const)(
      'should throw NotFound on %s when not possible (%#)',
      async (method, existing) => {
        policies.findById.mockResolvedValue(existing);

        await expect(service[method]('p1')).rejects.toThrow(NotFoundException);
        expect(safety.invalidate).not.toHaveBeenCalled();
      },
    );

    it('should not restore a policy deleted with its group', async () => {
      policies.findById.mockResolvedValue(
        policy({ dateDeleted: new Date(), deletedByGroup: true }),
      );

      await expect(service.restore('p1')).rejects.toThrow(ConflictException);
    });
  });

  describe('bulk operations', () => {
    it.each([true, false])(
      'should update status to %s and invalidate',
      async (isActive) => {
        policies.updateStatus.mockResolvedValue(2);
        const ids = ['p1', 'p2'];

        await expect(service.updateStatus({ ids, isActive })).resolves.toEqual({
          updatedCount: 2,
        });
        expect(policies.updateStatus).toHaveBeenCalledWith(ids, isActive);
        expect(safety.invalidate).toHaveBeenCalled();
      },
    );

    it.each([
      [2, 1],
      [0, 0],
    ])('should handle %s affected records', async (count, calls) => {
      policies.deleteMany.mockResolvedValue(count);
      policies.restoreMany.mockResolvedValue(count);
      policies.assignGroup.mockResolvedValue(count);
      const ids = ['p1', 'p2'];

      await expect(service.deleteMany({ ids })).resolves.toEqual({
        deletedCount: count,
      });
      await expect(service.restoreMany({ ids })).resolves.toEqual({
        restoredCount: count,
      });
      await expect(
        service.assignGroup({ ids, groupId: null }),
      ).resolves.toEqual({ updatedCount: count });
      expect(safety.invalidate).toHaveBeenCalledTimes(calls * 3);
    });

    it.each([
      ['missing', null],
      ['deleted', { dateDeleted: new Date() }],
    ])('should not assign to a %s group', async (_case, group) => {
      groups.findById.mockResolvedValue(group);

      await expect(
        service.assignGroup({ ids: ['p1'], groupId: 'g1' }),
      ).rejects.toThrow(NotFoundException);
      expect(policies.assignGroup).not.toHaveBeenCalled();
    });
  });

  describe('policy DTO transforms', () => {
    it.each([
      [
        [' Sale ', 'sale', 5],
        ['sale', 5],
      ],
      ['sale', 'sale'],
    ])('should transform tags %j', (tags, expected) => {
      expect(plainToInstance(CreatePolicyDto, { tags }).tags).toEqual(expected);
    });

    it.each([
      ['null', null],
      ['g1', 'g1'],
    ])('should transform groupId %s', (groupId, expected) => {
      expect(plainToInstance(GetPoliciesQueryDto, { groupId }).groupId).toBe(
        expected,
      );
    });

    it('should convert page to a number', () => {
      expect(plainToInstance(GetPoliciesQueryDto, { page: '2' }).page).toBe(2);
    });

    it.each([
      ['true', true],
      ['false', false],
      ['yes', 'yes'],
    ])('should transform deleted=%s', (deleted, expected) => {
      expect(plainToInstance(GetPoliciesQueryDto, { deleted }).deleted).toBe(
        expected,
      );
    });
  });
});
