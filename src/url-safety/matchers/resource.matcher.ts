import type { PolicyMatcher, RestrictionRule } from '../url-safety.types.js';

export type ResourceKey =
  `github:${string}` | `github-gist:${string}` | `google-drive:${string}`;

const GITHUB_HOSTS = new Set([
  'github.com',
  'raw.githubusercontent.com',
  'codeload.github.com',
]);
const GIST_HOSTS = new Set(['gist.github.com', 'gist.githubusercontent.com']);
const GOOGLE_HOSTS = new Set([
  'drive.google.com',
  'docs.google.com',
  'drive.usercontent.google.com',
]);

/** github.com top-level routes that are not user or organization names. */
const GITHUB_RESERVED = new Set([
  'about',
  'apps',
  'codespaces',
  'collections',
  'enterprise',
  'explore',
  'features',
  'issues',
  'login',
  'marketplace',
  'new',
  'notifications',
  'pricing',
  'pulls',
  'search',
  'security',
  'settings',
  'sponsors',
  'topics',
  'trending',
]);

const DRIVE_ID = /^[\w-]{10,}$/;
// /file/d/ID, /document/u/1/d/ID, /forms/d/e/ID, /spreadsheets/d/e/2PACX-..., /drive/u/0/folders/ID
const DRIVE_PATH_ID = /\/(?:d(?:\/e)?|folders)\/([\w-]{10,})/;
const GIST_ID = /^[0-9a-f]{20,}$/i;

/**
 * Stable identities for a URL, broadest first.
 *   github.com/Evil/Tool.git   -> ['github:evil', 'github:evil/tool']
 *   drive.google.com/open?id=X -> ['google-drive:X']
 *   anything else or invalid   -> []
 */
export function getResourceKeys(value: string): ResourceKey[] {
  let url: URL;
  try {
    url = new URL(value.trim());
  } catch {
    return [];
  }
  if (url.protocol !== 'http:' && url.protocol !== 'https:') return [];

  const host = url.hostname.replace(/\.+$/, '').replace(/^www\./, '');
  const parts = url.pathname.split('/').filter(Boolean);

  if (GIST_HOSTS.has(host)) {
    const id = parts.find((part) => GIST_ID.test(part));
    return id ? [`github-gist:${id.toLowerCase()}`] : [];
  }

  if (GITHUB_HOSTS.has(host)) {
    const [owner, second] = parts.map((part) => part.toLowerCase());
    if (!owner) return [];

    if (host === 'github.com') {
      if (owner === 'orgs') return second ? [`github:${second}`] : [];
      if (GITHUB_RESERVED.has(owner)) return [];
    }

    const repo = second?.replace(/\.git$/, '');
    return repo
      ? [`github:${owner}`, `github:${owner}/${repo}`]
      : [`github:${owner}`];
  }

  if (GOOGLE_HOSTS.has(host)) {
    const id =
      url.pathname.match(DRIVE_PATH_ID)?.[1] ?? url.searchParams.get('id');
    return id && DRIVE_ID.test(id) ? [`google-drive:${id}`] : [];
  }

  return [];
}

/** Key to store for a policy: the most specific identity of the pasted URL, or null if unsupported. */
export const toPolicyKey = (policyUrl: string): ResourceKey | null =>
  getResourceKeys(policyUrl).at(-1) ?? null;

/** Every policy value stored under any identity of the submitted URL. */
export const findResourceMatches = <T>(
  submittedUrl: string,
  policies: ReadonlyMap<string, readonly T[]>,
): T[] =>
  getResourceKeys(submittedUrl).flatMap((key) => policies.get(key) ?? []);

/** RESOURCE rules: the URL points at the same GitHub owner/repo/gist or Google Drive item. */
export const resourcePolicyMatcher: PolicyMatcher = (rules) => {
  const byKey = new Map<string, RestrictionRule[]>();
  const invalid: RestrictionRule[] = [];

  for (const rule of rules) {
    const key = toPolicyKey(rule.matchValue);
    if (key) byKey.set(key, [...(byKey.get(key) ?? []), rule]);
    else invalid.push(rule);
  }

  return {
    find: (submittedUrl) => findResourceMatches(submittedUrl, byKey),
    invalid,
  };
};
