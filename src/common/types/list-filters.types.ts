export interface BaseListFilters<TSortBy extends string> {
  page: number;
  limit: number;
  sortBy: TSortBy;
  order: SortOrder;

  search?: string;
  status?: 'active' | 'inactive';
  deleted?: boolean;

  expiryStatus?: ExpiryStatus;

  createdFrom?: Date;
  createdTo?: Date;
  expiresFrom?: Date;
  expiresTo?: Date;
}

export type SortOrder = 'asc' | 'desc';

export type ExpiryStatus = 'valid' | 'expired' | 'expiringSoon' | 'never';
