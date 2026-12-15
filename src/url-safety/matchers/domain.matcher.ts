import { isIP } from 'node:net';
import type { PolicyMatcher } from '../url-safety.types.js';

export interface DomainPolicyEntry<T> {
  domain: string;
  includeSubdomains?: boolean; // default true
  value: T;
}

export interface DomainPolicySet<T> {
  exact: ReadonlyMap<string, T[]>;
  withSubdomains: ReadonlyMap<string, T[]>;
}

/**
 * Canonical domain for a URL, bare host or pasted rule ('*.Example.com.', 'bücher.example',
 * 'https://www.example.com:8080/path'): lowercase, punycode, no port, no trailing dots,
 * no leading 'www.', '*.' or '.'. Returns null for invalid input and IP addresses,
 * which belong to IP rules.
 */
export function normalizeDomain(value: string): string | null {
  const input = value.trim().replace(/^(?:\*\.|\.)+/, '');

  let url: URL;
  try {
    url = new URL(input.includes('://') ? input : `http://${input}`);
  } catch {
    return null;
  }
  if (url.protocol !== 'http:' && url.protocol !== 'https:') return null;

  const host = url.hostname.replace(/\.+$/, '').replace(/^www\./, '');
  if (!host || host.startsWith('[') || isIP(host)) return null;

  return host;
}

const addTo = <T>(map: Map<string, T[]>, key: string, value: T): void => {
  const list = map.get(key);
  if (list) list.push(value);
  else map.set(key, [value]);
};

/** Build the lookup maps once when rules load. Invalid domains are skipped. */
export function toDomainPolicySet<T>(
  policies: readonly DomainPolicyEntry<T>[],
): DomainPolicySet<T> {
  const exact = new Map<string, T[]>();
  const withSubdomains = new Map<string, T[]>();

  for (const { domain, includeSubdomains = true, value } of policies) {
    const normalized = normalizeDomain(domain);
    if (normalized)
      addTo(includeSubdomains ? withSubdomains : exact, normalized, value);
  }

  return { exact, withSubdomains };
}

/**
 * Values of every policy covering the URL's host: listed exactly, or a parent
 * domain listed with subdomains. One map lookup per host label, however many rules exist.
 */
export function findDomainMatches<T>(
  submitted: string,
  policies: DomainPolicySet<T>,
): T[] {
  const host = normalizeDomain(submitted);
  if (!host) return [];

  const matches = [...(policies.exact.get(host) ?? [])];
  for (let current = host; ;) {
    matches.push(...(policies.withSubdomains.get(current) ?? []));
    const dot = current.indexOf('.');
    if (dot === -1) return matches;
    current = current.slice(dot + 1);
  }
}

/** DOMAIN rules: the URL's host is the domain, or a subdomain when includeSubdomains is on. */
export const domainPolicyMatcher: PolicyMatcher = (rules) => {
  const valid = rules.filter(
    (rule) => normalizeDomain(rule.matchValue) !== null,
  );
  const policies = toDomainPolicySet(
    valid.map((rule) => ({
      domain: rule.matchValue,
      includeSubdomains: rule.includeSubdomains,
      value: rule,
    })),
  );

  return {
    find: (submittedUrl) => findDomainMatches(submittedUrl, policies),
    invalid: rules.filter((rule) => !valid.includes(rule)),
  };
};
