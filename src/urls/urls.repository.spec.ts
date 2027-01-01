import {
  afterEach,
  beforeEach,
  describe,
  expect,
  it,
  jest,
} from '@jest/globals';
import { buildPagination } from '../common/utils/pagination.util.js';
import { getExpiryFilterBoundaries } from '../common/utils/expiry-filter.util.js';

jest.unstable_mockModule('@prisma/orm-postgres/orm-client', () => ({
  and: (...expressions: unknown[]) => ({ and: expressions }),
  or: (...expressions: unknown[]) => ({ or: expressions }),
}));

jest.unstable_mockModule('@prisma/orm-postgres/relational-core', () => ({
  param: (value: unknown) => value,
}));

const { UrlsRepository } = await import('./urls.repository.js');

const mockFn = () => jest.fn<(...args: any[]) => any>();

const fields: unknown = new Proxy(
  {},
  {
    get: (_target, column) =>
      new Proxy(
        {},
        {
          get:
            (_inner, operator) =>
            (...args: unknown[]) =>
              args.length
                ? [String(column), String(operator), args[0]]
                : `${String(column)}.${String(operator)}`,
        },
      ),
  },
);

const resolveWith = (input: unknown): unknown =>
  typeof input === 'function'
    ? (input as (q: unknown) => unknown)(fields)
    : input;

const createQuery = () => {
  const conditions: unknown[] = [];
  const query = {
    conditions,
    where: mockFn(),
    limit: mockFn(),
    offset: mockFn(),
    orderBy: mockFn(),
    select: mockFn(),
    all: mockFn(),
    first: mockFn(),
    aggregate: mockFn(),
    create: mockFn(),
    update: mockFn(),
    updateAndCount: mockFn(),
    deleteAndCount: mockFn(),
  };
  query.where.mockImplementation((input: unknown) => {
    conditions.push(resolveWith(input));
    return query;
  });
  for (const method of [
    query.limit,
    query.offset,
    query.orderBy,
    query.select,
  ]) {
    method.mockReturnValue(query);
  }
  return query;
};

const NOW = new Date('2026-01-01T00:00:00.000Z');
const ids = ['1', '2'];
const date = new Date('2025-12-01T00:00:00.000Z');

