import { describe, expect, it } from '@jest/globals';
import { decryptCode, encryptCounter } from './secret-code.util.js';
import { encodeBase62 } from './base62.utils.js';
import {
  MAX_SHORT_CODE_VALUE,
  SECRET_KEY_HEX_LENGTH,
  SHORT_CODE_LENGTH,
} from '../constants.js';

const SECRET = 'a'.repeat(SECRET_KEY_HEX_LENGTH);
const OTHER_SECRET = 'b'.repeat(SECRET_KEY_HEX_LENGTH);

const INVALID_SECRETS = [
  ['empty', ''],
  ['too short', 'a'.repeat(SECRET_KEY_HEX_LENGTH - 1)],
  ['too long', 'a'.repeat(SECRET_KEY_HEX_LENGTH + 1)],
  ['non-hex', 'g'.repeat(SECRET_KEY_HEX_LENGTH)],
] as const;

describe('encryptCounter', () => {
  it('should return a Base62 code of the expected length', () => {
    const code = encryptCounter(1n, SECRET);

    expect(code).toHaveLength(SHORT_CODE_LENGTH);
    expect(code).toMatch(/^[0-9a-zA-Z]+$/);
  });

  it('should be deterministic', () => {
    expect(encryptCounter(123n, SECRET)).toBe(encryptCounter(123n, SECRET));
  });

  it('should produce unique codes for different counters', () => {
    const codes = Array.from({ length: 100 }, (_, i) =>
      encryptCounter(BigInt(i), SECRET),
    );

    expect(new Set(codes).size).toBe(codes.length);
  });

  it('should produce a different code for a different secret', () => {
    expect(encryptCounter(123n, SECRET)).not.toBe(
      encryptCounter(123n, OTHER_SECRET),
    );
  });

  it('should accept an uppercase hex secret', () => {
    expect(encryptCounter(1n, SECRET.toUpperCase())).toBe(
      encryptCounter(1n, SECRET),
    );
  });

  it.each(INVALID_SECRETS)('should reject a %s secret', (_case, secret) => {
    expect(() => encryptCounter(1n, secret)).toThrow(
      'Secret key must be a valid',
    );
  });

  it('should reject out-of-range counters', () => {
    expect(() => encryptCounter(-1n, SECRET)).toThrow(
      'Value cannot be negative.',
    );
    expect(() => encryptCounter(MAX_SHORT_CODE_VALUE, SECRET)).toThrow(
      'Base62 capacity',
    );
  });
});

describe('decryptCode', () => {
  it.each([0n, 1n, 123456n, MAX_SHORT_CODE_VALUE - 1n])(
    'should reverse encryption of %s',
    (counter) => {
      expect(decryptCode(encryptCounter(counter, SECRET), SECRET)).toBe(
        encodeBase62(counter),
      );
    },
  );

  it.each([
    ['empty', ''],
    ['too short', 'a'.repeat(SHORT_CODE_LENGTH - 1)],
    ['too long', 'a'.repeat(SHORT_CODE_LENGTH + 1)],
    ['non-Base62', '-'.repeat(SHORT_CODE_LENGTH)],
  ])('should reject a %s code', (_case, code) => {
    expect(() => decryptCode(code, SECRET)).toThrow('Invalid Base62 code.');
  });

  it.each(INVALID_SECRETS)('should reject a %s secret', (_case, secret) => {
    expect(() => decryptCode('0000000', secret)).toThrow(
      'Secret key must be a valid',
    );
  });
});
