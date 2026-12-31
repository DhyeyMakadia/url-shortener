import { describe, expect, it } from '@jest/globals';
import type { RestrictionRule } from './url-safety.types.js';
import {
  compileRestrictionRules,
  evaluateRestrictionRules,
  isValidRuleValue,
} from './restriction.evaluator.js';

const NOW = new Date('2026-12-14T12:00:00Z');
const DRIVE_ID = '1AbCdEfGhIjKlMnOp';

const rule = (
  id: string,
  type: RestrictionRule['type'],
  value: string,
  overrides: Partial<RestrictionRule> = {},
): RestrictionRule => ({
  id,
  type,
  value,
  category: 'PHISHING',
  action: 'BLOCK',
  source: 'MANUAL',
  priority: 100,
  includeSubdomains: true,
  expiresAt: null,
  groupId: null,
  ...overrides,
});

const evaluateWith = (url: string, rules: RestrictionRule[], now = NOW) =>
  evaluateRestrictionRules(url, compileRestrictionRules(rules, now), now);

const winnerId = (url: string, rules: RestrictionRule[], now = NOW) =>
  evaluateWith(url, rules, now).policy?.id ?? null;

describe('isValidRuleValue', () => {
  it.each([
    ['DOMAIN', 'evil.com'],
    ['IP', '10.0.0.0/8'],
    ['RESOURCE', 'https://github.com/owner/repo'],
    ['URL', 'https://example.com/page'],
    ['URL_PREFIX', 'https://example.com/section'],
  ] as const)('accepts %s value %s', (type, value) => {
    expect(isValidRuleValue(type, value)).toBe(true);
  });

  it.each([
    ['DOMAIN', '1.2.3.4'],
    ['IP', '10.0.0.0/33'],
    ['RESOURCE', 'https://example.com/x'],
    ['URL', 'not-a-url'],
    ['URL_PREFIX', 'ftp://example.com/x'],
  ] as const)('rejects %s value %s', (type, value) => {
    expect(isValidRuleValue(type, value)).toBe(false);
  });
});

describe('compileRestrictionRules', () => {
  it('reports unparsable values, bad priorities and unknown types instead of throwing', () => {
    const bad = [
      rule('domain-ip', 'DOMAIN', '1.2.3.4'),
      rule('ip-range', 'IP', '10.0.0.0/33'),
      rule('resource', 'RESOURCE', 'https://example.com/not-a-resource'),
      rule('url', 'URL', 'not-a-url'),
      rule('prefix', 'URL_PREFIX', 'ftp://example.com/x'),
      rule('priority-0', 'DOMAIN', 'a.com', { priority: 0 }),
      rule('priority-1001', 'DOMAIN', 'b.com', { priority: 1001 }),
      rule('priority-float', 'DOMAIN', 'c.com', { priority: 1.5 }),
      rule('unknown', 'UNKNOWN' as RestrictionRule['type'], 'x'),
    ];
    const compiled = compileRestrictionRules(
      [...bad, rule('ok', 'DOMAIN', 'ok.com')],
      NOW,
    );

    const ids = (rules: RestrictionRule[]) => rules.map((r) => r.id).sort();

    expect(ids(compiled.invalid)).toEqual(ids(bad));
    expect(
      evaluateRestrictionRules('https://ok.com/', compiled, NOW).policy?.id,
    ).toBe('ok');
  });

  it.each([1, 1000])('accepts boundary priority %s', (priority) => {
    const compiled = compileRestrictionRules(
      [rule('edge', 'DOMAIN', 'edge.com', { priority })],
      NOW,
    );

    expect(compiled.invalid).toEqual([]);
  });

  it('leaves out rules that have already expired, without reporting them', () => {
    const compiled = compileRestrictionRules(
      [
        rule('old', 'DOMAIN', 'old.com', {
          expiresAt: new Date('2026-12-01T00:00:00Z'),
        }),
      ],
      NOW,
    );

    expect(compiled.invalid).toEqual([]);
    expect(
      evaluateRestrictionRules('https://old.com/', compiled, NOW).action,
    ).toBe('ALLOW');
  });
});

