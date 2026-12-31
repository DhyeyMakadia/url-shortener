import { describe, expect, it } from '@jest/globals';
import type { RestrictionRule } from '../url-safety.types.js';
import {
  findUrlPrefixMatches,
  groupUrlRulesByHost,
  toUrlPrefixPolicy,
  urlPrefixPolicyMatcher,
  type UrlPolicyEntry,
} from './url-prefix.matcher.js';

const policies = (...urls: string[]): UrlPolicyEntry<string>[] =>
  urls.flatMap((url) => {
    const policy = toUrlPrefixPolicy(url);
    return policy ? [{ ...policy, value: url }] : [];
  });

const matchesUrlPrefix = (
  submitted: string,
  entries: UrlPolicyEntry<string>[],
): boolean => findUrlPrefixMatches(submitted, entries).length > 0;

const prefixRule = (value: string): RestrictionRule => ({
  id: value,
  type: 'URL_PREFIX',
  value,
  category: 'MALWARE',
  action: 'BLOCK',
  source: 'MANUAL',
  priority: 100,
  includeSubdomains: false,
  expiresAt: null,
  groupId: null,
});

describe('toUrlPrefixPolicy', () => {
  it('parses host, path segments and query', () => {
    const policy = toUrlPrefixPolicy(
      'https://WWW.Example.com.:8443//a//b/?x=1&y=2#frag',
    );

    expect(policy?.host).toBe('example.com');
    expect(policy?.segments).toEqual(['a', 'b']);
    expect([...(policy?.params ?? [])]).toEqual([
      ['x', '1'],
      ['y', '2'],
    ]);
  });

  it.each([
    ['not a URL', 'not-a-url'],
    ['empty string', ''],
    ['non-http scheme', 'ftp://example.com/blocked'],
    ['javascript scheme', 'javascript:alert(1)'],
  ])('returns null for %s', (_case, value) => {
    expect(toUrlPrefixPolicy(value)).toBeNull();
  });
});

describe('findUrlPrefixMatches', () => {
  it('returns every policy the URL falls under', () => {
    const root = 'https://example.com/';
    const section = 'https://example.com/blocked';
    const deeper = 'https://example.com/blocked/file';
    const sibling = 'https://example.com/other';

    expect(
      findUrlPrefixMatches(
        'https://example.com/blocked/file/1',
        policies(root, section, deeper, sibling),
      ),
    ).toEqual([root, section, deeper]);
  });
});

describe('groupUrlRulesByHost', () => {
  it('groups rules by normalized host and reports invalid ones', () => {
    const first = prefixRule('https://www.Example.com/a');
    const second = prefixRule('http://example.com./b');
    const other = prefixRule('https://other.com/');
    const bad = prefixRule('not-a-url');

    const { byHost, invalid } = groupUrlRulesByHost([
      first,
      second,
      other,
      bad,
    ]);

    expect([...byHost.keys()]).toEqual(['example.com', 'other.com']);
    expect(byHost.get('example.com')?.map((entry) => entry.value)).toEqual([
      first,
      second,
    ]);
    expect(invalid).toEqual([bad]);
  });
});

describe('urlPrefixPolicyMatcher', () => {
  const rule = prefixRule('https://example.com/blocked');
  const matcher = urlPrefixPolicyMatcher([rule]);

  it('returns the matching rules', () => {
    expect(matcher.find('https://www.example.com/blocked/x')).toEqual([rule]);
    expect(matcher.invalid).toEqual([]);
  });

  it.each([
    ['unknown host', 'https://other.com/blocked'],
    ['invalid URL', 'not-a-url'],
  ])('returns no matches for %s', (_case, url) => {
    expect(matcher.find(url)).toEqual([]);
  });
});

