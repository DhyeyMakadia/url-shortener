import {
  BadRequestException,
  ConflictException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { UrlsRepository } from '../../urls/urls.repository.js';
import { isUniqueConstraintViolation } from '../../common/utils/database-error.util.js';
import { ConfigService } from '@nestjs/config';
import type {
  UrlUpdateData,
  UrlUpdateInput,
  UrlFilters,
} from '../../urls/urls.types.js';
import { GetUrlsQueryDto } from './dtos/get-urls-query.dto.js';
import { buildDateRange } from '../../common/utils/date-range.util.js';
import { BulkUrlIdsDto } from './dtos/bulk-url-ids.dto.js';
import { UrlRedirectCacheService } from '../../urls/url-redirect-cache.service.js';
import { BulkUpdateStatusDto } from '../../common/dtos/bulk-update-status.dto.js';
import { UrlSafetyService } from '../../url-safety/url-safety.service.js';

@Injectable()
export class UrlsService {
  private readonly baseUrl: string;
  constructor(
    private readonly urlsRepository: UrlsRepository,
    private readonly urlRedirectCache: UrlRedirectCacheService,
    private readonly urlSafetyService: UrlSafetyService,
    configService: ConfigService,
  ) {
    this.baseUrl = configService.getOrThrow<string>('BASE_URL');
  }

  async findAll(query: GetUrlsQueryDto) {
    const createdRange = buildDateRange(
      query.createdFrom,
      query.createdTo,
      'Created date',
    );
    const expiryRange = buildDateRange(
      query.expiresFrom,
      query.expiresTo,
      'Expiry date',
    );

    const filters: UrlFilters = {
      ...query,
      createdFrom: createdRange.from,
      createdTo: createdRange.to,
      expiresFrom: expiryRange.from,
      expiresTo: expiryRange.to,
    };

    return this.urlsRepository.findAll(filters);
  }

  async findById(id: string) {
    const response = await this.urlsRepository.findById(id);
    if (!response) throw new NotFoundException('Record not found.');
    return response;
  }

  async statistics() {
    return this.urlsRepository.statistics();
  }

  async update(id: string, updates: UrlUpdateInput) {
    const existing = await this.urlsRepository.findById(id);

    if (!existing || existing.dateDeleted) {
      throw new NotFoundException('Record not found.');
    }

    const data = this.buildUpdateData(updates);

    if (
      data.originalUrl !== undefined &&
      data.originalUrl !== existing.originalUrl
    ) {
      this.urlSafetyService.enforceUrlSafety(data.originalUrl, 'SAVE');
    }

    const updated = await this.urlsRepository
      .updateById(existing.id, data)
      .catch((error: unknown) => {
        if (isUniqueConstraintViolation(error, 'Urls_originalUrl_key')) {
          throw new ConflictException(
            'Another URL record already uses this destination.',
          );
        }
        throw error;
      });

    if (!updated) {
      throw new NotFoundException('Record not found.');
    }

    await this.urlRedirectCache.invalidate(existing.code);

    return updated;
  }

  async updateStatus({ ids, isActive }: BulkUpdateStatusDto) {
    const codes = await this.urlsRepository.findCodesByIds(ids);

    const updatedCount = await this.urlsRepository.updateStatus(ids, isActive);

    await this.urlRedirectCache.invalidateAll(codes);
    return { updatedCount };
  }

  async delete(id: string) {
    const existing = await this.urlsRepository.findById(id);

    if (!existing || existing.dateDeleted) {
      throw new NotFoundException('Record not found.');
    }

    const deleted = await this.urlsRepository.deleteById(id, new Date());

    if (!deleted) {
      throw new NotFoundException('Record not found.');
    }

    await this.urlRedirectCache.invalidate(existing.code);

    return deleted;
  }

  async deleteMany({ ids }: BulkUrlIdsDto) {
    const codes = await this.urlsRepository.findCodesByIds(ids);

    const deletedCount = await this.urlsRepository.deleteMany(ids, new Date());

    await this.urlRedirectCache.invalidateAll(codes);
    return { deletedCount };
  }

  async purgeDeleted() {
    const deletedCount = await this.urlsRepository.purgeDeleted();
    return { deletedCount };
  }

  async restore(id: string) {
    const existing = await this.urlsRepository.findById(id);

    if (!existing || existing.dateDeleted === null) {
      throw new NotFoundException('Record not found.');
    }

    const restored = await this.urlsRepository.restoreById(existing.id);

    if (!restored) {
      throw new NotFoundException('Record not found.');
    }

    await this.urlRedirectCache.invalidate(existing.code);

    return restored;
  }

  async restoreMany({ ids }: BulkUrlIdsDto) {
    const codes = await this.urlsRepository.findCodesByIds(ids, {
      deleted: true,
    });

    const restoredCount = await this.urlsRepository.restoreMany(ids);

    await this.urlRedirectCache.invalidateAll(codes);
    return { restoredCount };
  }

  private buildUpdateData({
    url,
    isActive,
    expiresAt,
  }: UrlUpdateInput): UrlUpdateData {
    const data: UrlUpdateData = {};

    if (url !== undefined) {
      data.originalUrl = url;
    }

    if (isActive !== undefined) {
      data.isActive = isActive;
    }

    if (expiresAt !== undefined) {
      const date = expiresAt === null ? null : new Date(expiresAt);
      if (date && date <= new Date()) {
        throw new BadRequestException('Expiry date must be a future date.');
      }
      data.expiresAt = date;
    }

    if (Object.keys(data).length === 0) {
      throw new BadRequestException(
        'At least one field must be provided for update.',
      );
    }

    return data;
  }
}
