import type {
  BaseListFilters,
  ExpiryListFilters,
} from '../common/types/list-filters.types.js';

export type UrlUpdateData = {
  originalUrl?: string;
  isActive?: boolean;
  expiresAt?: Date | null;
};

export type UrlUpdateInput = {
  url?: string;
  isActive?: boolean;
  expiresAt?: string | null;
};

export type UrlResponse = {
  id: string;
  code: string;
  originalUrl: string;
  isActive: boolean;
  expiresAt: Date | null;
  shortUrl: string;
};

export type UrlSortBy = 'createdAt' | 'updatedAt' | 'expiresAt' | 'code';

export type UrlFilters = BaseListFilters<UrlSortBy> & ExpiryListFilters;

export type UrlCreateInput = {
  code: string;
  originalUrl: string;
  expiresAt: Date;
  counter: bigint;
  keyVersion: number;
};
