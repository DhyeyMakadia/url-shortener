import { isIP } from 'node:net';
import { domainToASCII } from 'node:url';

export function normalizeDomain(input: string): string {
  const value = input.trim().toLowerCase();

  // Accept a full URL or a plain domain.
  let hostname: string;

  try {
    hostname = value.includes('://')
      ? new URL(value).hostname
      : value.split('/')[0].split(':')[0];
  } catch {
    throw new Error('Invalid domain.');
  }

  const domain = domainToASCII(hostname);

  if (
    !domain ||
    domain.length > 253 ||
    isIP(domain) !== 0 ||
    !domain.includes('.') ||
    domain
      .split('.')
      .some(
        (label) =>
          !label ||
          label.length > 63 ||
          !/^[a-z0-9](?:[a-z0-9-]*[a-z0-9])?$/.test(label),
      )
  ) {
    throw new Error('Invalid domain.');
  }

  return domain;
}
