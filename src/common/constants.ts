export const MAX_CODE_GENERATION_ATTEMPTS = 3;
export const SHORT_CODE_REGEX = /^[0-9a-zA-Z]{7}$/;
export const DEFAULT_URL_EXPIRY = 30;
export const URL_EXPIRY_GRACE_PERIOD_DAYS = 30;
export const URL_EXPIRY_CLEANUP_LOCK_KEY =
  'locks:url-shortener:expired-url-cleanup';
export const URL_EXPIRY_CLEANUP_LOCK_TTL_MS = 60000;
export const URL_EXPIRY_CLEANUP_BATCH_SIZE = 1000;
export const URL_EXPIRING_SOON_DAYS = 7;
export const URL_EXPIRY_CLEANUP_CRON_KEY = 'expired-url-cleanup';

export const URL_SAFETY_CACHE = {
  versionKey: 'url-safety:rules:version',
  rulesKeyPrefix: 'url-safety:rules:data:',
  channel: 'url-safety:rules-updated',
  lockKey: 'locks:url-safety-cache-refresh',
  lockTtlMs: 30_000,
  ttlSec: 300,
  pollIntervalMs: 30_000,
} as const;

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

export const RATE_LIMITS = {
  public: { ttl: 60_000, limit: 10 },
  admin: { ttl: 60_000, limit: 100 },
  unknownCode: { ttl: 60_000, limit: 20 },
} as const;

export const URL_REDIRECT_CACHE = {
  keyPrefix: 'url-redirect:',
  ttlSec: 300,
} as const;
