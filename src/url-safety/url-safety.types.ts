import {
  RESTRICTION_ACTION,
  RESTRICTION_REASON,
  RESTRICTION_SOURCE,
  RESTRICTION_TYPE,
  RESTRICTION_CATEGORY,
} from './url-safety.constants.js';

export type RestrictionType =
  (typeof RESTRICTION_TYPE)[keyof typeof RESTRICTION_TYPE];

export type RestrictionCategory =
  (typeof RESTRICTION_CATEGORY)[keyof typeof RESTRICTION_CATEGORY];

export type RestrictionAction =
  (typeof RESTRICTION_ACTION)[keyof typeof RESTRICTION_ACTION];

export type RestrictionSource =
  (typeof RESTRICTION_SOURCE)[keyof typeof RESTRICTION_SOURCE];

export type RestrictionReason =
  (typeof RESTRICTION_REASON)[keyof typeof RESTRICTION_REASON];

export interface RestrictionRule {
  id: string;
  type: RestrictionType;
  value: string;
  category: RestrictionCategory;
  action: RestrictionAction;
  source: RestrictionSource;
  priority: number;
  includeSubdomains: boolean; // used by DOMAIN only
  expiresAt: Date | null;
  groupId: string | null;
}

export type RestrictionWarning = {
  code: string;
  category: RestrictionCategory;
  message: string;
};

export type PolicyMatcher = (rules: readonly RestrictionRule[]) => {
  find: (submittedUrl: string) => RestrictionRule[];
  invalid: RestrictionRule[];
};

export type PolicySortByType =
  'createdAt' | 'updatedAt' | 'expiresAt' | 'priority';

export type PolicyOrderType = 'asc' | 'desc';

export type PolicyFilters = {
  page: number;
  limit: number;
  sortBy: PolicySortByType;
  order: PolicyOrderType;
  status?: 'active' | 'inactive';
  deleted?: boolean;
  type?: RestrictionType;
  category?: RestrictionCategory;
  action?: RestrictionAction;
  source?: RestrictionSource;
  search?: string;
  expiryStatus?: 'valid' | 'expiringSoon' | 'expired' | 'never';
  // createdTo?: Date;
  // createdFrom?: Date;
  // expiresFrom?: Date;
  // expiresTo?: Date;
};

export type PolicyCreateInput = {
  type: RestrictionType;
  value: string;
  category: RestrictionCategory;
  action?: RestrictionAction;
  source?: RestrictionSource;
  includeSubdomains?: boolean;
  tags?: string[];
  reason?: string | null;
  priority?: number;
  expiresAt?: Date | null;
  groupId?: string | null;
};

export type PolicyUpdateInput = Partial<PolicyCreateInput>;