describe('evaluateRestrictionRules', () => {
  describe('unsafe URLs are blocked before any policy', () => {
    it.each([
      ['invalid URL', 'not-a-url', 'INVALID_URL'],
      ['empty string', '', 'INVALID_URL'],
      ['non-http scheme', 'ftp://example.com/file', 'INVALID_URL'],
      ['javascript scheme', 'javascript:alert(1)', 'INVALID_URL'],
      [
        'credentials disguising the host',
        'https://google.com@good.com/',
        'EMBEDDED_CREDENTIALS',
      ],
      [
        'username and password',
        'https://user:pass@good.com/',
        'EMBEDDED_CREDENTIALS',
      ],
    ])('%s', (_case, url, reason) => {
      expect(evaluateWith(url, [])).toEqual({
        action: 'BLOCK',
        reason,
        policy: null,
        matches: [],
      });
    });
  });

  describe('each match type', () => {
    const rules = [
      rule('domain', 'DOMAIN', 'evil.com'),
      rule('domain-exact', 'DOMAIN', 'exact-only.org', {
        includeSubdomains: false,
      }),
      rule('ip', 'IP', '45.33.0.0/16'),
      rule('repo', 'RESOURCE', 'https://github.com/bad-owner/bad-repo'),
      rule(
        'drive',
        'RESOURCE',
        `https://drive.google.com/file/d/${DRIVE_ID}/view`,
      ),
      rule('page', 'URL', 'https://example.com/one/page'),
      rule('section', 'URL_PREFIX', 'https://example.com/blocked'),
      rule('ip-path', 'URL_PREFIX', 'http://45.79.1.7/phish'),
    ];

    it.each([
      ['https://evil.com/', 'domain'],
      ['https://login.evil.com/account', 'domain'],
      ['https://exact-only.org/', 'domain-exact'],
      ['http://45.33.10.20/', 'ip'],
      ['http://[::ffff:45.33.10.20]/', 'ip'],
      [
        'https://raw.githubusercontent.com/bad-owner/bad-repo/main/x.sh',
        'repo',
      ],
      [`https://docs.google.com/uc?id=${DRIVE_ID}`, 'drive'],
      ['https://www.example.com/one/page?utm_source=mail', 'page'],
      ['http://example.com/blocked/deeper/path', 'section'],
      ['http://45.79.1.7/phish/kit', 'ip-path'],
    ])('%s -> %s', (url, id) => {
      expect(winnerId(url, rules)).toBe(id);
    });

    it.each([
      ['https://notevil.com/'],
      ['https://api.exact-only.org/'],
      ['http://45.34.0.1/'],
      ['https://github.com/bad-owner/other-repo'],
      ['https://example.com/one/page/child'],
      ['https://example.com/blocked-but-not-really'],
      ['http://45.79.1.7/safe'],
    ])('allows %s', (url) => {
      expect(evaluateWith(url, rules)).toEqual({
        action: 'ALLOW',
        reason: null,
        policy: null,
        matches: [],
      });
    });

    it('never applies domain rules to IP hosts', () => {
      expect(
        evaluateWith('http://45.33.10.5/', [rule('d', 'DOMAIN', '33.10.5')])
          .action,
      ).toBe('ALLOW');
    });
  });

  describe('choosing between several matching policies', () => {
    it('BLOCK wins over WARN and FLAG, whatever their priorities', () => {
      const rules = [
        rule('flag', 'URL', 'https://evil.com/docs/page', {
          priority: 1,
          action: 'FLAG',
        }),
        rule('warn', 'URL_PREFIX', 'https://evil.com/docs', {
          priority: 10,
          action: 'WARN',
        }),
        rule('block', 'DOMAIN', 'evil.com', {
          priority: 1000,
          action: 'BLOCK',
        }),
      ];
      const result = evaluateWith('https://evil.com/docs/page', rules);

      expect(result.action).toBe('BLOCK');
      expect(result.matches.map((match) => match.id)).toEqual([
        'block',
        'warn',
        'flag',
      ]);
      expect(result.reason).toBe('POLICY_VIOLATION');
    });

    it('WARN wins over FLAG, whatever their priorities', () => {
      const rules = [
        rule('flag', 'URL_PREFIX', 'https://evil.com/docs', {
          priority: 1,
          action: 'FLAG',
        }),
        rule('warn', 'DOMAIN', 'evil.com', { priority: 900, action: 'WARN' }),
      ];

      expect(evaluateWith('https://evil.com/docs/x', rules)).toMatchObject({
        action: 'WARN',
        policy: { id: 'warn' },
      });
    });

    it('picks the lowest priority number among rules with the same action', () => {
      const rules = [
        rule('domain-200', 'DOMAIN', 'evil.com', { priority: 200 }),
        rule('prefix-50', 'URL_PREFIX', 'https://evil.com/x', { priority: 50 }),
        rule('page-100', 'URL', 'https://evil.com/x/y', { priority: 100 }),
      ];

      expect(winnerId('https://evil.com/x/y', rules)).toBe('prefix-50');
    });

    it('applies priority within each action when listing matches', () => {
      const rules = [
        rule('warn-20', 'DOMAIN', 'evil.com', { action: 'WARN', priority: 20 }),
        rule('block-300', 'URL_PREFIX', 'https://evil.com/a', {
          priority: 300,
        }),
        rule('warn-5', 'URL', 'https://evil.com/a', {
          action: 'WARN',
          priority: 5,
        }),
        rule('block-30', 'DOMAIN', 'evil.com', { priority: 30 }),
      ];

      expect(
        evaluateWith('https://evil.com/a', rules).matches.map(
          (match) => match.id,
        ),
      ).toEqual(['block-30', 'block-300', 'warn-5', 'warn-20']);
    });

    it('breaks a tie on action and priority with the narrower rule', () => {
      const url = 'https://github.com/owner/repo';
      const rules = [
        rule('domain', 'DOMAIN', 'github.com'),
        rule('prefix', 'URL_PREFIX', url),
        rule('resource', 'RESOURCE', url),
        rule('page', 'URL', url),
      ];

      expect(evaluateWith(url, rules).matches.map((match) => match.id)).toEqual(
        ['page', 'resource', 'prefix', 'domain'],
      );
    });

    it('is deterministic on a full tie', () => {
      const rules = [
        rule('b', 'DOMAIN', 'evil.com'),
        rule('a', 'DOMAIN', 'evil.com'),
      ];

      expect(winnerId('https://evil.com/', rules)).toBe('a');
    });

    it('returns ALLOW when nothing matches', () => {
      expect(
        evaluateWith('https://good.com/', [rule('x', 'DOMAIN', 'evil.com')]),
      ).toEqual({
        action: 'ALLOW',
        reason: null,
        policy: null,
        matches: [],
      });
    });
  });

  describe('expiry', () => {
    const expiresAt = new Date('2026-12-14T13:00:00Z');
    const rules = [rule('temporary', 'DOMAIN', 'evil.com', { expiresAt })];

    it('matches before the expiry time', () => {
      expect(
        winnerId('https://evil.com/', rules, new Date('2026-12-14T12:59:59Z')),
      ).toBe('temporary');
    });

    it('stops matching at the expiry time without recompiling', () => {
      const compiled = compileRestrictionRules(rules, NOW);

      expect(
        evaluateRestrictionRules('https://evil.com/', compiled, NOW).action,
      ).toBe('BLOCK');
      expect(
        evaluateRestrictionRules('https://evil.com/', compiled, expiresAt)
          .action,
      ).toBe('ALLOW');
    });

    it('falls back to the next live policy when the winner expires', () => {
      const compiled = compileRestrictionRules(
        [...rules, rule('permanent', 'DOMAIN', 'evil.com', { action: 'FLAG' })],
        NOW,
      );
      const later = new Date('2026-12-15T00:00:00Z');

      expect(
        evaluateRestrictionRules('https://evil.com/', compiled, later),
      ).toMatchObject({
        action: 'FLAG',
        policy: { id: 'permanent' },
      });
    });
  });

  it('reports the whole winning rule, for acting and logging', () => {
    const result = evaluateWith('https://evil.com/', [
      rule('p1', 'DOMAIN', 'evil.com', {
        category: 'MALWARE',
        action: 'WARN',
        groupId: 'campaign-7',
        priority: 3,
      }),
    ]);

    expect(result.policy).toEqual({
      id: 'p1',
      type: 'DOMAIN',
      value: 'evil.com',
      category: 'MALWARE',
      action: 'WARN',
      source: 'MANUAL',
      priority: 3,
      includeSubdomains: true,
      expiresAt: null,
      groupId: 'campaign-7',
    });
  });

  it('sends each rule only to the matcher for its type', () => {
    // A DOMAIN rule whose value looks like a URL prefix must not act as a prefix rule.
    const rules = [rule('domain', 'DOMAIN', 'https://example.com/blocked')];

    expect(winnerId('https://example.com/other', rules)).toBe('domain');
    expect(winnerId('https://elsewhere.com/blocked', rules)).toBeNull();
  });

  it('allows every valid URL when there are no policies', () => {
    expect(evaluateWith('https://example.com/', [])).toEqual({
      action: 'ALLOW',
      reason: null,
      policy: null,
      matches: [],
    });
  });
});
