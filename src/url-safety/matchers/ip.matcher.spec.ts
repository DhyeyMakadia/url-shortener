import { describe, expect, it } from '@jest/globals';
import type { RestrictionRule } from '../url-safety.types.js';
import {
  findIpMatches,
  ipPolicyMatcher,
  toIpPolicy,
  toIpPolicyEntry,
  type IpPolicyEntry,
} from './ip.matcher.js';

const list = (...values: string[]): IpPolicyEntry<string>[] =>
  values.flatMap((value) => {
    const policy = toIpPolicy(value);
    return policy ? [toIpPolicyEntry(policy, value)] : [];
  });

const matchesIp = (
  submitted: string,
  entries: IpPolicyEntry<string>[],
): boolean => findIpMatches(submitted, entries).length > 0;

const ipRule = (value: string): RestrictionRule => ({
  id: value,
  type: 'IP',
  value,
  category: 'MALWARE',
  action: 'BLOCK',
  source: 'MANUAL',
  priority: 100,
  includeSubdomains: false,
  expiresAt: null,
  groupId: null,
});

describe('toIpPolicy', () => {
  it.each([
    ['192.168.1.10', { address: '192.168.1.10', prefix: 32, family: 'ipv4' }],
    [
      ' 192.168.1.0/24 ',
      { address: '192.168.1.0', prefix: 24, family: 'ipv4' },
    ],
    ['0.0.0.0/0', { address: '0.0.0.0', prefix: 0, family: 'ipv4' }],
    ['::/0', { address: '::', prefix: 0, family: 'ipv6' }],
    [
      '2001:0DB8:0000:0000:0000:0000:0000:0001',
      { address: '2001:db8::1', prefix: 128, family: 'ipv6' },
    ],
    ['2001:db8::/32', { address: '2001:db8::', prefix: 32, family: 'ipv6' }],
    [
      '::ffff:192.168.1.1',
      { address: '::ffff:c0a8:101', prefix: 128, family: 'ipv6' },
    ],
  ])('%s', (value, expected) => {
    expect(toIpPolicy(value)).toEqual(expected);
  });

  it.each([
    ['leading zeros (ambiguous octal)', '192.168.1.010'],
    ['out-of-range octet', '999.999.999.999'],
    ['hex form', '0xC0A8010A'],
    ['IPv4 prefix too large', '192.168.1.0/33'],
    ['IPv6 prefix too large', '2001:db8::/129'],
    ['negative prefix', '10.0.0.0/-1'],
    ['non-numeric prefix', '10.0.0.0/abc'],
    ['empty prefix', '10.0.0.0/'],
    ['extra slash', '10.0.0.0/8/8'],
    ['zone id', 'fe80::1%eth0'],
    ['hostname', 'example.com'],
    ['empty string', ''],
  ])('returns null for %s', (_case, value) => {
    expect(toIpPolicy(value)).toBeNull();
  });
});

describe('findIpMatches', () => {
  it('returns every policy containing the address', () => {
    expect(
      findIpMatches(
        'http://10.1.2.3/',
        list('10.0.0.0/8', '10.1.0.0/16', '10.1.2.3', '10.2.0.0/16'),
      ),
    ).toEqual(['10.0.0.0/8', '10.1.0.0/16', '10.1.2.3']);
  });
});

describe('ipPolicyMatcher', () => {
  it('returns the matching rules', () => {
    const rule = ipRule('10.0.0.0/8');
    const matcher = ipPolicyMatcher([rule, ipRule('192.168.1.1')]);

    expect(matcher.find('http://10.1.2.3/')).toEqual([rule]);
    expect(matcher.invalid).toEqual([]);
  });

  it('reports invalid values', () => {
    const host = ipRule('example.com');
    const prefix = ipRule('10.0.0.0/33');
    const matcher = ipPolicyMatcher([host, prefix, ipRule('10.0.0.1')]);

    expect(matcher.invalid).toEqual([host, prefix]);
  });
});

