import {
  afterEach,
  beforeEach,
  describe,
  expect,
  it,
  jest,
} from '@jest/globals';
import {
  BadRequestException,
  HttpException,
  HttpStatus,
  Logger,
} from '@nestjs/common';
import { HttpExceptionFilter } from './http-exception.filter.js';

describe('HttpExceptionFilter', () => {
  const json = jest.fn<(body: unknown) => void>();
  const status = jest.fn<(code: number) => { json: typeof json }>();
  const host = {
    switchToHttp: () => ({
      getResponse: () => ({ status }),
      getRequest: () => ({ method: 'GET', url: '/test' }),
    }),
  };

  let filter: HttpExceptionFilter;
  let error: ReturnType<typeof spyError>;

  const spyError = () =>
    jest.spyOn(Logger.prototype, 'error').mockImplementation(() => {});

  const run = (exception: unknown) => filter.catch(exception, host as never);

  const expectResponse = (code: number, message: string | string[]) => {
    expect(status).toHaveBeenCalledWith(code);
    expect(json).toHaveBeenCalledWith({
      statusCode: code,
      message,
      timestamp: '2026-01-01T00:00:00.000Z',
    });
  };

  beforeEach(() => {
    jest.resetAllMocks();
    jest.useFakeTimers({ now: new Date('2026-01-01T00:00:00.000Z') });
    status.mockReturnValue({ json });
    error = spyError();
    filter = new HttpExceptionFilter();
  });

  afterEach(() => {
    jest.useRealTimers();
    jest.restoreAllMocks();
  });

  it('should use a string response as the message', () => {
    run(new HttpException('Nope', HttpStatus.FORBIDDEN));

    expectResponse(403, 'Nope');
    expect(error).not.toHaveBeenCalled();
  });

  it('should use the message from an object response', () => {
    run(new BadRequestException('Invalid input'));

    expectResponse(400, 'Invalid input');
  });

  it('should keep an array of string messages', () => {
    run(new BadRequestException(['a', 'b']));

    expectResponse(400, ['a', 'b']);
  });

  it.each([
    ['mixed array', { message: ['a', 1] }],
    ['number message', { message: 1 }],
    ['missing message', { code: 'x' }],
  ])('should use the default message for a %s', (_case, body) => {
    run(new HttpException(body, HttpStatus.BAD_REQUEST));

    expectResponse(400, 'Internal server error');
  });

  it('should log and hide unknown errors', () => {
    const exception = new Error('secret');

    run(exception);

    expectResponse(500, 'Internal server error');
    expect(error).toHaveBeenCalledWith('GET /test - 500', exception.stack);
  });

  it('should log non-error values without a stack', () => {
    run('boom');

    expectResponse(500, 'Internal server error');
    expect(error).toHaveBeenCalledWith('GET /test - 500', undefined);
  });
});
