import { describe, expect, it } from '@jest/globals';
import type { RestrictionRule } from '../url-safety.types.js';
import { findUrlMatches, urlPolicyMatcher } from './url.matcher.js';
import {
  toUrlPrefixPolicy,
  type UrlPolicyEntry,
} from './url-prefix.matcher.js';

const policies = (...urls: string[]): UrlPolicyEntry<string>[] =>
  urls.flatMap((url) => {
    const policy = toUrlPrefixPolicy(url);
    return policy ? [{ ...policy, value: url }] : [];
  });

const matchesUrl = (
  submitted: string,
  entries: UrlPolicyEntry<string>[],
): boolean => findUrlMatches(submitted, entries).length > 0;

const urlRule = (value: string): RestrictionRule => ({
  id: value,
  type: 'URL',
  value,
  category: 'MALWARE',
  action: 'BLOCK',
  source: 'MANUAL',
  priority: 100,
  includeSubdomains: false,
  expiresAt: null,
  groupId: null,
});

describe('findUrlMatches', () => {
  it('returns every policy for the same page', () => {
    const plain = 'https://example.com/page';
    const withQuery = 'https://example.com/page?ref=a';
    const otherQuery = 'https://example.com/page?ref=b';

    expect(
      findUrlMatches(
        'http://www.example.com/page/?ref=a',
        policies(plain, withQuery, otherQuery),
      ),
    ).toEqual([plain, withQuery]);
  });
});

describe('urlPolicyMatcher', () => {
  const rule = urlRule('https://example.com/page');
  const matcher = urlPolicyMatcher([rule]);

  it('returns the matching rules', () => {
    expect(matcher.find('https://www.example.com/page/')).toEqual([rule]);
    expect(matcher.invalid).toEqual([]);
  });

  it.each([
    ['subpage', 'https://example.com/page/child'],
    ['unknown host', 'https://other.com/page'],
    ['invalid URL', 'not-a-url'],
  ])('returns no matches for %s', (_case, url) => {
    expect(matcher.find(url)).toEqual([]);
  });

  it('reports invalid values', () => {
    const bad = urlRule('not-a-url');

    expect(urlPolicyMatcher([bad, rule]).invalid).toEqual([bad]);
  });
});

describe('exact URL matching', () => {
  it.each([
    ['https://example.com', 'https://example.com/', true],
    ['HTTPS://EXAMPLE.COM/path', 'https://example.com/path', true],
    ['https://example.com:443/path', 'https://example.com/path', true],
    ['https://example.com/a#one', 'https://example.com/a#two', true],
    ['https://example.com/a', 'https://example.com/b', false],
    ['https://example.com/a?x=1', 'https://example.com/a?x=2', false],
  ])('matches %s against %s -> %s', (submitted, policy, expected) => {
    expect(matchesUrl(submitted, policies(policy))).toBe(expected);
  });

  describe('bypass attempts', () => {
    const policy = policies('https://example.com/blocked/page');

    it.each([
      ['other scheme', 'http://example.com/blocked/page'],
      ['www prefix', 'https://www.example.com/blocked/page'],
      ['trailing dot in host', 'https://example.com./blocked/page'],
      ['non-default port', 'https://example.com:8443/blocked/page'],
      ['trailing slash', 'https://example.com/blocked/page/'],
      ['repeated slashes', 'https://example.com//blocked//page'],
      ['dot segments', 'https://example.com/blocked/x/../page'],
      ['escaped plain characters', 'https://example.com/%62locked/page'],
      ['different path case', 'https://example.com/Blocked/PAGE'],
      ['credentials', 'https://user:pass@example.com/blocked/page'],
      ['empty query', 'https://example.com/blocked/page?'],
      [
        'added tracking parameters',
        'https://example.com/blocked/page?utm_source=mail',
      ],
    ])('still matches with %s', (_case, submitted) => {
      expect(matchesUrl(submitted, policy)).toBe(true);
    });
  });

  describe('exactness', () => {
    const policy = policies('https://example.com/blocked/page');

    it.each([
      ['subpage', 'https://example.com/blocked/page/child'],
      ['parent page', 'https://example.com/blocked'],
      ['sibling with shared prefix', 'https://example.com/blocked/page-2'],
      ['subdomain', 'https://sub.example.com/blocked/page'],
      ['look-alike host', 'https://example.com.evil.com/blocked/page'],
    ])('does not match a %s', (_case, submitted) => {
      expect(matchesUrl(submitted, policy)).toBe(false);
    });
  });

  describe('query parameters in the policy', () => {
    const policy = policies('https://example.com/view?file=abc&mode=raw');

    it.each([
      ['https://example.com/view?file=abc&mode=raw', true],
      ['https://example.com/view?mode=raw&file=abc', true],
      ['https://example.com/view?file=abc&mode=raw&extra=1', true],
      ['https://example.com/view?file=ABC&mode=raw', false],
      ['https://example.com/view?file=abc', false],
      ['https://example.com/view', false],
      ['https://example.com/view/sub?file=abc&mode=raw', false],
    ])('%s -> %s', (submitted, expected) => {
      expect(matchesUrl(submitted, policy)).toBe(expected);
    });
  });

  it('matches only the home page when the policy is the site root', () => {
    const policy = policies('https://example.com/');

    expect(matchesUrl('https://example.com', policy)).toBe(true);
    expect(matchesUrl('https://example.com/?ref=x', policy)).toBe(true);
    expect(matchesUrl('https://example.com/anything', policy)).toBe(false);
  });

  it('checks several policies at once', () => {
    const policy = policies('https://example.com/a', 'https://other.com/b');

    expect(matchesUrl('https://other.com/b', policy)).toBe(true);
    expect(matchesUrl('https://other.com/a', policy)).toBe(false);
  });

  it('never matches with no policies', () => {
    expect(matchesUrl('https://example.com/a', [])).toBe(false);
  });

  it.each([
    ['unsupported protocol', 'ftp://example.com/a'],
    ['invalid URL', 'not-a-url'],
    ['empty string', ''],
  ])('never matches an %s', (_case, submitted) => {
    expect(matchesUrl(submitted, policies('https://example.com/a'))).toBe(
      false,
    );
  });
});
