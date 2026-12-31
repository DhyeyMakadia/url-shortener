import { describe, expect, it } from '@jest/globals';
import type { RestrictionRule } from './url-safety.types.js';
import { getDefaultRestrictionRules } from './default-restriction-rules.constants.js';
import {
  compileRestrictionRules,
  evaluateRestrictionRules,
} from './restriction.evaluator.js';

const BASE_URL = 'https://sho.rt';

const defaults = getDefaultRestrictionRules(BASE_URL);
const compiled = compileRestrictionRules(defaults);
const evaluate = (url: string) => evaluateRestrictionRules(url, compiled);

/** Expect a block decided by a system rule of the given match type. */
const expectSystemBlock = (url: string, type: RestrictionRule['type']) => {
  const result = evaluate(url);

  expect(result.action).toBe('BLOCK');
  expect(result.policy).toMatchObject({
    type,
    source: 'SYSTEM',
    category: 'ADMINISTRATIVE',
    priority: 1,
  });
};

describe('getDefaultRestrictionRules', () => {
  it('compiles every built-in rule without errors', () => {
    expect(compiled.invalid).toEqual([]);
  });

  it('gives every rule a unique, readable id', () => {
    const ids = defaults.map((rule) => rule.id);

    expect(new Set(ids).size).toBe(ids.length);
    expect(ids).toContain('system:ip:10.0.0.0/8');
    expect(ids).toContain('system:domain:sho.rt');
  });

  describe('private and reserved IP addresses', () => {
    it.each([
      ['loopback', 'http://127.0.0.1/'],
      ['loopback with port', 'http://127.0.0.1:8080/admin'],
      ['loopback, decimal form', 'http://2130706433/'],
      ['loopback, short form', 'http://127.1/'],
      ['private 10/8', 'http://10.20.30.40/'],
      ['private 172.16/12', 'http://172.31.255.1/'],
      ['private 192.168/16', 'http://192.168.1.1/'],
      ['private, hex form', 'http://0xC0A80101/'],
      [
        'cloud metadata (link-local)',
        'http://169.254.169.254/latest/meta-data/',
      ],
      ['carrier-grade NAT', 'http://100.64.0.1/'],
      ['unspecified', 'http://0.0.0.0/'],
      ['IETF protocol assignments', 'http://192.0.0.1/'],
      ['TEST-NET-1', 'http://192.0.2.1/'],
      ['6to4 relay anycast', 'http://192.88.99.1/'],
      ['benchmarking', 'http://198.19.255.1/'],
      ['TEST-NET-2', 'http://198.51.100.1/'],
      ['TEST-NET-3', 'http://203.0.113.1/'],
      ['reserved', 'http://240.0.0.1/'],
      ['broadcast', 'http://255.255.255.255/'],
      ['multicast', 'http://224.0.0.1/'],
      ['IPv6 unspecified', 'http://[::]/'],
      ['IPv6 loopback', 'http://[::1]/'],
      ['IPv6 discard-only', 'http://[100::1]/'],
      ['IPv6 documentation', 'http://[2001:db8::1]/'],
      ['IPv6 unique local', 'http://[fd12:3456::1]/'],
      ['IPv6 link-local', 'http://[fe80::1]/'],
      ['IPv6 multicast', 'http://[ff02::1]/'],
      ['IPv4-mapped private', 'http://[::ffff:192.168.1.1]/'],
    ])('blocks %s', (_case, url) => {
      expectSystemBlock(url, 'IP');
    });

    it.each([
      ['http://8.8.8.8/'],
      ['http://1.1.1.1/'],
      ['http://100.128.0.1/'],
      ['http://172.15.255.255/'],
      ['http://172.32.0.1/'],
      ['http://[2606:4700:4700::1111]/'],
    ])('allows public address %s', (url) => {
      expect(evaluate(url).action).toBe('ALLOW');
    });
  });

  describe('local and reserved names', () => {
    it.each([
      ['http://localhost/'],
      ['http://localhost:3000/api'],
      ['http://printer.local/'],
      ['http://service.internal/'],
      ['http://router.home.arpa/'],
      ['http://anything.test/'],
      ['http://app.example/'],
      ['http://nothing.invalid/'],
    ])('blocks %s', (url) => {
      expectSystemBlock(url, 'DOMAIN');
    });

    it('does not confuse look-alike public names', () => {
      expect(evaluate('https://localhost.com.example.org/').action).toBe(
        'ALLOW',
      );
      expect(evaluate('https://notlocal/').action).toBe('ALLOW');
    });
  });

  describe('other URL shorteners', () => {
    it.each([
      ['https://bit.ly/abc'],
      ['https://www.tinyurl.com/xyz'],
      ['http://t.co/123'],
    ])('blocks %s', (url) => {
      expectSystemBlock(url, 'DOMAIN');
    });
  });

  describe('own short domain', () => {
    it('blocks links to itself', () => {
      expectSystemBlock('https://sho.rt/abc1234', 'DOMAIN');
      expectSystemBlock('http://www.sho.rt/abc1234', 'DOMAIN');
    });

    it('uses an IP rule when the base URL is an IP address', () => {
      const rules = getDefaultRestrictionRules('http://198.51.99.10:3000');
      const result = evaluateRestrictionRules(
        'http://198.51.99.10:3000/abc',
        compileRestrictionRules(rules),
      );

      expect(rules.at(-1)).toMatchObject({
        type: 'IP',
        value: '198.51.99.10',
      });
      expect(result.policy?.id).toBe('system:ip:198.51.99.10');
    });

    it('strips brackets from an IPv6 base URL', () => {
      const rules = getDefaultRestrictionRules('http://[2606:4700::1]:3000');

      expect(rules.at(-1)).toMatchObject({
        type: 'IP',
        value: '2606:4700::1',
      });
    });

    it('throws for an invalid base URL', () => {
      expect(() => getDefaultRestrictionRules('not a url')).toThrow(
        'Invalid short URL base URL',
      );
    });
  });

  it('allows ordinary public URLs', () => {
    expect(evaluate('https://www.wikipedia.org/wiki/URL').action).toBe('ALLOW');
    expect(evaluate('https://github.com/nestjs/nest').action).toBe('ALLOW');
  });

  describe('combined with database rules', () => {
    const adminRule = (
      overrides: Partial<RestrictionRule>,
    ): RestrictionRule => ({
      id: 'admin-1',
      type: 'DOMAIN',
      value: 'evil.com',
      category: 'PHISHING',
      action: 'BLOCK',
      source: 'MANUAL',
      priority: 100,
      includeSubdomains: true,
      expiresAt: null,
      groupId: null,
      ...overrides,
    });

    it('applies both', () => {
      const all = compileRestrictionRules([...defaults, adminRule({})]);

      expect(
        evaluateRestrictionRules('https://evil.com/', all).policy?.id,
      ).toBe('admin-1');
      expect(
        evaluateRestrictionRules('http://10.0.0.1/', all).policy?.source,
      ).toBe('SYSTEM');
      expect(evaluateRestrictionRules('https://good.com/', all).action).toBe(
        'ALLOW',
      );
    });

    it('reports the system rule ahead of an admin BLOCK on the same URL', () => {
      const all = compileRestrictionRules([
        ...defaults,
        adminRule({ value: 'localhost', priority: 50 }),
      ]);
      const result = evaluateRestrictionRules('http://localhost:3000/', all);

      expect(result.policy?.source).toBe('SYSTEM');
      expect(result.matches.map((match) => match.source)).toEqual([
        'SYSTEM',
        'MANUAL',
      ]);
    });

    it('cannot be weakened by an admin WARN or FLAG rule, even at priority 1', () => {
      const all = compileRestrictionRules([
        ...defaults,
        adminRule({ value: 'localhost', action: 'FLAG', priority: 1 }),
      ]);
      const result = evaluateRestrictionRules('http://localhost:3000/', all);

      expect(result.action).toBe('BLOCK');
      expect(result.policy?.source).toBe('SYSTEM');
    });
  });
});