describe('UrlsRepository', () => {
  let query: ReturnType<typeof createQuery>;
  let repository: InstanceType<typeof UrlsRepository>;
  const dbQuery = mockFn();
  const select = mockFn();

  beforeEach(() => {
    jest.useFakeTimers({ now: NOW });
    jest.resetAllMocks();
    query = createQuery();
    repository = new UrlsRepository({
      db: {
        query: dbQuery,
        orm: { public: { Urls: query } },
        sql: {
          public: {
            Urls: { columns: { expiresAt: { codecId: 'date' } }, select },
          },
        },
      },
    } as never);
  });

  afterEach(() => {
    jest.useRealTimers();
  });

  describe('findAll', () => {
    const findAll = (filters: Record<string, unknown> = {}) =>
      repository.findAll({
        page: 2,
        limit: 10,
        sortBy: 'createdAt',
        order: 'desc',
        ...filters,
      } as never);

    beforeEach(() => {
      query.all.mockResolvedValue([{ id: '1' }]);
      query.aggregate.mockImplementation((build: unknown) =>
        Promise.resolve(
          (build as (a: unknown) => unknown)({ count: () => 11 }),
        ),
      );
    });

    it('should paginate and sort without filters', async () => {
      await expect(findAll()).resolves.toEqual({
        data: [{ id: '1' }],
        pagination: buildPagination(2, 10, 11),
      });

      expect(query.limit).toHaveBeenCalledWith(10);
      expect(query.offset).toHaveBeenCalledWith(10);
      const orders = query.orderBy.mock.calls[0]?.[0] as unknown[];
      expect(orders.map(resolveWith)).toEqual(['createdAt.desc', 'id.asc']);
      expect(query.conditions).toEqual([]);
    });

    it.each([
      [{ deleted: true }, 'dateDeleted.isNotNull'],
      [{ deleted: false }, 'dateDeleted.isNull'],
      [{ status: 'active' }, { isActive: true }],
      [{ status: 'inactive' }, { isActive: false }],
      [
        { search: 'abc' },
        {
          or: [
            ['code', 'ilike', '%abc%'],
            ['originalUrl', 'ilike', '%abc%'],
          ],
        },
      ],
      [{ expiryStatus: 'never' }, 'expiresAt.isNull'],
      [{ createdFrom: date }, ['createdAt', 'gte', date]],
      [{ createdTo: date }, ['createdAt', 'lte', date]],
      [{ expiresFrom: date }, ['expiresAt', 'gte', date]],
      [{ expiresTo: date }, ['expiresAt', 'lte', date]],
    ])('should filter by %p', async (filters, condition) => {
      await findAll(filters);

      expect(query.conditions).toEqual([condition]);
    });

    it('should filter by expiry status', async () => {
      const { now, expiryWithGrace } = getExpiryFilterBoundaries();

      await findAll({ expiryStatus: 'valid' });
      await findAll({ expiryStatus: 'expired' });
      await findAll({ expiryStatus: 'expiringSoon' });

      expect(query.conditions).toEqual([
        { or: [['expiresAt', 'gt', now], 'expiresAt.isNull'] },
        ['expiresAt', 'lte', now],
        {
          and: [
            ['expiresAt', 'gt', now],
            ['expiresAt', 'lte', expiryWithGrace],
          ],
        },
      ]);
    });
  });

  it.each([
    ['findById', 'id'],
    ['findByCode', 'code'],
    ['findByOriginalUrl', 'originalUrl'],
  ] as const)('%s should query by %s', async (method, column) => {
    query.first.mockResolvedValue({ id: '1' });

    await expect(repository[method]('x')).resolves.toEqual({ id: '1' });
    expect(query.conditions).toEqual([{ [column]: 'x' }]);
  });

  it('should return statistics', async () => {
    const columns: unknown = new Proxy(
      {},
      { get: (_target, column) => String(column) },
    );
    const functions = {
      count: () => 'count',
      raw: () => ({ returns: () => 'raw' }),
    };
    select.mockImplementation((build: unknown) => {
      (build as (f: unknown, fns: unknown) => unknown)(columns, functions);
      return { build: () => 'plan' };
    });
    dbQuery.mockResolvedValue([{ total: 1 }]);

    await expect(repository.statistics()).resolves.toEqual({ total: 1 });
    expect(dbQuery).toHaveBeenCalledWith('plan');
  });

  it('should create a record', async () => {
    query.create.mockResolvedValue({ id: '1' });

    await expect(repository.create({ code: 'a' } as never)).resolves.toEqual({
      id: '1',
    });
    expect(query.create).toHaveBeenCalledWith({ code: 'a' });
  });

  it('should update by id and expiry', async () => {
    await repository.updateById('1', { isActive: false });
    await repository.updateExpiry('1', date);
    await repository.deleteById('1', date);

    expect(query.conditions).toEqual(
      Array(3).fill({ id: '1', dateDeleted: null }),
    );
    expect(query.update.mock.calls).toEqual([
      [{ isActive: false }],
      [{ expiresAt: date }],
      [{ dateDeleted: date }],
    ]);
  });

  it('should update status and delete many', async () => {
    await repository.updateStatus(ids, true);
    await repository.deleteMany(ids, date);

    expect(query.conditions).toEqual([
      ['id', 'in', ids],
      { dateDeleted: null },
      ['id', 'in', ids],
      { dateDeleted: null },
    ]);
    expect(query.updateAndCount.mock.calls).toEqual([
      [{ isActive: true }],
      [{ dateDeleted: date }],
    ]);
  });

  it('should purge deleted records', async () => {
    query.deleteAndCount.mockResolvedValue(2);

    await expect(repository.purgeDeleted()).resolves.toBe(2);
    expect(query.conditions).toEqual(['dateDeleted.isNotNull']);
  });

  it('should restore one and many', async () => {
    await repository.restoreById('1');
    await repository.restoreMany(ids);

    expect(query.conditions).toEqual([
      { id: '1' },
      'dateDeleted.isNotNull',
      ['id', 'in', ids],
      'dateDeleted.isNotNull',
    ]);
    expect(query.update).toHaveBeenCalledWith({ dateDeleted: null });
    expect(query.updateAndCount).toHaveBeenCalledWith({ dateDeleted: null });
  });

  it('should find expired ids', async () => {
    query.all.mockResolvedValue([{ id: '1' }, { id: '2' }]);

    await expect(repository.findExpiredIds(date, 5)).resolves.toEqual(ids);
    expect(query.limit).toHaveBeenCalledWith(5);
    expect(query.conditions).toEqual([
      { dateDeleted: null },
      ['expiresAt', 'lt', date],
    ]);
  });

  it('should soft delete expired records', async () => {
    await repository.softDeleteExpired(ids, date, NOW);

    expect(query.conditions).toEqual([
      { dateDeleted: null },
      ['expiresAt', 'lt', date],
      ['id', 'in', ids],
    ]);
    expect(query.updateAndCount).toHaveBeenCalledWith({ dateDeleted: NOW });
  });

  it.each([
    [false, 'dateDeleted.isNull'],
    [true, 'dateDeleted.isNotNull'],
  ])('should find codes (deleted: %p)', async (deleted, condition) => {
    query.all.mockResolvedValue([{ code: 'a' }]);

    await expect(repository.findCodesByIds(ids, { deleted })).resolves.toEqual([
      'a',
    ]);
    expect(query.conditions).toEqual([condition, ['id', 'in', ids]]);
  });
});
