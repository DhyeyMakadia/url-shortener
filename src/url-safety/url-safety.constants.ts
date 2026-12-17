import { RestrictionReason } from './url-safety.types.js';

export const RESTRICTION_MESSAGES: Record<RestrictionReason, string> = {
  INVALID_URL: 'Please provide a valid http(s) URL.',
  EMBEDDED_CREDENTIALS:
    'URLs containing a username or password are prohibited.',
  POLICY_VIOLATION: 'This URL is prohibited.',
};

export const RESTRICTION_TYPE = {
  Domain: 'DOMAIN',
  Url: 'URL',
  Url_Prefix: 'URL_PREFIX',
  Resource: 'RESOURCE',
  Ip: 'IP',
} as const;

export const RESTRICTION_CATEGORY = {
  Malware: 'MALWARE',
  Phishing: 'PHISHING',
  Spam: 'SPAM',
  Prohibited_Content: 'PROHIBITED_CONTENT',
  Administrative: 'ADMINISTRATIVE',
  Other: 'OTHER',
} as const;

export const RESTRICTION_ACTION = {
  Block: 'BLOCK',
  Warn: 'WARN',
  Flag: 'FLAG',
} as const;

export const RESTRICTION_SOURCE = {
  Manual: 'MANUAL',
  Threat_Intelligence: 'THREAT_INTELLIGENCE',
  System: 'SYSTEM',
} as const;

export const RESTRICTION_REASON = {
  Invalid_Url: 'INVALID_URL',
  Embedded_Credentials: 'EMBEDDED_CREDENTIALS',
  Policy_Violation: 'POLICY_VIOLATION',
} as const;

export const RESTRICTION_WARNING_CODE = 'URL_SAFETY_WARNING';

export const RESTRICTION_WARNING_MESSAGE =
  'This destination may be unsafe. Proceed with caution.';
