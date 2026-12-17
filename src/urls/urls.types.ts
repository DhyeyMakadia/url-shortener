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

export type UrlFilters = {
  status?: 'active' | 'inactive';
  deleted?: boolean;
  search?: string;
  expiryStatus?: 'valid' | 'expiringSoon' | 'expired' | 'never';
  createdTo?: Date;
  createdFrom?: Date;
  expiresFrom?: Date;
  expiresTo?: Date;
};

export type UrlCreateInput = {
  code: string;
  originalUrl: string;
  expiresAt: Date;
  counter: bigint;
  keyVersion: number;
};
