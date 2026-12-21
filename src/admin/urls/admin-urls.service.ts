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
import { formatUrlResponse } from '../../common/functions.js';
import { GetUrlsQueryDto } from './dtos/get-urls-query.dto.js';
import { buildDateRange } from '../../common/utils/date-range.util.js';

@Injectable()
export class AdminUrlsService {
  private readonly baseUrl: string;
  constructor(
    private readonly urlsRepository: UrlsRepository,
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

    const result = await this.urlsRepository.findAll(filters);

    return {
      data: result.data.map((url) => formatUrlResponse(url, this.baseUrl)),
      pagination: result.pagination,
    };
  }

  async findById(id: string) {
    const url = await this.urlsRepository.findById(id);
    if (!url) {
      throw new NotFoundException('Record not found.');
    }
    return url;
  }

  statistics() {
    return this.urlsRepository.statistics();
  }

  async update(id: string, updates: UrlUpdateInput) {
    const data = this.buildUpdateData(updates);

    const existingUrl = await this.urlsRepository.findById(id);

    if (!existingUrl || existingUrl.dateDeleted !== null) {
      throw new NotFoundException('Record not found.');
    }

    const updatedData = await this.urlsRepository
      .updateById(existingUrl.id, data)
      .catch((error: unknown) => {
        if (isUniqueConstraintViolation(error, 'Urls_originalUrl_key')) {
          throw new ConflictException(
            'Another URL record already uses this destination.',
          );
        }
        throw error;
      });

    if (!updatedData) {
      throw new NotFoundException('Record not found.');
    }

    return formatUrlResponse(updatedData, this.baseUrl);
  }

  async delete(id: string) {
    const existingUrl = await this.urlsRepository.findById(id);

    if (!existingUrl || existingUrl.dateDeleted !== null) {
      throw new NotFoundException('Record not found.');
    }

    const deleted = await this.urlsRepository.deleteById(id, new Date());

    if (!deleted) {
      throw new NotFoundException('Record not found.');
    }

    return {
      id: deleted.id,
      code: deleted.code,
      originalUrl: deleted.originalUrl,
      dateDeleted: deleted.dateDeleted,
    };
  }

  async purgeDeleted() {
    const deletedCount = await this.urlsRepository.purgeDeleted();
    return { deletedCount };
  }

  async restore(id: string) {
    const existingUrl = await this.urlsRepository.findById(id);

    if (!existingUrl || existingUrl.dateDeleted === null) {
      throw new NotFoundException('Record not found.');
    }

    const restoredUrl = await this.urlsRepository.restoreById(existingUrl.id);

    if (!restoredUrl) {
      throw new NotFoundException('Record not found.');
    }

    return formatUrlResponse(restoredUrl, this.baseUrl);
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
