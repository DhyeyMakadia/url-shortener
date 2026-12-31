import { describe, expect, it } from '@jest/globals';
import type { RestrictionRule } from '../url-safety.types.js';
import {
  findResourceMatches,
  getResourceKeys,
  resourcePolicyMatcher,
  toPolicyKey,
} from './resource.matcher.js';

const DRIVE_ID = '1AbCdEfGhIjKlMnOp';
const OTHER_DRIVE_ID = '1ZyXwVuTsRqPoNmLk';
const GIST_ID = 'aa5a315d61ae9438b18d0123';

const policyKeys = (...urls: string[]): Map<string, string[]> => {
  const map = new Map<string, string[]>();
  for (const url of urls) {
    const key = toPolicyKey(url);
    if (key) map.set(key, [...(map.get(key) ?? []), url]);
  }
  return map;
};

const matchesResource = (
  submitted: string,
  policies: Map<string, string[]>,
): boolean => findResourceMatches(submitted, policies).length > 0;

const resourceRule = (value: string): RestrictionRule => ({
  id: value,
  type: 'RESOURCE',
  value,
  category: 'MALWARE',
  action: 'BLOCK',
  source: 'MANUAL',
  priority: 100,
  includeSubdomains: false,
  expiresAt: null,
  groupId: null,
});

describe('getResourceKeys', () => {
  describe('GitHub', () => {
    it.each([
      [
        'https://github.com/owner/repository',
        ['github:owner', 'github:owner/repository'],
      ],
      [
        'https://www.github.com/Owner/Repository.git',
        ['github:owner', 'github:owner/repository'],
      ],
      [
        'https://github.com/owner/repository/releases/download/v1/app.exe',
        ['github:owner', 'github:owner/repository'],
      ],
      [
        'https://raw.githubusercontent.com/owner/repository/main/run.sh',
        ['github:owner', 'github:owner/repository'],
      ],
      [
        'https://codeload.github.com/owner/repository/zip/refs/heads/main',
        ['github:owner', 'github:owner/repository'],
      ],
      ['https://github.com/owner', ['github:owner']],
      ['https://github.com/orgs/Some-Org/repositories', ['github:some-org']],
      ['https://github.com/orgs', []],
      ['https://github.com/settings/profile', []],
      ['https://github.com/', []],
    ])('%s', (url, expected) => {
      expect(getResourceKeys(url)).toEqual(expected);
    });

    it.each([
      ['trailing dot in host', 'https://github.com./owner/repository'],
      ['repeated slashes', 'https://github.com//owner//repository'],
      ['surrounding whitespace', '  https://github.com/owner/repository  '],
      ['explicit default port', 'https://github.com:443/owner/repository'],
    ])('normalizes %s', (_case, url) => {
      expect(getResourceKeys(url)).toEqual([
        'github:owner',
        'github:owner/repository',
      ]);
    });
  });

  describe('GitHub Gists', () => {
    it.each([
      [`https://gist.github.com/someone/${GIST_ID}`],
      [
        `https://gist.githubusercontent.com/someone/${GIST_ID.toUpperCase()}/raw/script.sh`,
      ],
    ])('%s', (url) => {
      expect(getResourceKeys(url)).toEqual([`github-gist:${GIST_ID}`]);
    });

    it('ignores gist URLs without an id', () => {
      expect(getResourceKeys('https://gist.github.com/someone')).toEqual([]);
    });
  });

  describe('Google Drive and Workspace', () => {
    it.each([
      [`https://drive.google.com/file/d/${DRIVE_ID}/view`],
      [`https://drive.google.com/open?id=${DRIVE_ID}`],
      [`https://drive.google.com/uc?export=download&id=${DRIVE_ID}`],
      [`https://drive.usercontent.google.com/download?id=${DRIVE_ID}`],
      [`https://docs.google.com/document/d/${DRIVE_ID}/edit`],
      [`https://docs.google.com/document/u/1/d/${DRIVE_ID}/edit`],
      [`https://docs.google.com/spreadsheets/d/${DRIVE_ID}/edit#gid=0`],
      [`https://docs.google.com/presentation/d/${DRIVE_ID}/pub`],
      [`https://docs.google.com/drawings/d/${DRIVE_ID}/edit`],
      [`https://docs.google.com/forms/d/e/${DRIVE_ID}/viewform`],
      [`https://drive.google.com/drive/folders/${DRIVE_ID}`],
      [`https://drive.google.com/drive/u/0/folders/${DRIVE_ID}`],
    ])('%s', (url) => {
      expect(getResourceKeys(url)).toEqual([`google-drive:${DRIVE_ID}`]);
    });

    it('keeps the id case-sensitive', () => {
      expect(
        getResourceKeys(`https://drive.google.com/file/d/${DRIVE_ID}/view`),
      ).not.toEqual(
        getResourceKeys(
          `https://drive.google.com/file/d/${DRIVE_ID.toLowerCase()}/view`,
        ),
      );
    });

    it.each([
      ['https://drive.google.com/open?id=short'],
      ['https://drive.google.com/open?id=has%20space123'],
      ['https://drive.google.com/drive/my-drive'],
    ])('rejects missing or malformed ids: %s', (url) => {
      expect(getResourceKeys(url)).toEqual([]);
    });
  });

  describe('unsupported and invalid input', () => {
    it.each([
      ['unsupported provider', 'https://example.com/resource/123'],
      ['look-alike host', 'https://github.com.evil.com/owner/repository'],
      ['not a URL', 'not-a-url'],
      ['empty string', ''],
      ['non-http scheme', 'ftp://github.com/owner/repository'],
      ['javascript scheme', 'javascript:alert(1)'],
    ])('%s', (_case, url) => {
      expect(getResourceKeys(url)).toEqual([]);
    });
  });
});

