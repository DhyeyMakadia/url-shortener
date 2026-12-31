import { describe, expect, it } from '@jest/globals';
import { validate } from 'class-validator';
import { IsRestrictionValue } from './is-restriction-value.validator.js';

class TestDto {
  type?: string;

  @IsRestrictionValue()
  value?: unknown;
}

const check = (type: string | undefined, value: unknown) =>
  validate(Object.assign(new TestDto(), { type, value }));

describe('IsRestrictionValue', () => {
  it.each([
    ['DOMAIN', 'example.com'],
    ['IP', '203.0.113.0/24'],
    ['URL', 'https://example.com/page'],
    ['URL_PREFIX', 'https://example.com/docs'],
    ['RESOURCE', 'https://github.com/owner/repo'],
  ])('should accept a valid %s value', async (type, value) => {
    await expect(check(type, value)).resolves.toEqual([]);
  });

  it.each([
    ['DOMAIN', '1.2.3.4', 'a domain such as example.com'],
    ['IP', 'example.com', 'an IP address or CIDR range such as 203.0.113.0/24'],
    ['URL', 'not-a-url', 'a full http(s) URL'],
    ['URL_PREFIX', 'ftp://example.com', 'a full http(s) URL'],
    ['RESOURCE', 'https://example.com', 'a GitHub or Google Drive link'],
  ])('should reject an invalid %s value', async (type, value, hint) => {
    const [error] = await check(type, value);

    expect(Object.values(error?.constraints ?? {})).toEqual([
      `value must be ${hint} for type ${type}.`,
    ]);
  });

  it.each([123, null, undefined, {}])(
    'should reject the non-string value %j',
    async (value) => {
      await expect(check('DOMAIN', value)).resolves.toHaveLength(1);
    },
  );

  // An invalid type is left to the type field's own validator.
  it.each([undefined, '', 'UNKNOWN', 'toString'])(
    'should skip validation for type %s',
    async (type) => {
      await expect(check(type, 'anything')).resolves.toEqual([]);
    },
  );
});
