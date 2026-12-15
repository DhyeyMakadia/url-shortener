import type { PolicyMatcher, RestrictionRule } from '../url-safety.types.js';

/** A URL broken into the parts prefix matching compares. */
export interface UrlPrefixPolicy {
  host: string;
  segments: string[];
  params: URLSearchParams;
}

/** A parsed URL policy carrying the caller's data (for example the policy record). */
export type UrlPolicyEntry<T> = UrlPrefixPolicy & { value: T };

const UNRESERVED = /^[A-Za-z0-9\-._~]$/;

/** Decode needlessly escaped characters (%62 -> b), then lowercase (paths match case-insensitively). */
const normalizeSegment = (segment: string): string =>
  segment
    .replace(/%([0-9A-Fa-f]{2})/g, (match, hex: string) => {
      const char = String.fromCharCode(parseInt(hex, 16));
      return UNRESERVED.test(char) ? char : match;
    })
    .toLowerCase();

/**
 * Parse a URL into a comparable form, or null if it is invalid or not http(s).
 * Scheme, port, 'www.', trailing dots, repeated slashes, fragments, escaping
 * of plain characters, path case and query parameter order do not affect matching.
 * Query values stay case-sensitive, since they are usually IDs (?id=AbC123).
 */
export function toUrlPrefixPolicy(value: string): UrlPrefixPolicy | null {
  let url: URL;
  try {
    url = new URL(value.trim());
  } catch {
    return null;
  }
  if (url.protocol !== 'http:' && url.protocol !== 'https:') return null;

  return {
    host: url.hostname.replace(/\.+$/, '').replace(/^www\./, ''),
    segments: url.pathname.split('/').filter(Boolean).map(normalizeSegment),
    params: url.searchParams,
  };
}

const isPrefixOf = (
  policy: UrlPrefixPolicy,
  target: UrlPrefixPolicy,
): boolean =>
  target.host === policy.host &&
  policy.segments.every(
    (segment, index) => target.segments[index] === segment,
  ) &&
  [...policy.params].every(([key, value]) =>
    target.params.getAll(key).includes(value),
  );

/**
 * Values of every policy the submitted URL falls under: same host, the policy path
 * is a whole-segment prefix of the submitted path (/blocked matches /blocked/x,
 * not /blocked-x), and every policy query parameter is present with the same value.
 */
export function findUrlPrefixMatches<T>(
  submittedUrl: string,
  policies: readonly UrlPolicyEntry<T>[],
): T[] {
  const target = toUrlPrefixPolicy(submittedUrl);
  return target
    ? policies
        .filter((policy) => isPrefixOf(policy, target))
        .map((policy) => policy.value)
    : [];
}

/** Parse URL rules once and group them by host, so a check only looks at rules for that host. */
export function groupUrlRulesByHost(rules: readonly RestrictionRule[]): {
  byHost: Map<string, UrlPolicyEntry<RestrictionRule>[]>;
  invalid: RestrictionRule[];
} {
  const byHost = new Map<string, UrlPolicyEntry<RestrictionRule>[]>();
  const invalid: RestrictionRule[] = [];

  for (const rule of rules) {
    const policy = toUrlPrefixPolicy(rule.matchValue);
    if (policy)
      byHost.set(policy.host, [
        ...(byHost.get(policy.host) ?? []),
        { ...policy, value: rule },
      ]);
    else invalid.push(rule);
  }

  return { byHost, invalid };
}

/** URL_PREFIX rules: the URL is the rule's page or anything under it. */
export const urlPrefixPolicyMatcher: PolicyMatcher = (rules) => {
  const { byHost, invalid } = groupUrlRulesByHost(rules);

  return {
    find: (submittedUrl) => {
      const host = toUrlPrefixPolicy(submittedUrl)?.host;
      return host
        ? findUrlPrefixMatches(submittedUrl, byHost.get(host) ?? [])
        : [];
    },
    invalid,
  };
};
