import { describe, expect, it } from '@jest/globals';
import { validateEnvironment } from './env.validation.js';

const KEY = 'a'.repeat(64);

const validConfig: Record<string, unknown> = {
  BASE_URL: 'https://sho.rt',
  DATABASE_URL: 'postgresql://user:pass@localhost:5432/db',
  DIRECT_URL: 'postgres://user:pass@localhost:5432/db',
  CURRENT_KEY_VERSION: '1',
  SECRET_KEY_V1: KEY,
  SWAGGER_URL: '/docs',
  SWAGGER_USERNAME: 'admin',
  SWAGGER_PASSWORD: 'password',
  ADMIN_API_KEY: 'api-key',
};

const validate = (overrides: Record<string, unknown> = {}) =>
  validateEnvironment({ ...validConfig, ...overrides });

describe('validateEnvironment', () => {
  it('should return a valid config', () => {
    const config = { ...validConfig };

    expect(validateEnvironment(config)).toBe(config);
  });

  it('should accept all optional values', () => {
    expect(() =>
      validate({
        PORT: '3000',
        URL_EXPIRY_DAYS: '30',
        REDIS_URL: 'rediss://localhost:6379',
        TRUST_PROXY_HOPS: '0',
        URL_SAFETY_CACHE_TTL_SECONDS: '300',
        URL_REDIRECT_CACHE_TTL_SECONDS: '300',
      }),
    ).not.toThrow();
  });

  it('should accept an empty REDIS_URL', () => {
    expect(() => validate({ REDIS_URL: '' })).not.toThrow();
  });

  it.each([
    ['PORT', '0'],
    ['PORT', '65536'],
    ['PORT', 3000],
    ['URL_EXPIRY_DAYS', '366'],
    ['CURRENT_KEY_VERSION', undefined],
    ['CURRENT_KEY_VERSION', '1.5'],
    ['TRUST_PROXY_HOPS', '-1'],
    ['URL_SAFETY_CACHE_TTL_SECONDS', '0'],
    ['URL_REDIRECT_CACHE_TTL_SECONDS', 'abc'],
  ])('should reject %s = %p', (name, value) => {
    expect(() => validate({ [name]: value })).toThrow(
      `${name} must be an integer`,
    );
  });

  it.each([
    undefined,
    '',
    'invalid',
    'ftp://sho.rt',
    'https://user:pass@sho.rt',
    'https://sho.rt?q=1',
    'https://sho.rt#x',
    'https://sho.rt/',
    ' https://sho.rt',
  ])('should reject BASE_URL %p', (value) => {
    expect(() => validate({ BASE_URL: value })).toThrow('BASE_URL');
  });

  it.each(['DATABASE_URL', 'DIRECT_URL'])('should validate %s', (name) => {
    expect(() => validate({ [name]: undefined })).toThrow(
      `${name} is required.`,
    );

    for (const value of [
      'invalid',
      'mysql://localhost/db',
      'postgres://localhost',
    ]) {
      expect(() => validate({ [name]: value })).toThrow(
        `${name} must be a valid PostgreSQL connection URL.`,
      );
    }
  });

  it.each(['SECRET_KEY_V0', 'SECRET_KEY_VX'])(
    'should reject the key name %s',
    (name) => {
      expect(() => validate({ [name]: KEY })).toThrow(
        `${name} is not a valid secret key variable name.`,
      );
    },
  );

  it.each(['short', 'z'.repeat(64), 123])(
    'should reject the secret key %p',
    (value) => {
      expect(() => validate({ SECRET_KEY_V1: value })).toThrow(
        'SECRET_KEY_V1 must be a valid 32-byte hexadecimal key.',
      );
    },
  );

  it('should require the current secret key', () => {
    expect(() => validate({ CURRENT_KEY_VERSION: '2' })).toThrow(
      'SECRET_KEY_V2 is required.',
    );
  });

  it.each([undefined, 'docs', '/', '//docs', '/docs/', '/docs?q=1'])(
    'should reject SWAGGER_URL %p',
    (value) => {
      expect(() => validate({ SWAGGER_URL: value })).toThrow('SWAGGER_URL');
    },
  );

  it.each(['SWAGGER_USERNAME', 'SWAGGER_PASSWORD'])(
    'should require %s',
    (name) => {
      for (const value of [undefined, '   ']) {
        expect(() => validate({ [name]: value })).toThrow(
          'Swagger username and password are required.',
        );
      }
    },
  );

  it.each([undefined, '   '])('should reject ADMIN_API_KEY %p', (value) => {
    expect(() => validate({ ADMIN_API_KEY: value })).toThrow(
      'ADMIN_API_KEY is required.',
    );
  });

  it.each(['   ', 'invalid', 'http://localhost', 'redis://', 123])(
    'should reject REDIS_URL %p',
    (value) => {
      expect(() => validate({ REDIS_URL: value })).toThrow(
        'REDIS_URL must be a valid Redis connection URL.',
      );
    },
  );
});
