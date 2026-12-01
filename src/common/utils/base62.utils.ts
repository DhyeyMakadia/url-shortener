import {
  BASE62_ALPHABET,
  BASE62_RADIX,
  MAX_SHORT_CODE_VALUE,
  SHORT_CODE_LENGTH,
} from '../constants.js';

export function encodeBase62(value: bigint): string {
  if (value < 0n) {
    throw new Error('Value cannot be negative.');
  }

  if (value >= MAX_SHORT_CODE_VALUE) {
    throw new Error(
      `Value exceeds ${SHORT_CODE_LENGTH}-character Base62 capacity.`,
    );
  }

  let result = '';

  do {
    const remainder = Number(value % BigInt(BASE62_RADIX));
    result = BASE62_ALPHABET[remainder] + result;
    value /= BigInt(BASE62_RADIX);
  } while (value > 0n);

  return result.padStart(SHORT_CODE_LENGTH, '0');
}
