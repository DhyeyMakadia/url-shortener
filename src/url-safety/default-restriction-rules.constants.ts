import { isIP } from 'node:net';

import type {
  RestrictionMatchType,
  RestrictionRule,
} from './url-safety.types.js';

/*
 * Default rules: the same kind of rules as database rows, written in code so they
 * apply even when the database is empty. They are not matchers. Each one is checked
 * by the matcher for its match type, exactly like a database rule.
 */

/** Addresses that are never public destinations: private, loopback, link-local, test, multicast, reserved. */
export const RESERVED_IP_RANGES: readonly string[] = [
  '0.0.0.0/8',
  '10.0.0.0/8',
  '100.64.0.0/10',
  '127.0.0.0/8',
  '169.254.0.0/16',
  '172.16.0.0/12',
  '192.0.0.0/24',
  '192.0.2.0/24',
  '192.88.99.0/24',
  '192.168.0.0/16',
  '198.18.0.0/15',
  '198.51.100.0/24',
  '203.0.113.0/24',
  '224.0.0.0/4',
  '240.0.0.0/4',
  '::/128',
  '::1/128',
  '100::/64',
  '2001:db8::/32',
  'fc00::/7',
  'fe80::/10',
  'ff00::/8',
  // IPv4-mapped IPv6 (::ffff:10.0.0.1) needs no entry: the IP matcher maps it to IPv4.
];

/** Names that only resolve inside a machine or private network, or are reserved for testing. */
export const RESERVED_DOMAINS: readonly string[] = [
  'localhost',
  'local',
  'internal',
  'home.arpa',
  'test',
  'example',
  'invalid',
];

/** Other shorteners: wrapping them hides the real destination from every other rule. */
export const URL_SHORTENER_DOMAINS: readonly string[] = [
  'bit.ly',
  'buff.ly',
  'cutt.ly',
  'goo.gl',
  'is.gd',
  'ow.ly',
  'rb.gy',
  'rebrand.ly',
  's.id',
  'shorturl.at',
  't.co',
  't.ly',
  'tiny.cc',
  'tinyurl.com',
];

/**
 * Default rules BLOCK, so no WARN or FLAG rule can weaken them, and use priority 1, so
 * they are reported as the deciding rule ahead of admin BLOCK rules on the same URL.
 */
const defaultRule = (
  matchType: RestrictionMatchType,
  matchValue: string,
): RestrictionRule => ({
  id: `system:${matchType.toLowerCase()}:${matchValue}`,
  matchType,
  matchValue,
  category: 'ADMINISTRATIVE',
  action: 'BLOCK',
  source: 'SYSTEM',
  priority: 1,
  includeSubdomains: true,
  expiresAt: null,
  groupId: null,
});

/**
 * Pass these to compileRestrictionRules together with the database rules.
 * shortUrlBaseUrl is this service's own BASE_URL, blocked so short links cannot
 * point at other short links (loops, hidden targets).
 */
export function getDefaultRestrictionRules(
  shortUrlBaseUrl: string,
): RestrictionRule[] {
  let ownHost: string;
  try {
    ownHost = new URL(shortUrlBaseUrl).hostname.replace(/^\[|\]$/g, '');
  } catch {
    throw new Error(`Invalid short URL base URL: "${shortUrlBaseUrl}"`);
  }

  return [
    ...RESERVED_IP_RANGES.map((range) => defaultRule('IP', range)),
    ...RESERVED_DOMAINS.map((domain) => defaultRule('DOMAIN', domain)),
    ...URL_SHORTENER_DOMAINS.map((domain) => defaultRule('DOMAIN', domain)),
    defaultRule(isIP(ownHost) ? 'IP' : 'DOMAIN', ownHost),
  ];
}
