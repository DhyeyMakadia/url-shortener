import {
  afterEach,
  beforeEach,
  describe,
  expect,
  it,
  jest,
} from '@jest/globals';
import { URL_EXPIRING_SOON_DAYS } from '../common/constants.js';
import { addDays } from '../common/functions.js';

jest.unstable_mockModule('@prisma/orm-postgres/orm-client', () => ({
  or: (...items: unknown[]) => ['or', ...items],
  and: (...items: unknown[]) => ['and', ...items],
}));
jest.unstable_mockModule('@prisma/orm-postgres/relational-core', () => ({
  param: (value: unknown) => value,
}));
jest.unstable_mockModule('../prisma/prisma.service.js', () => ({
  PrismaService: class {},
}));

const { PolicyRepository } = await import('./policy.repository.js');

const NOW = new Date('2026-12-14T12:00:00.000Z');
const SOON = addDays(NOW, URL_EXPIRING_SOON_DAYS);

type Callback = (...args: unknown[]) => unknown;

/** q.field.op(x) -> ['field', 'op', x] */
const fields: Record<string, unknown> = new Proxy(
  {},
  {
    get: (_target, field) =>
      new Proxy(
        {},
        {
          get:
            (_inner, op) =>
            (...args: unknown[]) => [
              field,
              op,
              ...(op === 'some' ? [(args[0] as Callback)(fields)] : args),
            ],
        },
      ),
  },
);