describe('toPolicyKey', () => {
  it.each([
    [
      'https://github.com/owner/repository/tree/main',
      'github:owner/repository',
    ],
    ['https://github.com/owner', 'github:owner'],
    [
      `https://drive.google.com/open?id=${DRIVE_ID}`,
      `google-drive:${DRIVE_ID}`,
    ],
    ['https://example.com/resource/123', null],
    ['not-a-url', null],
  ])('%s -> %s', (url, expected) => {
    expect(toPolicyKey(url)).toBe(expected);
  });
});

describe('findResourceMatches', () => {
  it('returns every matching policy, broadest first', () => {
    const owner = 'https://github.com/owner';
    const repo = 'https://github.com/owner/repository';
    const other = 'https://github.com/owner/other';

    expect(
      findResourceMatches(
        'https://github.com/owner/repository/issues',
        policyKeys(owner, repo, other),
      ),
    ).toEqual([owner, repo]);
  });

  it('returns several policies stored under the same key', () => {
    const viaView = `https://drive.google.com/file/d/${DRIVE_ID}/view`;
    const viaOpen = `https://drive.google.com/open?id=${DRIVE_ID}`;

    expect(
      findResourceMatches(
        `https://docs.google.com/uc?id=${DRIVE_ID}`,
        policyKeys(viaView, viaOpen),
      ),
    ).toEqual([viaView, viaOpen]);
  });
});

describe('resourcePolicyMatcher', () => {
  it('returns every matching rule, including those sharing a key', () => {
    const owner = resourceRule('https://github.com/owner');
    const repo = resourceRule('https://github.com/owner/repository');
    const sameRepo = resourceRule('https://github.com/Owner/Repository.git');
    const matcher = resourcePolicyMatcher([owner, repo, sameRepo]);

    expect(matcher.find('https://github.com/owner/repository')).toEqual([
      owner,
      repo,
      sameRepo,
    ]);
    expect(matcher.invalid).toEqual([]);
  });

  it('reports unsupported values', () => {
    const provider = resourceRule('https://example.com/resource/123');
    const text = resourceRule('not-a-url');
    const matcher = resourcePolicyMatcher([
      provider,
      text,
      resourceRule('https://github.com/owner'),
    ]);

    expect(matcher.invalid).toEqual([provider, text]);
  });
});

describe('resource matching', () => {
  describe('repository policy', () => {
    const policy = policyKeys('https://github.com/owner/repository');

    it.each([
      ['https://github.com/owner/repository', true],
      ['https://github.com/owner/repository/tree/main', true],
      ['https://github.com/owner/repository/issues/10', true],
      ['https://github.com/owner/repository.git', true],
      ['https://GITHUB.com/Owner/Repository', true],
      ['https://raw.githubusercontent.com/owner/repository/main/run.sh', true],
      ['https://github.com/owner/another-repository', false],
      ['https://github.com/another-owner/repository', false],
      ['https://github.com/owner', false],
    ])('%s -> %s', (submitted, expected) => {
      expect(matchesResource(submitted, policy)).toBe(expected);
    });
  });

  describe('owner policy', () => {
    const policy = policyKeys('https://github.com/owner');

    it.each([
      ['https://github.com/owner', true],
      ['https://github.com/owner/any-repository', true],
      [
        'https://raw.githubusercontent.com/owner/any-repository/main/file',
        true,
      ],
      ['https://github.com/orgs/owner/people', true],
      ['https://github.com/another-owner/repository', false],
    ])('%s -> %s', (submitted, expected) => {
      expect(matchesResource(submitted, policy)).toBe(expected);
    });
  });

  describe('Google Drive policy', () => {
    const policy = policyKeys(
      `https://drive.google.com/file/d/${DRIVE_ID}/view`,
    );

    it.each([
      [`https://drive.google.com/file/d/${DRIVE_ID}/view`, true],
      [`https://drive.google.com/file/d/${DRIVE_ID}/edit`, true],
      [`https://drive.google.com/open?id=${DRIVE_ID}`, true],
      [`https://docs.google.com/document/d/${DRIVE_ID}/edit`, true],
      [`https://drive.usercontent.google.com/download?id=${DRIVE_ID}`, true],
      [`https://drive.google.com/file/d/${OTHER_DRIVE_ID}/view`, false],
    ])('%s -> %s', (submitted, expected) => {
      expect(matchesResource(submitted, policy)).toBe(expected);
    });
  });

  it('checks against several policies at once', () => {
    const policy = policyKeys(
      'https://github.com/owner/repository',
      `https://drive.google.com/file/d/${DRIVE_ID}/view`,
    );

    expect(
      matchesResource(`https://docs.google.com/uc?id=${DRIVE_ID}`, policy),
    ).toBe(true);
    expect(
      matchesResource('https://github.com/owner/repository/pulls', policy),
    ).toBe(true);
    expect(matchesResource('https://github.com/owner/other', policy)).toBe(
      false,
    );
  });

  it('never matches with no policies', () => {
    expect(
      matchesResource('https://github.com/owner/repository', new Map()),
    ).toBe(false);
  });

  it('never matches unsupported providers', () => {
    expect(
      matchesResource(
        'https://example.com/resource/123',
        policyKeys('https://example.com/resource/123'),
      ),
    ).toBe(false);
  });

  it('never matches invalid URLs', () => {
    expect(
      matchesResource(
        'not-a-url',
        policyKeys('https://github.com/owner/repository'),
      ),
    ).toBe(false);
  });
});
