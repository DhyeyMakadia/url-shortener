import { describe, expect, it } from '@jest/globals';
import { BadRequestException } from '@nestjs/common';
import { buildDateRange } from './date-range.util.js';

describe('buildDateRange', () => {
  it('should cover the full days in UTC', () => {
    expect(buildDateRange('2026-12-01', '2026-12-31')).toEqual({
      from: new Date('2026-12-01T00:00:00.000Z'),
      to: new Date('2026-12-31T23:59:59.999Z'),
    });
  });

  it('should allow the same start and end date', () => {
    expect(buildDateRange('2026-12-01', '2026-12-01')).toEqual({
      from: new Date('2026-12-01T00:00:00.000Z'),
      to: new Date('2026-12-01T23:59:59.999Z'),
    });
  });

  it('should support only a start date', () => {
    expect(buildDateRange('2026-12-01')).toEqual({
      from: new Date('2026-12-01T00:00:00.000Z'),
      to: undefined,
    });
  });

  it('should support only an end date', () => {
    expect(buildDateRange(undefined, '2026-12-31')).toEqual({
      from: undefined,
      to: new Date('2026-12-31T23:59:59.999Z'),
    });
  });

  it('should return an empty range without dates', () => {
    expect(buildDateRange()).toEqual({ from: undefined, to: undefined });
  });

  it('should throw when the start date is after the end date', () => {
    expect(() => buildDateRange('2026-12-31', '2026-12-01')).toThrow(
      BadRequestException,
    );
    expect(() => buildDateRange('2026-12-31', '2026-12-01')).toThrow(
      'Date start date must not be after end date.',
    );
  });

  it('should use the field name in the error message', () => {
    expect(() =>
      buildDateRange('2026-12-31', '2026-12-01', 'Expiry date'),
    ).toThrow('Expiry date start date must not be after end date.');
  });
});