describe('PolicyRepository', () => {
  let calls: unknown[][];

  const resolve = (arg: unknown) =>
    typeof arg === 'function' ? (arg as Callback)(fields) : arg;

  const chain = (name: string) => (arg?: unknown) => {
    calls.push([name, Array.isArray(arg) ? arg.map(resolve) : resolve(arg)]);
    return builder;
  };

  const terminal = (name: string) =>
    jest.fn((arg?: unknown) => {
      calls.push([name, arg]);
      return Promise.resolve<unknown>(name);
    });

  const builder = {
    where: chain('where'),
    include: chain('include'),
    limit: chain('limit'),
    offset: chain('offset'),
    orderBy: chain('orderBy'),
    all: terminal('all'),
    first: terminal('first'),
    create: terminal('create'),
    update: terminal('update'),
    updateAndCount: terminal('updateAndCount'),
    aggregate: (cb: Callback) => {
      cb({ count: () => 0 });
      return Promise.resolve({ total: 25 });
    },
  };

  const build = () => 'plan';
  const dbQuery = jest
    .fn<(plan: string) => Promise<unknown[]>>()
    .mockResolvedValue([{ total: 1 }]);
  const select = (cb: Callback) => {
    cb(fields, {
      count: () => 0,
      raw: () => ({ returns: () => 0 }),
    });
    return { build };
  };

  const repository = new PolicyRepository({
    db: {
      orm: { public: { RestrictionPolicies: builder } },
      sql: {
        public: {
          RestrictionPolicies: {
            columns: { expiresAt: { codecId: 'codec' } },
            select,
          },
        },
      },
      query: dbQuery,
    },
  } as never);

  const wheres = () =>
    calls.filter(([name]) => name === 'where').map(([, arg]) => arg);

  const findAll = (filters = {}) =>
    repository.findAll({
      page: 1,
      limit: 10,
      sortBy: 'createdAt',
      order: 'desc',
      ...filters,
    } as never);

  beforeEach(() => {
    calls = [];
    jest.useFakeTimers({ now: NOW });
  });

  afterEach(() => {
    jest.useRealTimers();
  });

  describe('findAll', () => {
    it('should paginate, sort and include the group', async () => {
      const result = await findAll({ page: 3 });

      expect(calls).toEqual(
        expect.arrayContaining([
          ['include', 'group'],
          ['limit', 10],
          ['offset', 20],
          [
            'orderBy',
            [
              ['createdAt', 'desc'],
              ['id', 'asc'],
            ],
          ],
        ]),
      );
      expect(wheres()).toEqual([]);
      expect(result.pagination).toMatchObject({ total: 25, totalPages: 3 });
    });

    it.each([
      [{ deleted: true }, ['dateDeleted', 'isNotNull']],
      [{ deleted: false }, ['dateDeleted', 'isNull']],
      [{ status: 'active' }, { isActive: true }],
      [{ status: 'inactive' }, { isActive: false }],
      [{ type: 'IP' }, { type: 'IP' }],
      [{ category: 'SPAM' }, { category: 'SPAM' }],
      [{ action: 'WARN' }, { action: 'WARN' }],
      [{ source: 'MANUAL' }, { source: 'MANUAL' }],
      [{ groupId: null }, { groupId: null }],
      [
        { expiryStatus: 'valid' },
        ['or', ['expiresAt', 'gt', NOW], ['expiresAt', 'isNull']],
      ],
      [{ expiryStatus: 'expired' }, ['expiresAt', 'lte', NOW]],
      [
        { expiryStatus: 'expiringSoon' },
        ['and', ['expiresAt', 'gt', NOW], ['expiresAt', 'lte', SOON]],
      ],
      [{ expiryStatus: 'never' }, ['expiresAt', 'isNull']],
      [{ createdFrom: NOW }, ['createdAt', 'gte', NOW]],
      [{ createdTo: NOW }, ['createdAt', 'lte', NOW]],
      [{ expiresFrom: NOW }, ['expiresAt', 'gte', NOW]],
      [{ expiresTo: NOW }, ['expiresAt', 'lte', NOW]],
    ])('should filter by %j', async (filters, expected) => {
      await findAll(filters);

      expect(wheres()).toEqual([expected]);
    });

    it('should search all text fields', async () => {
      await findAll({ search: 'evil' });

      expect(wheres()).toEqual([
        [
          'or',
          ...['type', 'value', 'category', 'action', 'source', 'reason'].map(
            (field) => [field, 'ilike', '%evil%'],
          ),
        ],
      ]);
    });
  });

  describe('single records', () => {
    it('should find by id with the group', async () => {
      await repository.findById('p1');

      expect(calls).toEqual([
        ['where', { id: 'p1' }],
        ['include', 'group'],
        ['first', undefined],
      ]);
    });

    it('should create', async () => {
      const data = { value: 'evil.com' };

      await repository.create(data as never);

      expect(calls).toEqual([['create', data]]);
    });

    it('should update only live records', async () => {
      await repository.update('p1', { priority: 1 });

      expect(calls).toEqual([
        ['where', { id: 'p1', dateDeleted: null }],
        ['update', { priority: 1 }],
      ]);
    });

    it('should soft delete', async () => {
      await repository.delete('p1', NOW);

      expect(calls).toEqual([
        ['where', { id: 'p1', dateDeleted: null }],
        ['update', { dateDeleted: NOW }],
      ]);
    });

    it('should restore only individually deleted records', async () => {
      await repository.restore('p1');

      expect(wheres()).toEqual([
        { id: 'p1' },
        ['dateDeleted', 'isNotNull'],
        { deletedByGroup: false },
      ]);
      expect(calls.at(-1)).toEqual(['update', { dateDeleted: null }]);
    });
  });

  describe('bulk operations', () => {
    const ids = ['p1', 'p2'];

    it('should soft delete many', async () => {
      await repository.deleteMany(ids, NOW);

      expect(wheres()).toEqual([['id', 'in', ids], { dateDeleted: null }]);
      expect(calls.at(-1)).toEqual([
        'updateAndCount',
        { dateDeleted: NOW, deletedByGroup: false },
      ]);
    });

    it('should restore many', async () => {
      await repository.restoreMany(ids);

      expect(wheres()).toEqual([
        ['id', 'in', ids],
        { deletedByGroup: false },
        ['dateDeleted', 'isNotNull'],
      ]);
    });

    it.each([
      [null, ['groupId', 'isNotNull']],
      ['g1', ['or', ['groupId', 'isNull'], ['groupId', 'neq', 'g1']]],
    ])('should assign group %s', async (groupId, condition) => {
      await repository.assignGroup(ids, groupId);

      expect(wheres()).toEqual([
        ['id', 'in', ids],
        { dateDeleted: null },
        condition,
      ]);
      expect(calls.at(-1)).toEqual(['updateAndCount', { groupId }]);
    });
  });

  it('should return statistics', async () => {
    await expect(repository.statistics()).resolves.toEqual({ total: 1 });
    expect(dbQuery).toHaveBeenCalledWith('plan');
  });

  it('should load only live, active rules', async () => {
    await repository.activeRules();

    expect(wheres()).toEqual([
      { dateDeleted: null, isActive: true },
      ['or', ['expiresAt', 'isNull'], ['expiresAt', 'gt', NOW]],
      [
        'or',
        ['groupId', 'isNull'],
        [
          'group',
          'some',
          ['and', ['isActive', 'eq', true], ['dateDeleted', 'isNull']],
        ],
      ],
    ]);
  });
});