describe('IP matching', () => {
  describe('exact IPv4', () => {
    const policies = list('192.168.1.10');

    it.each([
      ['192.168.1.10', true],
      ['192.168.1.11', false],
    ])('%s -> %s', (submitted, expected) => {
      expect(matchesIp(submitted, policies)).toBe(expected);
    });
  });

  describe('IPv4 CIDR', () => {
    const policies = list('192.168.1.0/24');

    it.each([
      ['192.168.1.0', true],
      ['192.168.1.1', true],
      ['192.168.1.100', true],
      ['192.168.1.255', true],
      ['192.168.2.1', false],
      ['192.168.0.255', false],
    ])('%s -> %s', (submitted, expected) => {
      expect(matchesIp(submitted, policies)).toBe(expected);
    });

    it('matches a range written with host bits set', () => {
      expect(matchesIp('192.168.1.200', list('192.168.1.5/24'))).toBe(true);
    });
  });

  describe('exact IPv6', () => {
    const policies = list('2001:db8::1');

    it.each([
      ['2001:db8::1', true],
      ['2001:0db8:0000:0000:0000:0000:0000:0001', true],
      ['2001:DB8::1', true],
      ['2001:db8::2', false],
    ])('%s -> %s', (submitted, expected) => {
      expect(matchesIp(submitted, policies)).toBe(expected);
    });
  });

  describe('IPv6 CIDR', () => {
    const policies = list('2001:db8::/32');

    it.each([
      ['2001:db8::1', true],
      ['2001:db8:1234::1', true],
      ['2001:db9::1', false],
    ])('%s -> %s', (submitted, expected) => {
      expect(matchesIp(submitted, policies)).toBe(expected);
    });
  });

  describe('IPv4-mapped IPv6 is the same address', () => {
    it.each([
      ['mapped submission vs IPv4 rule', '::ffff:192.168.1.1', '192.168.1.1'],
      ['hex mapped submission vs IPv4 rule', '::ffff:c0a8:101', '192.168.1.1'],
      ['IPv4 submission vs mapped rule', '192.168.1.1', '::ffff:192.168.1.1'],
      ['mapped submission vs IPv4 range', '::ffff:10.1.2.3', '10.0.0.0/8'],
    ])('%s', (_case, submitted, policy) => {
      expect(matchesIp(submitted, list(policy))).toBe(true);
    });
  });

  describe('URL submissions', () => {
    const policies = list('192.168.1.0/24', '2001:db8::/32');

    it.each([
      ['plain URL', 'http://192.168.1.10/admin', true],
      ['URL with port', 'https://192.168.1.10:8443/', true],
      ['bare host with port', '192.168.1.10:8080', true],
      ['decimal form', 'http://3232235786/', true],
      ['hex form', 'http://0xC0A8010A/', true],
      [
        'octal-looking octet resolves like a browser',
        'http://192.168.1.010/',
        true,
      ],
      ['IPv6 in brackets', 'http://[2001:db8::5]/', true],
      ['mapped IPv6 in brackets', 'http://[::ffff:192.168.1.10]/', true],
      ['IP outside the rules', 'http://8.8.8.8/', false],
      ['hostname, not an IP', 'http://example.com/', false],
      ['non-http scheme', 'ftp://192.168.1.10/', false],
    ])('%s', (_case, submitted, expected) => {
      expect(matchesIp(submitted, policies)).toBe(expected);
    });
  });

  it('checks several policies at once', () => {
    const policies = list('10.0.0.0/8', '203.0.113.7', 'fd00::/8');

    expect(matchesIp('10.200.0.1', policies)).toBe(true);
    expect(matchesIp('203.0.113.7', policies)).toBe(true);
    expect(matchesIp('fd12::1', policies)).toBe(true);
    expect(matchesIp('203.0.113.8', policies)).toBe(false);
  });

  it('never matches with no policies', () => {
    expect(matchesIp('192.168.1.1', list())).toBe(false);
  });

  it.each([
    ['out-of-range IPv4', '999.999.999.999'],
    ['text', 'invalid-ip'],
    ['zone id', 'fe80::1%eth0'],
    ['empty string', ''],
  ])('never matches %s', (_case, submitted) => {
    expect(matchesIp(submitted, list('0.0.0.0/0', '::/0'))).toBe(false);
  });
});
