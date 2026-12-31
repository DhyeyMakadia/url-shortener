import {
  afterEach,
  beforeEach,
  describe,
  expect,
  it,
  jest,
} from '@jest/globals';
import { ForbiddenException, GoneException, Logger } from '@nestjs/common';
import { UrlSafetyService } from './url-safety.service.js';
import { CLS_KEYS, URL_SAFETY_CACHE } from '../common/constants.js';
import { RESTRICTION_WARNING } from './url-safety.constants.js';
import type { RestrictionRule } from './url-safety.types.js';

const mockFn = () => jest.fn<(...args: any[]) => any>();
const flush = () => new Promise((resolve) => setImmediate(resolve));

type LockTask = (signal: AbortSignal) => Promise<void>;

const rule = (
  id: string,
  value: string,
  overrides: Partial<RestrictionRule> = {},
): RestrictionRule => ({
  id,
  type: 'DOMAIN',
  value,
  category: 'PHISHING',
  action: 'BLOCK',
  source: 'MANUAL',
  priority: 100,
  includeSubdomains: true,
  expiresAt: null,
  groupId: null,
  ...overrides,
});

const RULES = [
  rule('block', 'evil.com'),
  rule('warn', 'warn.com', { action: 'WARN' }),
  rule('flag', 'flag.com', { action: 'FLAG' }),
];

