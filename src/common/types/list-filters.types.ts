export interface BaseListFilters<TSortBy extends string> {
  page: number;
  limit: number;
  sortBy: TSortBy;
  order: SortOrder;

  search?: string;
  status?: 'active' | 'inactive';
  deleted?: boolean;

  createdFrom?: Date;
  createdTo?: Date;
}

export type SortOrder = 'asc' | 'desc';

export type ExpiryStatus = 'valid' | 'expired' | 'expiringSoon' | 'never';

export interface ExpiryListFilters {
  expiryStatus?: ExpiryStatus;
  expiresFrom?: Date;
  expiresTo?: Date;
}
