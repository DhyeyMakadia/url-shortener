import { beforeEach, describe, expect, it, jest } from '@jest/globals';
import { HttpException, HttpStatus } from '@nestjs/common';
import { firstValueFrom, of, throwError, type Observable } from 'rxjs';
import { UnknownCodeInterceptor } from './unknown-code.interceptor.js';
import { UnknownCodeException } from '../../shortener/unknown-code.exception.js';
import { RATE_LIMITS } from '../constants.js';

const mockFn = () => jest.fn<(...args: any[]) => any>();
const { ttl, limit } = RATE_LIMITS.unknownCode;
const key = 'unknown-code:127.0.0.1';

describe('UnknownCodeInterceptor', () => {
  const throttler = { isBlocked: mockFn(), increment: mockFn() };
  const context = {
    switchToHttp: () => ({ getRequest: () => ({ ip: '127.0.0.1' }) }),
  };
  const handle = jest.fn<() => Observable<unknown>>();

  let interceptor: UnknownCodeInterceptor;

  const run = async () =>
    firstValueFrom(await interceptor.intercept(context as never, { handle }));

  beforeEach(() => {
    jest.resetAllMocks();
    throttler.isBlocked.mockResolvedValue(false);
    throttler.increment.mockResolvedValue({});
    handle.mockReturnValue(of('data'));
    interceptor = new UnknownCodeInterceptor(throttler as never);
  });

  it('should pass through a successful response', async () => {
    await expect(run()).resolves.toBe('data');
    expect(throttler.isBlocked).toHaveBeenCalledWith(key, limit);
    expect(throttler.increment).not.toHaveBeenCalled();
  });

  it('should reject a blocked client', async () => {
    throttler.isBlocked.mockResolvedValue(true);

    const result = run();

    await expect(result).rejects.toThrow(HttpException);
    await expect(result).rejects.toMatchObject({
      status: HttpStatus.TOO_MANY_REQUESTS,
    });
    expect(handle).not.toHaveBeenCalled();
  });

  it('should count unknown codes and rethrow', async () => {
    const exception = Object.create(
      UnknownCodeException.prototype,
    ) as UnknownCodeException;
    handle.mockReturnValue(throwError(() => exception));

    await expect(run()).rejects.toBe(exception);
    expect(throttler.increment).toHaveBeenCalledWith(
      key,
      ttl,
      limit,
      ttl,
      'unknown-code',
    );
  });

  it('should rethrow other errors without counting', async () => {
    const exception = new Error('failed');
    handle.mockReturnValue(throwError(() => exception));

    await expect(run()).rejects.toBe(exception);
    expect(throttler.increment).not.toHaveBeenCalled();
  });
});