describe('URL prefix matching', () => {
  describe('path prefix', () => {
    const policy = policies('https://example.com/blocked');

    it.each([
      ['https://example.com/blocked', true],
      ['https://example.com/blocked/', true],
      ['https://example.com/blocked/file', true],
      ['https://example.com/blocked/file/123', true],
      ['https://example.com/blocked?any=query', true],
      ['https://example.com/blocked/file#section', true],
      ['https://example.com/blocked-content', false],
      ['https://example.com/blockedfile', false],
      ['https://example.com/other', false],
      ['https://example.com/', false],
    ])('%s -> %s', (submitted, expected) => {
      expect(matchesUrlPrefix(submitted, policy)).toBe(expected);
    });
  });

  describe('bypass attempts', () => {
    const policy = policies('https://example.com/blocked');

    it.each([
      ['other scheme', 'http://example.com/blocked'],
      ['www prefix', 'https://www.example.com/blocked'],
      ['uppercase host', 'https://EXAMPLE.com/blocked'],
      ['trailing dot in host', 'https://example.com./blocked'],
      ['explicit port', 'https://example.com:443/blocked'],
      ['non-default port', 'https://example.com:8443/blocked'],
      ['repeated slashes', 'https://example.com//blocked//file'],
      ['dot segments', 'https://example.com/other/../blocked'],
      ['escaped plain characters', 'https://example.com/%62locked/file'],
      ['different path case', 'https://example.com/Blocked/File'],
      ['escaped uppercase character', 'https://example.com/%42LOCKED'],
      ['credentials', 'https://user:pass@example.com/blocked'],
      ['surrounding whitespace', '  https://example.com/blocked  '],
    ])('still matches with %s', (_case, submitted) => {
      expect(matchesUrlPrefix(submitted, policy)).toBe(true);
    });

    it('treats escaped and unescaped reserved characters consistently', () => {
      const encoded = policies('https://example.com/a%2fb');

      expect(matchesUrlPrefix('https://example.com/a%2Fb/c', encoded)).toBe(
        true,
      );
      expect(matchesUrlPrefix('https://example.com/a/b', encoded)).toBe(false);
    });
  });

  describe('host boundaries', () => {
    const policy = policies('https://example.com/blocked');

    it.each([
      ['subdomain', 'https://sub.example.com/blocked'],
      ['look-alike host', 'https://example.com.evil.com/blocked'],
      ['other domain with same path', 'https://example.org/blocked'],
    ])('does not match %s', (_case, submitted) => {
      expect(matchesUrlPrefix(submitted, policy)).toBe(false);
    });
  });

  describe('query parameters in the policy', () => {
    const policy = policies('https://example.com/view?file=abc&mode=raw');

    it.each([
      ['https://example.com/view?file=abc&mode=raw', true],
      ['https://example.com/view?mode=raw&file=abc', true],
      ['https://example.com/view?file=abc&mode=raw&extra=1', true],
      ['https://example.com/view?file=xyz&file=abc&mode=raw', true],
      ['https://example.com/view?file=a%62c&mode=raw', true],
      ['https://example.com/VIEW?file=abc&mode=raw', true],
      ['https://example.com/view?file=ABC&mode=raw', false],
      ['https://example.com/view?file=abc', false],
      ['https://example.com/view?file=xyz&mode=raw', false],
      ['https://example.com/view', false],
    ])('%s -> %s', (submitted, expected) => {
      expect(matchesUrlPrefix(submitted, policy)).toBe(expected);
    });
  });

  it('matches every path when the policy is the site root', () => {
    const policy = policies('https://example.com/');

    expect(matchesUrlPrefix('https://example.com/anything/here', policy)).toBe(
      true,
    );
    expect(matchesUrlPrefix('https://example.com', policy)).toBe(true);
  });

  it('matches a mixed-case policy against lowercase URLs', () => {
    expect(
      matchesUrlPrefix(
        'https://example.com/blocked/x',
        policies('https://example.com/BLOCKED'),
      ),
    ).toBe(true);
  });

  it('ignores fragments on both sides', () => {
    expect(
      matchesUrlPrefix(
        'https://example.com/blocked/file#section',
        policies('https://example.com/blocked#policy'),
      ),
    ).toBe(true);
  });

  it('checks several policies at once', () => {
    const policy = policies(
      'https://example.com/blocked',
      'https://other.com/bad/path',
    );

    expect(matchesUrlPrefix('https://other.com/bad/path/x', policy)).toBe(true);
    expect(matchesUrlPrefix('https://example.com/blocked/y', policy)).toBe(
      true,
    );
    expect(matchesUrlPrefix('https://other.com/bad', policy)).toBe(false);
  });

  it('never matches with no policies', () => {
    expect(matchesUrlPrefix('https://example.com/blocked', [])).toBe(false);
  });

  it('never matches invalid or non-http URLs', () => {
    const policy = policies('https://example.com/blocked');

    expect(matchesUrlPrefix('not-a-url', policy)).toBe(false);
    expect(matchesUrlPrefix('ftp://example.com/blocked', policy)).toBe(false);
  });
});
