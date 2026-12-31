import { beforeEach, describe, expect, it, jest } from '@jest/globals';
import { UnauthorizedException } from '@nestjs/common';
import { AdminApiKeyGuard } from './admin-api-key.guard.js';

describe('AdminApiKeyGuard', () => {
  const config = { get: jest.fn<(key: string) => string | undefined>() };
  let guard: AdminApiKeyGuard;

  const activate = (header?: string | string[]) =>
    guard.canActivate({
      switchToHttp: () => ({
        getRequest: () => ({ headers: { 'x-admin-api-key': header } }),
      }),
    } as never);

  beforeEach(() => {
    jest.resetAllMocks();
    config.get.mockReturnValue('secret');
    guard = new AdminApiKeyGuard(config as never);
  });

  it('should allow a valid key', () => {
    expect(activate('secret')).toBe(true);
    expect(config.get).toHaveBeenCalledWith('ADMIN_API_KEY');
  });

  it.each([undefined, '', 'wrong', ['secret']])(
    'should reject the key %p',
    (header) => {
      expect(() => activate(header)).toThrow(UnauthorizedException);
    },
  );

  it('should reject when no key is configured', () => {
    config.get.mockReturnValue(undefined);

    expect(() => activate('secret')).toThrow(UnauthorizedException);
  });
});
