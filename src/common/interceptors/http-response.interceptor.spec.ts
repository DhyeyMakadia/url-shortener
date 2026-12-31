import {
  afterEach,
  beforeEach,
  describe,
  expect,
  it,
  jest,
} from '@jest/globals';
import { StreamableFile } from '@nestjs/common';
import { firstValueFrom, of } from 'rxjs';
import { HttpResponseInterceptor } from './http-response.interceptor.js';
import {
  RESPONSE_MESSAGE,
  SKIP_RESPONSE_WRAP,
} from '../decorators/http-response.decorators.js';
import { CLS_KEYS } from '../constants.js';

const mockFn = () => jest.fn<(...args: any[]) => any>();
const timestamp = '2026-01-01T00:00:00.000Z';

describe('HttpResponseInterceptor', () => {
  const reflector = { getAllAndOverride: mockFn() };
  const cls = { get: mockFn() };
  const metadata = new Map<unknown, unknown>();

  let interceptor: HttpResponseInterceptor;

  const run = (data: unknown, type = 'http') => {
    const context = {
      getType: () => type,
      getHandler: () => 'handler',
      getClass: () => 'class',
      switchToHttp: () => ({ getResponse: () => ({ statusCode: 201 }) }),
    };
    return firstValueFrom(
      interceptor.intercept(context as never, { handle: () => of(data) }),
    );
  };

  beforeEach(() => {
    jest.resetAllMocks();
    jest.useFakeTimers({ now: new Date(timestamp) });
    metadata.clear();
    reflector.getAllAndOverride.mockImplementation((key: unknown) =>
      metadata.get(key),
    );
    interceptor = new HttpResponseInterceptor(reflector as never, cls as never);
  });

  afterEach(() => {
    jest.useRealTimers();
  });

  it('should not wrap non-HTTP responses', async () => {
    await expect(run('data', 'rpc')).resolves.toBe('data');
  });

  it('should not wrap when skipped', async () => {
    metadata.set(SKIP_RESPONSE_WRAP, true);

    await expect(run('data')).resolves.toBe('data');
  });

  it('should wrap data with the default message', async () => {
    await expect(run({ id: 1 })).resolves.toEqual({
      statusCode: 201,
      message: 'Success',
      data: { id: 1 },
      timestamp,
    });
  });

  it('should use a custom message and null data', async () => {
    metadata.set(RESPONSE_MESSAGE, 'Created');

    await expect(run(undefined)).resolves.toEqual({
      statusCode: 201,
      message: 'Created',
      data: null,
      timestamp,
    });
  });

  it('should include warnings', async () => {
    const warnings = [{ code: 'x', message: 'y', category: 'SPAM' }];
    cls.get.mockReturnValue(warnings);

    await expect(run('data')).resolves.toMatchObject({ warnings });
    expect(cls.get).toHaveBeenCalledWith(CLS_KEYS.WARNINGS);
  });

  it('should return files unwrapped', async () => {
    const file = new StreamableFile(Buffer.from('x'));

    await expect(run(file)).resolves.toBe(file);
  });
});
