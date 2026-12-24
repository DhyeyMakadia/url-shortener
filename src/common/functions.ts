import { Scalars } from '@prisma/orm-postgres/contract-types';
import { Models } from '../prisma/contract.js';
import { UrlResponse } from '../urls/urls.types.js';

export function addDays(date: Date, days: number): Date {
  return new Date(date.getTime() + days * 24 * 60 * 60 * 1000);
}

export const trim = ({ value }: { value: unknown }) => {
  return typeof value === 'string' ? value.trim() : value;
};

export const formatUrlResponse = (
  data: Scalars<Models.public_Urls>,
  baseUrl: string,
): UrlResponse => {
  return {
    id: data.id,
    code: data.code,
    expiresAt: data.expiresAt,
    isActive: data.isActive,
    originalUrl: data.originalUrl,
    shortUrl: `${baseUrl}/${data.code}`,
  };
};

export function serializeBigInt(_key: string, value: unknown) {
  return typeof value === 'bigint' ? value.toString() : value;
}

export const sleep = (ms: number) => {
  return new Promise((resolve) => setTimeout(resolve, ms));
};
