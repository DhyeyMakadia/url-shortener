import { BlockList, isIP } from 'node:net';
import type { PolicyMatcher, RestrictionRule } from '../url-safety.types.js';

type IpFamily = 'ipv4' | 'ipv6';

export interface IpPolicy {
  address: string; // canonical form: 2001:0db8::0001 -> 2001:db8::1
  prefix: number; // 32 or 128 for a single address
  family: IpFamily;
}

/** A compiled IP policy carrying the caller's data (for example the policy record). */
export interface IpPolicyEntry<T> {
  list: BlockList;
  value: T;
}

const familyOf = (address: string): IpFamily | null => {
  if (address.includes('%')) return null; // IPv6 zone ids are not routable destinations
  const version = isIP(address);
  return version === 4 ? 'ipv4' : version === 6 ? 'ipv6' : null;
};

/** Compressed lowercase IPv6 through the URL parser; IPv4 is already canonical once isIP accepts it. */
const canonical = (address: string, family: IpFamily): string =>
  family === 'ipv6'
    ? new URL(`http://[${address}]`).hostname.slice(1, -1)
    : address;

/**
 * Parse a rule: '203.0.113.5', '203.0.113.0/24', '2001:db8::1', '2001:db8::/32'.
 * Returns null for anything ambiguous or invalid: leading zeros (192.168.1.010),
 * zone ids, prefixes out of range or extra slashes.
 */
export function toIpPolicy(value: string): IpPolicy | null {
  const [address = '', prefix, extra] = value.trim().split('/');
  const family = familyOf(address);
  if (!family || extra !== undefined) return null;

  const maxPrefix = family === 'ipv4' ? 32 : 128;
  if (prefix !== undefined && !/^\d{1,3}$/.test(prefix)) return null;

  const bits = prefix === undefined ? maxPrefix : Number(prefix);
  if (bits > maxPrefix) return null;

  return { address: canonical(address, family), prefix: bits, family };
}

/** Compile one policy once when rules load. */
export function toIpPolicyEntry<T>(
  { address, prefix, family }: IpPolicy,
  value: T,
): IpPolicyEntry<T> {
  const list = new BlockList();
  list.addSubnet(address, prefix, family);
  return { list, value };
}

/**
 * The IP a submission points at: a bare IP, or the host of a URL. URLs go through
 * the WHATWG parser, so 3232235786, 0xC0A8010A and 192.168.1.010 resolve to the
 * address a browser would actually connect to.
 */
function submittedIp(
  submitted: string,
): { address: string; family: IpFamily } | null {
  const value = submitted.trim();
  let host = value;

  if (!isIP(value)) {
    try {
      const url = new URL(value.includes('://') ? value : `http://${value}`);
      if (url.protocol !== 'http:' && url.protocol !== 'https:') return null;
      host = url.hostname.replace(/^\[|\]$/g, '');
    } catch {
      return null;
    }
  }

  const family = familyOf(host);
  return family ? { address: host, family } : null;
}

/**
 * Values of every policy containing the submitted IP or URL host. IPv4 and IPv4-mapped
 * IPv6 (::ffff:192.168.1.1) are treated as the same address in both directions.
 */
export function findIpMatches<T>(
  submitted: string,
  policies: readonly IpPolicyEntry<T>[],
): T[] {
  const ip = submittedIp(submitted);
  return ip
    ? policies
        .filter(({ list }) => list.check(ip.address, ip.family))
        .map(({ value }) => value)
    : [];
}

/** IP rules: the URL's host is an IP address inside the rule's address or CIDR range. */
export const ipPolicyMatcher: PolicyMatcher = (rules) => {
  const entries: IpPolicyEntry<RestrictionRule>[] = [];
  const invalid: RestrictionRule[] = [];

  for (const rule of rules) {
    const policy = toIpPolicy(rule.matchValue);
    if (policy) entries.push(toIpPolicyEntry(policy, rule));
    else invalid.push(rule);
  }

  return {
    find: (submittedUrl) => findIpMatches(submittedUrl, entries),
    invalid,
  };
};
