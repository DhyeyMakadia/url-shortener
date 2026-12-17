import type {
  PolicyMatcher,
  RestrictionAction,
  RestrictionType,
  RestrictionRule,
  RestrictionReason,
} from './url-safety.types.js';

import { domainPolicyMatcher } from './matchers/domain.matcher.js';
import { ipPolicyMatcher } from './matchers/ip.matcher.js';
import { resourcePolicyMatcher } from './matchers/resource.matcher.js';
import { urlPolicyMatcher } from './matchers/url.matcher.js';
import { urlPrefixPolicyMatcher } from './matchers/url-prefix.matcher.js';

/**
 * Every match type and the matcher that handles it. This is the only place a match
 * type is wired in. `specificity` breaks ties between equal rules: lower = narrower.
 * TypeScript refuses to compile until every RestrictionType has an entry here.
 */
const MATCHERS: Record<
  RestrictionType,
  { matcher: PolicyMatcher; specificity: number }
> = {
  URL: { matcher: urlPolicyMatcher, specificity: 1 },
  RESOURCE: { matcher: resourcePolicyMatcher, specificity: 2 },
  URL_PREFIX: { matcher: urlPrefixPolicyMatcher, specificity: 3 },
  IP: { matcher: ipPolicyMatcher, specificity: 4 },
  DOMAIN: { matcher: domainPolicyMatcher, specificity: 5 },
};

/** Stricter action first. Priority only matters between rules with the same action. */
const ACTION_ORDER: Record<RestrictionAction, number> = {
  BLOCK: 1,
  WARN: 2,
  FLAG: 3,
};

const MIN_PRIORITY = 1;
const MAX_PRIORITY = 1000;

export interface CompiledRestrictionRules {
  find: Array<(submittedUrl: string) => RestrictionRule[]>;
  /** Rules that could not be understood. They never match; log them. */
  invalid: RestrictionRule[];
}

export interface RestrictionEvaluation {
  /** The strictest action among live matches (BLOCK > WARN > FLAG), or ALLOW when none matched. */
  action: RestrictionAction | 'ALLOW';
  /** The rule that decided the action. Null when allowed or when the URL itself is unsafe. */
  policy: RestrictionRule | null;
  /** Every live rule that matched, winner first. */
  matches: RestrictionRule[];
  /** Set when the URL was blocked before any rule was checked. */
  reason: RestrictionReason | null;
}

const isKnownType = (type: string): type is RestrictionType =>
  Object.hasOwn(MATCHERS, type);

const isValidPriority = (priority: number): boolean =>
  Number.isInteger(priority) &&
  priority >= MIN_PRIORITY &&
  priority <= MAX_PRIORITY;

/** Winner order: action, then priority, then the narrower type, then id. */
const compareRules = (a: RestrictionRule, b: RestrictionRule): number =>
  ACTION_ORDER[a.action] - ACTION_ORDER[b.action] ||
  a.priority - b.priority ||
  MATCHERS[a.type].specificity - MATCHERS[b.type].specificity ||
  a.id.localeCompare(b.id);

/** Helper to validate value based on type */
export function isValidRuleValue(
  type: RestrictionType,
  value: string,
): boolean {
  const probe: RestrictionRule = {
    id: 'validation',
    type,
    value,
    category: 'OTHER',
    action: 'BLOCK',
    source: 'MANUAL',
    priority: 1,
    includeSubdomains: true,
    expiresAt: null,
    groupId: null,
  };
  return MATCHERS[type].matcher([probe]).invalid.length === 0;
}

/**
 * Prepare all rules once: database rules plus default rules. Call at startup and
 * after any admin change. Each rule goes to the matcher for its type.
 */
export function compileRestrictionRules(
  rules: readonly RestrictionRule[],
  now: Date = new Date(),
): CompiledRestrictionRules {
  const invalid: RestrictionRule[] = [];
  const rulesByType = new Map<RestrictionType, RestrictionRule[]>();

  for (const rule of rules) {
    if (rule.expiresAt && rule.expiresAt <= now) continue; // already over: skip silently

    if (!isKnownType(rule.type) || !isValidPriority(rule.priority)) {
      invalid.push(rule);
      continue;
    }

    rulesByType.set(rule.type, [...(rulesByType.get(rule.type) ?? []), rule]);
  }

  const find = [...rulesByType].map(([type, typeRules]) => {
    const compiled = MATCHERS[type].matcher(typeRules);
    invalid.push(...compiled.invalid);
    return compiled.find;
  });

  return { find, invalid };
}

/**
 * Decide what to do with a submitted URL. Unsafe URLs (unparsable, not http(s),
 * or with a username/password like https://bank.com@evil.com) are blocked before
 * any rule is checked. Otherwise every matcher reports its matching rules, expired
 * rules are dropped, and the rules are sorted so the winner comes first.
 */
export function evaluateRestrictionRules(
  submittedUrl: string,
  compiled: CompiledRestrictionRules,
  now: Date = new Date(),
): RestrictionEvaluation {
  let url: URL;
  try {
    url = new URL(submittedUrl.trim());
  } catch {
    return {
      action: 'BLOCK',
      policy: null,
      matches: [],
      reason: 'INVALID_URL',
    };
  }
  if (url.protocol !== 'http:' && url.protocol !== 'https:') {
    return {
      action: 'BLOCK',
      policy: null,
      matches: [],
      reason: 'INVALID_URL',
    };
  }
  if (url.username || url.password) {
    return {
      action: 'BLOCK',
      policy: null,
      matches: [],
      reason: 'EMBEDDED_CREDENTIALS',
    };
  }

  const matches = compiled.find
    .flatMap((find) => find(url.href))
    .filter((rule) => !rule.expiresAt || rule.expiresAt > now)
    .sort(compareRules);

  const winner = matches[0] ?? null;
  return {
    action: winner?.action ?? 'ALLOW',
    reason: winner ? 'POLICY_VIOLATION' : null,
    policy: winner,
    matches,
  };
}
