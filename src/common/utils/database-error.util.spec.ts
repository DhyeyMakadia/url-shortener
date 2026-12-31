import { describe, expect, it } from '@jest/globals';
import { isUniqueConstraintViolation } from './database-error.util.js';

const CONSTRAINT = 'Urls_code_key';

describe('isUniqueConstraintViolation', () => {
  it('should return true for a matching unique violation', () => {
    const error = { sqlState: '23505', constraint: CONSTRAINT };

    expect(isUniqueConstraintViolation(error, CONSTRAINT)).toBe(true);
  });

  it('should work with Error instances', () => {
    const error = Object.assign(new Error('duplicate'), {
      sqlState: '23505',
      constraint: CONSTRAINT,
    });

    expect(isUniqueConstraintViolation(error, CONSTRAINT)).toBe(true);
  });

  it.each([
    ['another constraint', { sqlState: '23505', constraint: 'other_key' }],
    ['another sqlState', { sqlState: '23503', constraint: CONSTRAINT }],
    ['missing sqlState', { constraint: CONSTRAINT }],
    ['missing constraint', { sqlState: '23505' }],
    ['null', null],
    ['undefined', undefined],
    ['a string', '23505'],
    ['a number', 23505],
  ])('should return false for %s', (_case, error) => {
    expect(isUniqueConstraintViolation(error, CONSTRAINT)).toBe(false);
  });
});
