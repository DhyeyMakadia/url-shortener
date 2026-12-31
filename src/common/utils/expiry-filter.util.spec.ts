import { describe, expect, it } from '@jest/globals';
import { getExpiryFilterBoundaries } from './expiry-filter.util.js';
import { URL_EXPIRING_SOON_DAYS } from '../constants.js';
import { addDays } from '../functions.js';

const NOW = new Date('2026-12-14T12:00:00.000Z');

describe('getExpiryFilterBoundaries', () => {
  it('should return the given time and the expiring-soon boundary', () => {
    expect(getExpiryFilterBoundaries(NOW)).toEqual({
      now: NOW,
      expiryWithGrace: addDays(NOW, URL_EXPIRING_SOON_DAYS),
    });
  });

  it('should not mutate the input date', () => {
    const input = new Date(NOW);

    getExpiryFilterBoundaries(input);

    expect(input).toEqual(NOW);
  });

  it('should default to the current time', () => {
    const before = Date.now();
    const { now, expiryWithGrace } = getExpiryFilterBoundaries();
    const after = Date.now();

    expect(now.getTime()).toBeGreaterThanOrEqual(before);
    expect(now.getTime()).toBeLessThanOrEqual(after);
    expect(expiryWithGrace).toEqual(addDays(now, URL_EXPIRING_SOON_DAYS));
  });
});
