import { FF1 } from '@noble/ciphers/ff1.js';
import {
  BASE62_ALPHABET,
  BASE62_RADIX,
  SECRET_KEY_HEX_LENGTH,
  SHORT_CODE_LENGTH,
} from '../constants.js';
import { encodeBase62 } from './base62.utils.js';

function getEncryptionKey(secret: string): Uint8Array {
  if (
    secret.length !== SECRET_KEY_HEX_LENGTH ||
    !/^[0-9a-fA-F]+$/.test(secret)
  ) {
    throw new Error(
      `Secret key must be a valid ${SECRET_KEY_HEX_LENGTH}-character hexadecimal key.`,
    );
  }

  return Buffer.from(secret, 'hex');
}

export function encryptCounter(counter: bigint, secret: string): string {
  const base62Value = encodeBase62(counter);
  const key = getEncryptionKey(secret);

  const input = Array.from(base62Value, (character) =>
    BASE62_ALPHABET.indexOf(character),
  );

  const ff1 = FF1(BASE62_RADIX, key);
  const encrypted = ff1.encrypt(input);

  return encrypted.map((digit) => BASE62_ALPHABET[digit]).join('');
}

export function decryptCode(code: string, secret: string): string {
  if (
    code.length !== SHORT_CODE_LENGTH ||
    [...code].some((character) => !BASE62_ALPHABET.includes(character))
  ) {
    throw new Error('Invalid Base62 code.');
  }

  const key = getEncryptionKey(secret);

  const input = Array.from(code, (character) =>
    BASE62_ALPHABET.indexOf(character),
  );

  const ff1 = FF1(BASE62_RADIX, key);
  const decrypted = ff1.decrypt(input);

  return decrypted.map((digit) => BASE62_ALPHABET[digit]).join('');
}
