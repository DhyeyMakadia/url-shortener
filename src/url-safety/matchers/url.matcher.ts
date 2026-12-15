import type { PolicyMatcher } from '../url-safety.types.js';
import {
  groupUrlRulesByHost,
  toUrlPrefixPolicy,
  type UrlPolicyEntry,
  type UrlPrefixPolicy,
} from './url-prefix.matcher.js';

/**
 * Same page: same host, same path (no subpages), and every policy query
 * parameter present with the same value. Extra parameters are allowed, so
 * appending ?utm_source=x or a cache-buster does not escape the rule.
 * Normalization (scheme, www, port, slashes, escaping, path case) is shared
 * with prefix matching through toUrlPrefixPolicy.
 */
const isSamePage = (
  policy: UrlPrefixPolicy,
  target: UrlPrefixPolicy,
): boolean =>
  target.host === policy.host &&
  target.segments.length === policy.segments.length &&
  policy.segments.every(
    (segment, index) => target.segments[index] === segment,
  ) &&
  [...policy.params].every(([key, value]) =>
    target.params.getAll(key).includes(value),
  );

/** Values of every policy whose URL is the same page as the submitted URL. Parse policies with toUrlPrefixPolicy. */
export function findUrlMatches<T>(
  submittedUrl: string,
  policies: readonly UrlPolicyEntry<T>[],
): T[] {
  const target = toUrlPrefixPolicy(submittedUrl);
  return target
    ? policies
        .filter((policy) => isSamePage(policy, target))
        .map((policy) => policy.value)
    : [];
}

/** URL rules: the URL is the same page as the rule (not pages under it). */
export const urlPolicyMatcher: PolicyMatcher = (rules) => {
  const { byHost, invalid } = groupUrlRulesByHost(rules);

  return {
    find: (submittedUrl) => {
      const host = toUrlPrefixPolicy(submittedUrl)?.host;
      return host ? findUrlMatches(submittedUrl, byHost.get(host) ?? []) : [];
    },
    invalid,
  };
};
