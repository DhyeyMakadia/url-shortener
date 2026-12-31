import { describe, expect, it } from '@jest/globals';
import type { RestrictionRule } from '../url-safety.types.js';
import {
  domainPolicyMatcher,
  findDomainMatches,
  normalizeDomain,
  toDomainPolicySet as buildDomainPolicySet,
  type DomainPolicySet,
} from './domain.matcher.js';

const toDomainPolicySet = (
  entries: { domain: string; includeSubdomains?: boolean }[],
) =>
  buildDomainPolicySet(
    entries.map((entry) => ({ ...entry, value: entry.domain })),
  );

const matchesDomain = (
  submitted: string,
  policies: DomainPolicySet<string>,
): boolean => findDomainMatches(submitted, policies).length > 0;

const domainRule = (
  value: string,
  includeSubdomains = true,
): RestrictionRule => ({
  id: value,
  type: 'DOMAIN',
  value,
  category: 'PHISHING',
  action: 'BLOCK',
  source: 'MANUAL',
  priority: 100,
  includeSubdomains,
  expiresAt: null,
  groupId: null,
});

describe('normalizeDomain', () => {
  it.each([
    ['example.com', 'example.com'],
    ['  EXAMPLE.COM  ', 'example.com'],
    ['www.example.com', 'example.com'],
    ['example.com.', 'example.com'],
    ['example.com..', 'example.com'],
    ['*.example.com', 'example.com'],
    ['.example.com', 'example.com'],
    ['example.com:8080', 'example.com'],
    ['https://www.Example.com:8443/path?q=1#x', 'example.com'],
    ['bücher.example', 'xn--bcher-kva.example'],
    ['https://user:pass@example.com/', 'example.com'],
  ])('%s -> %s', (value, expected) => {
    expect(normalizeDomain(value)).toBe(expected);
  });

  it.each([
    ['empty string', ''],
    ['whitespace', '   '],
    ['IPv4 address', '203.0.113.5'],
    ['IPv4 in URL', 'http://203.0.113.5/path'],
    ['decimal IPv4 form', 'http://3405803781/'],
    ['IPv6 address', 'http://[2001:db8::1]/'],
    ['non-http scheme', 'ftp://example.com'],
    ['invalid host', 'exa mple.com'],
  ])('returns null for %s', (_case, value) => {
    expect(normalizeDomain(value)).toBeNull();
  });
});

describe('toDomainPolicySet', () => {
  it('splits policies by includeSubdomains', () => {
    const policies = toDomainPolicySet([
      { domain: 'exact.com', includeSubdomains: false },
      { domain: 'wide.com' },
    ]);

    expect([...policies.exact.keys()]).toEqual(['exact.com']);
    expect([...policies.withSubdomains.keys()]).toEqual(['wide.com']);
  });
});

describe('findDomainMatches', () => {
  it('returns every policy covering the host, exact first, then nearest parent', () => {
    const policies = toDomainPolicySet([
      { domain: 'example.com' },
      { domain: 'shop.example.com' },
      { domain: 'a.shop.example.com', includeSubdomains: false },
      { domain: 'other.com' },
    ]);

    expect(findDomainMatches('https://a.shop.example.com/', policies)).toEqual([
      'a.shop.example.com',
      'shop.example.com',
      'example.com',
    ]);
  });

  it('returns several policies for the same domain', () => {
    const policies = buildDomainPolicySet([
      { domain: 'evil.com', value: 'first' },
      { domain: 'EVIL.com.', value: 'second' },
    ]);

    expect(findDomainMatches('evil.com', policies)).toEqual([
      'first',
      'second',
    ]);
  });
});

describe('domainPolicyMatcher', () => {
  it('returns the matching rules', () => {
    const rule = domainRule('evil.com');
    const matcher = domainPolicyMatcher([rule, domainRule('other.com')]);

    expect(matcher.find('https://a.evil.com/')).toEqual([rule]);
    expect(matcher.invalid).toEqual([]);
  });

  it('respects includeSubdomains: false', () => {
    const rule = domainRule('evil.com', false);
    const matcher = domainPolicyMatcher([rule]);

    expect(matcher.find('https://evil.com/')).toEqual([rule]);
    expect(matcher.find('https://a.evil.com/')).toEqual([]);
  });

  it('reports invalid and IP values', () => {
    const empty = domainRule('');
    const ip = domainRule('1.2.3.4');
    const matcher = domainPolicyMatcher([empty, ip, domainRule('evil.com')]);

    expect(matcher.invalid).toEqual([empty, ip]);
  });
});

