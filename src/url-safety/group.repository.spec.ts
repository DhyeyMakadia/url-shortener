import { beforeEach, describe, expect, it, jest } from '@jest/globals';

jest.unstable_mockModule('@prisma/orm-postgres/orm-client', () => ({
  or: (...items: unknown[]) => ['or', ...items],
}));
jest.unstable_mockModule('../prisma/prisma.service.js', () => ({
  PrismaService: class {},
}));

const { GroupRepository } = await import('./group.repository.js');

const NOW = new Date('2026-12-14T12:00:00.000Z');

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
            (...args: unknown[]) => [field, op, ...args],
        },
      ),
  },
);

const resolve = (arg: unknown) =>
  typeof arg === 'function' ? (arg as Callback)(fields) : arg;

const createTable = () => {
  const calls: unknown[][] = [];
  const results: Record<string, unknown[]> = {};

  const chain = (name: string) => (arg?: unknown) => {
    calls.push([name, Array.isArray(arg) ? arg.map(resolve) : resolve(arg)]);
    return builder;
  };

  const terminal = (name: string) => (arg?: unknown) => {
    calls.push([name, arg]);
    return Promise.resolve(results[name]?.shift());
  };

  const builder = {
    where: chain('where'),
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

  return { builder, calls, results };
};

describe('GroupRepository', () => {
  let groups: ReturnType<typeof createTable>;
  let policies: ReturnType<typeof createTable>;
  let repository: InstanceType<typeof GroupRepository>;

  const dbQuery = jest.fn<(plan: string) => Promise<unknown[]>>();

  const select = (cb: Callback) => {
    cb(fields, { count: () => 0, raw: () => ({ returns: () => 0 }) });
    return { build: () => 'plan' };
  };

  const wheres = (table: ReturnType<typeof createTable>) =>
    table.calls.filter(([name]) => name === 'where').map(([, arg]) => arg);

  const findAll = (filters = {}) => {
    groups.results.all = [[]];
    return repository.findAll({
      page: 1,
      limit: 10,
      sortBy: 'name',
      order: 'asc',
      ...filters,
    } as never);
  };

  beforeEach(() => {
    groups = createTable();
    policies = createTable();
    dbQuery.mockReset().mockResolvedValue([{ total: 1 }]);

    const orm = {
      public: {
        RestrictionGroups: groups.builder,
        RestrictionPolicies: policies.builder,
      },
    };

    repository = new GroupRepository({
      db: {
        orm,
        sql: { public: { RestrictionGroups: { select } } },
        query: dbQuery,
        transaction: (task: Callback) => task({ orm }),
      },
    } as never);
  });

  describe('findAll', () => {
    it('should paginate and sort', async () => {
      const result = await findAll({ page: 3 });

      expect(groups.calls).toEqual(
        expect.arrayContaining([
          ['limit', 10],
          ['offset', 20],
          [
            'orderBy',
            [
              ['name', 'asc'],
              ['id', 'asc'],
            ],
          ],
        ]),
      );
      expect(wheres(groups)).toEqual([]);
      expect(result.pagination).toMatchObject({ total: 25, totalPages: 3 });
    });

    it.each([
      [{ deleted: true }, ['dateDeleted', 'isNotNull']],
      [{ deleted: false }, ['dateDeleted', 'isNull']],
      [{ status: 'active' }, { isActive: true }],
      [{ status: 'inactive' }, { isActive: false }],
      [
        { search: 'spam' },
        ['or', ['name', 'ilike', '%spam%'], ['description', 'ilike', '%spam%']],
      ],
      [{ createdFrom: NOW }, ['createdAt', 'gte', NOW]],
      [{ createdTo: NOW }, ['createdAt', 'lte', NOW]],
    ])('should filter by %j', async (filters, expected) => {
      await findAll(filters);

      expect(wheres(groups)).toEqual([expected]);
    });
  });

  describe('single records', () => {
    it('should find by id', async () => {
      await repository.findById('g1');

      expect(groups.calls).toEqual([
        ['where', { id: 'g1' }],
        ['first', undefined],
      ]);
    });

    it('should create', async () => {
      await repository.create({ name: 'Spam' });

      expect(groups.calls).toEqual([['create', { name: 'Spam' }]]);
    });

    it('should update only live records', async () => {
      await repository.update('g1', { name: 'New' });

      expect(groups.calls).toEqual([
        ['where', { id: 'g1', dateDeleted: null }],
        ['update', { name: 'New' }],
      ]);
    });
  });

  describe('delete and restore', () => {
    it('should delete the group and its policies', async () => {
      groups.results.update = [{ id: 'g1' }];

      await expect(repository.delete('g1', NOW)).resolves.toEqual({ id: 'g1' });
      expect(wheres(policies)).toEqual([{ groupId: 'g1', dateDeleted: null }]);
      expect(policies.calls.at(-1)).toEqual([
        'updateAndCount',
        { dateDeleted: NOW, deletedByGroup: true },
      ]);
    });

    it('should restore the group and its policies', async () => {
      groups.results.update = [{ id: 'g1' }];

      await expect(repository.restore('g1')).resolves.toEqual({ id: 'g1' });
      expect(wheres(policies)).toEqual([
        { groupId: 'g1', deletedByGroup: true },
        ['dateDeleted', 'isNotNull'],
      ]);
      expect(policies.calls.at(-1)).toEqual([
        'updateAndCount',
        { dateDeleted: null, deletedByGroup: false },
      ]);
    });

    it('should not touch policies when delete finds no group', async () => {
      await expect(repository.delete('g1', NOW)).resolves.toBeNull();
      expect(policies.calls).toEqual([]);
    });

    it('should not touch policies when restore finds no group', async () => {
      await expect(repository.restore('g1')).resolves.toBeNull();
      expect(policies.calls).toEqual([]);
    });
  });

  describe('bulk operations', () => {
    const found = [{ id: 'g1' }, { id: 'g2' }];

    it('should delete groups and their policies', async () => {
      groups.results.all = [found];
      groups.results.updateAndCount = [2];
      policies.results.updateAndCount = [5];

      await expect(repository.deleteMany(['g1', 'g2'], NOW)).resolves.toEqual({
        deletedGroups: 2,
        deletedPolicies: 5,
      });
      expect(wheres(policies)).toEqual([
        ['groupId', 'in', ['g1', 'g2']],
        { dateDeleted: null },
      ]);
    });

    it('should restore groups and their policies', async () => {
      groups.results.all = [found];
      groups.results.updateAndCount = [2];
      policies.results.updateAndCount = [5];

      await expect(repository.restoreMany(['g1', 'g2'])).resolves.toEqual({
        restoredGroups: 2,
        restoredPolicies: 5,
      });
      expect(wheres(policies)).toEqual([
        ['groupId', 'in', ['g1', 'g2']],
        { deletedByGroup: true },
        ['dateDeleted', 'isNotNull'],
      ]);
    });

    it('should return zero counts when nothing matches', async () => {
      groups.results.all = [[], []];

      await expect(repository.deleteMany(['g1'], NOW)).resolves.toEqual({
        deletedGroups: 0,
        deletedPolicies: 0,
      });
      await expect(repository.restoreMany(['g1'])).resolves.toEqual({
        restoredGroups: 0,
        restoredPolicies: 0,
      });
      expect(policies.calls).toEqual([]);
    });
  });

  it('should return statistics', async () => {
    await expect(repository.statistics()).resolves.toEqual({ total: 1 });
    expect(dbQuery).toHaveBeenCalledWith('plan');
  });
});