describe('UrlSafetyService', () => {
  const repository = { activeRules: mockFn() };
  const cache = { get: mockFn(), set: mockFn() };
  const pubSub = { subscribe: mockFn(), publish: mockFn() };
  const lock = { runExclusive: mockFn() };
  const cls = { get: mockFn(), set: mockFn() };
  const store = new Map<string, string>();

  const createService = (ttl?: string) =>
    new UrlSafetyService(
      repository as never,
      cache as never,
      pubSub,
      lock,
      cls as never,
      { getOrThrow: () => 'https://sho.rt', get: () => ttl } as never,
    );

  const spyLogger = (method: 'log' | 'warn' | 'error') =>
    jest.spyOn(Logger.prototype, method).mockImplementation(() => {});

  let service: UrlSafetyService;
  let log: ReturnType<typeof spyLogger>;
  let warn: ReturnType<typeof spyLogger>;
  let error: ReturnType<typeof spyLogger>;

  beforeEach(() => {
    jest.resetAllMocks();
    store.clear();
    log = spyLogger('log');
    warn = spyLogger('warn');
    error = spyLogger('error');

    repository.activeRules.mockResolvedValue(RULES);
    cache.get.mockImplementation((key: string) => store.get(key) ?? null);
    cache.set.mockImplementation((key: string, value: string) => {
      store.set(key, value);
    });
    lock.runExclusive.mockImplementation(
      async (_key: string, _ttl: number, task: LockTask) => {
        await task(new AbortController().signal);
        return true;
      },
    );
    service = createService('60');
  });

  afterEach(() => {
    jest.restoreAllMocks();
  });

  describe('sync', () => {
    it('should rebuild from the database and publish on startup', async () => {
      await service.onModuleInit();

      const version = store.get(URL_SAFETY_CACHE.versionKey);
      expect(service.evaluate('https://evil.com/').action).toBe('BLOCK');
      expect(cache.set).toHaveBeenCalledWith(
        `${URL_SAFETY_CACHE.rulesKeyPrefix}${version}`,
        expect.any(String),
        60_000,
      );
      expect(pubSub.publish).toHaveBeenCalledWith(
        URL_SAFETY_CACHE.channel,
        version,
      );
    });

    it('should use the default TTL when not configured', async () => {
      await createService().onModuleInit();

      expect(cache.set).toHaveBeenCalledWith(
        URL_SAFETY_CACHE.versionKey,
        expect.any(String),
        URL_SAFETY_CACHE.ttlSec * 1000,
      );
    });

    it('should load cached rules without querying the database', async () => {
      store.set(URL_SAFETY_CACHE.versionKey, 'v1');
      store.set(
        `${URL_SAFETY_CACHE.rulesKeyPrefix}v1`,
        JSON.stringify([
          rule('cached', 'cached.com', {
            expiresAt: new Date('2999-01-01T00:00:00.000Z'),
          }),
        ]),
      );

      await service.onModuleInit();

      expect(service.evaluate('https://cached.com/').action).toBe('BLOCK');
      expect(repository.activeRules).not.toHaveBeenCalled();
    });

    it('should reload only for a new published version', async () => {
      await service.onModuleInit();
      const handler = pubSub.subscribe.mock.calls[0]?.[1] as (
        version: string,
      ) => void;
      cache.get.mockClear();

      handler(store.get(URL_SAFETY_CACHE.versionKey)!);
      await flush();
      expect(cache.get).not.toHaveBeenCalled();

      handler('another-version');
      await flush();
      expect(cache.get).toHaveBeenCalled();
    });

    it('should rebuild after invalidate', async () => {
      await service.onModuleInit();
      repository.activeRules.mockResolvedValue([rule('new', 'new.com')]);

      await service.invalidate();

      expect(service.evaluate('https://new.com/').action).toBe('BLOCK');
    });

    it('should rebuild again when invalidated during a sync', async () => {
      let release!: (rules: RestrictionRule[]) => void;
      repository.activeRules.mockReturnValueOnce(
        new Promise<RestrictionRule[]>((resolve) => {
          release = resolve;
        }),
      );

      const first = service.invalidate();
      await flush();
      const second = service.invalidate();
      release([]);
      await Promise.all([first, second]);

      expect(repository.activeRules).toHaveBeenCalledTimes(2);
      expect(service.evaluate('https://evil.com/').action).toBe('BLOCK');
    });

    it('should use the cache when another instance rebuilds', async () => {
      lock.runExclusive.mockImplementation(() => {
        store.set(URL_SAFETY_CACHE.versionKey, 'v2');
        store.set(
          `${URL_SAFETY_CACHE.rulesKeyPrefix}v2`,
          JSON.stringify(RULES),
        );
        return false;
      });

      await service.poll();

      expect(service.evaluate('https://evil.com/').action).toBe('BLOCK');
      expect(repository.activeRules).not.toHaveBeenCalled();
    });

    it('should fall back to the database when the lock times out', async () => {
      lock.runExclusive.mockResolvedValue(false);

      await service.poll();

      expect(warn).toHaveBeenCalledWith(
        expect.stringContaining('Timed out waiting for the rules lock.'),
      );
      expect(service.evaluate('https://evil.com/').action).toBe('BLOCK');
    }, 10_000);

    it('should not publish when the lock is lost', async () => {
      lock.runExclusive.mockImplementation(
        async (_key: string, _ttl: number, task: LockTask) => {
          await task(AbortSignal.abort());
          return true;
        },
      );

      await service.poll();

      expect(cache.set).not.toHaveBeenCalled();
      expect(pubSub.publish).not.toHaveBeenCalled();
    });

    it('should use the database during an outage and log recovery', async () => {
      cache.get.mockRejectedValueOnce(new Error('down'));
      await service.poll();

      expect(service.evaluate('https://evil.com/').action).toBe('BLOCK');
      expect(warn).toHaveBeenCalledTimes(1);

      await service.poll();

      expect(log).toHaveBeenCalledWith('Shared rules sync recovered.');
    });

    it('should keep current rules when the database also fails', async () => {
      await service.onModuleInit();
      cache.get.mockRejectedValue(new Error('down'));
      repository.activeRules.mockRejectedValue(new Error('db down'));

      await service.poll();

      expect(error).toHaveBeenCalled();
      expect(service.evaluate('https://evil.com/').action).toBe('BLOCK');
    });

    it('should log invalid rules', async () => {
      repository.activeRules.mockResolvedValue([
        rule('bad', 'not-a-url', { type: 'URL' }),
      ]);

      await service.poll();

      expect(warn).toHaveBeenCalledWith('Invalid rule bad: not-a-url');
    });
  });

  describe('enforceUrlSafety', () => {
    beforeEach(async () => {
      await service.onModuleInit();
    });

    it('should allow a safe URL', () => {
      expect(() =>
        service.enforceUrlSafety('https://good.com/', 'SAVE'),
      ).not.toThrow();
      expect(cls.set).not.toHaveBeenCalled();
    });

    it.each([
      ['SAVE', ForbiddenException],
      ['REDIRECT', GoneException],
    ] as const)('should block on %s', (context, exception) => {
      expect(() =>
        service.enforceUrlSafety('https://evil.com/', context),
      ).toThrow(exception);
    });

    it('should append a warning', () => {
      const existing = { code: 'x', message: 'y', category: 'SPAM' };
      cls.get.mockReturnValue([existing]);

      service.enforceUrlSafety('https://warn.com/', 'SAVE');

      expect(cls.set).toHaveBeenCalledWith(CLS_KEYS.WARNINGS, [
        existing,
        {
          code: RESTRICTION_WARNING.Code,
          message: RESTRICTION_WARNING.Message,
          category: 'PHISHING',
        },
      ]);
    });

    it.each([
      ['SAVE', 'saved'],
      ['REDIRECT', 'visited'],
    ] as const)('should log a flagged URL on %s', (context, verb) => {
      service.enforceUrlSafety('https://flag.com/', context);

      expect(warn).toHaveBeenCalledWith(
        expect.stringContaining(`Flagged URL ${verb}`),
      );
    });
  });
});
