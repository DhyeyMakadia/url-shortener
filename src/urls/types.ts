export type UpdateUrlData = {
  originalUrl?: string;
  isActive?: boolean;
  expiresAt?: Date | null;
};

export type UpdateUrlInput = {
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