describe('domain matching', () => {
  describe('with subdomains (default)', () => {
    const policies = toDomainPolicySet([{ domain: 'example.com' }]);

    it.each([
      ['example.com', true],
      ['www.example.com', true],
      ['api.example.com', true],
      ['a.b.c.example.com', true],
      ['EXAMPLE.COM', true],
      ['example.com.', true],
      ['https://api.example.com:8443/login', true],
      ['http://example.com/', true],
      ['example.com.evil.com', false],
      ['notexample.com', false],
      ['example.co', false],
      ['com', false],
    ])('%s -> %s', (submitted, expected) => {
      expect(matchesDomain(submitted, policies)).toBe(expected);
    });
  });

  describe('without subdomains', () => {
    const policies = toDomainPolicySet([
      { domain: 'example.com', includeSubdomains: false },
    ]);

    it.each([
      ['example.com', true],
      ['www.example.com', true],
      ['https://example.com/path', true],
      ['api.example.com', false],
      ['a.b.example.com', false],
    ])('%s -> %s', (submitted, expected) => {
      expect(matchesDomain(submitted, policies)).toBe(expected);
    });
  });

  it('matches an exact subdomain policy without covering its parent', () => {
    const policies = toDomainPolicySet([
      { domain: 'sub.example.com', includeSubdomains: false },
    ]);

    expect(matchesDomain('sub.example.com', policies)).toBe(true);
    expect(matchesDomain('example.com', policies)).toBe(false);
    expect(matchesDomain('deep.sub.example.com', policies)).toBe(false);
  });

  it('matches internationalized domains in either form', () => {
    const policies = toDomainPolicySet([{ domain: 'bücher.example' }]);

    expect(matchesDomain('xn--bcher-kva.example', policies)).toBe(true);
    expect(matchesDomain('https://shop.bücher.example/', policies)).toBe(true);
  });

  it('does not let a look-alike Unicode domain match the real one', () => {
    const policies = toDomainPolicySet([{ domain: 'paypal.com' }]);

    // Cyrillic "а" instead of Latin "a": a different domain, handled by its own rule
    expect(matchesDomain('pаypal.com', policies)).toBe(false);
  });

  it('can block a whole top-level domain', () => {
    const policies = toDomainPolicySet([{ domain: 'zip' }]);

    expect(matchesDomain('https://anything.zip/', policies)).toBe(true);
    expect(matchesDomain('https://zip.example.com/', policies)).toBe(false);
  });

  it('never matches IP addresses, even when they end like a rule', () => {
    const policies = toDomainPolicySet([
      { domain: '3.4' },
      { domain: 'example.com' },
    ]);

    expect(matchesDomain('http://1.2.3.4/', policies)).toBe(false);
  });

  it('checks several policies at once', () => {
    const policies = toDomainPolicySet([
      { domain: 'evil.com' },
      { domain: 'bad.org', includeSubdomains: false },
    ]);

    expect(matchesDomain('x.evil.com', policies)).toBe(true);
    expect(matchesDomain('bad.org', policies)).toBe(true);
    expect(matchesDomain('x.bad.org', policies)).toBe(false);
    expect(matchesDomain('good.com', policies)).toBe(false);
  });

  it('skips invalid policies', () => {
    const policies = toDomainPolicySet([
      { domain: '' },
      { domain: '1.2.3.4' },
      { domain: 'evil.com' },
    ]);

    expect([...policies.withSubdomains.keys()]).toEqual(['evil.com']);
  });

  it('never matches with no policies', () => {
    expect(matchesDomain('example.com', toDomainPolicySet([]))).toBe(false);
  });

  it.each([
    ['empty string', ''],
    ['invalid URL', 'not a url'],
    ['non-http scheme', 'ftp://example.com'],
  ])('never matches %s', (_case, submitted) => {
    expect(
      matchesDomain(submitted, toDomainPolicySet([{ domain: 'example.com' }])),
    ).toBe(false);
  });
});
