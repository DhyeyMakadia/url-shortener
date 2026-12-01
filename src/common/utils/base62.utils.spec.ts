import { describe, expect, it } from '@jest/globals';
import { encodeBase62 } from './base62.utils.js';
import { MAX_SHORT_CODE_VALUE } from '../constants.js';

describe('encodeBase62', () => {
  it('should encode zero as seven zeroes', () => {
    expect(encodeBase62(0n)).toBe('0000000');
  });

  it('should encode values using Base62', () => {
    expect(encodeBase62(61n)).toBe('000000Z');
    expect(encodeBase62(62n)).toBe('0000010');
  });

  it('should always return a seven-character code', () => {
    expect(encodeBase62(1n)).toHaveLength(7);
    expect(encodeBase62(123456n)).toHaveLength(7);
  });

  it('should encode the maximum supported value', () => {
    expect(encodeBase62(MAX_SHORT_CODE_VALUE - 1n)).toBe('ZZZZZZZ');
  });

  it('should throw an error for negative values', () => {
    expect(() => encodeBase62(-1n)).toThrow('Value cannot be negative.');
  });

  it('should throw an error when value exceeds Base62 capacity', () => {
    expect(() => encodeBase62(MAX_SHORT_CODE_VALUE)).toThrow(
      'Value exceeds 7-character Base62 capacity.',
    );
  });
});
