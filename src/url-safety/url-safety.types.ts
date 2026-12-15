export type RestrictionMatchType =
  'DOMAIN' | 'URL' | 'URL_PREFIX' | 'RESOURCE' | 'IP';

export type RestrictionCategory =
  | 'MALWARE'
  | 'PHISHING'
  | 'SPAM'
  | 'PROHIBITED_CONTENT'
  | 'ADMINISTRATIVE'
  | 'OTHER';

export type RestrictionAction = 'BLOCK' | 'WARN' | 'FLAG';

export type RestrictionSource = 'MANUAL' | 'THREAT_INTELLIGENCE' | 'SYSTEM';

export interface RestrictionRule {
  id: string;
  matchType: RestrictionMatchType;
  matchValue: string;
  category: RestrictionCategory;
  action: RestrictionAction;
  source: RestrictionSource;
  priority: number;
  includeSubdomains: boolean; // used by DOMAIN only
  expiresAt: Date | null;
  groupId: string | null;
}

export type PolicyMatcher = (rules: readonly RestrictionRule[]) => {
  find: (submittedUrl: string) => RestrictionRule[];
  invalid: RestrictionRule[];
};
