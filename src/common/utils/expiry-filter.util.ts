import { URL_EXPIRING_SOON_DAYS } from '../constants.js';
import { addDays } from '../functions.js';

export function getExpiryFilterBoundaries(now = new Date()) {
  return {
    now,
    expiryWithGrace: addDays(now, URL_EXPIRING_SOON_DAYS),
  };
}
