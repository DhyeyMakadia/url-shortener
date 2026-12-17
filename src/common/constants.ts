export const MAX_CODE_GENERATION_ATTEMPTS = 3;
export const SHORT_CODE_REGEX = /^[0-9a-zA-Z]{7}$/;
export const DEFAULT_URL_EXPIRY = 30;
export const URL_EXPIRY_GRACE_PERIOD_DAYS = 30;
export const URL_EXPIRY_CLEANUP_LOCK_TTL_MS = 60000;
export const URL_EXPIRING_SOON_DAYS = 7;

// FRAGILE: DO NOT CHANGE
export const BASE62_ALPHABET =
  '0123456789abcdefghijklmnopqrstuvwxyzABCDEFGHIJKLMNOPQRSTUVWXYZ';

export const BASE62_RADIX = 62;
export const SHORT_CODE_LENGTH = 7;

export const MAX_SHORT_CODE_VALUE =
  BigInt(BASE62_RADIX) ** BigInt(SHORT_CODE_LENGTH);

export const SECRET_KEY_BYTE_LENGTH = 32;
export const SECRET_KEY_HEX_LENGTH = SECRET_KEY_BYTE_LENGTH * 2;

export const CLS_KEYS = {
  WARNINGS: 'warnings',
};
