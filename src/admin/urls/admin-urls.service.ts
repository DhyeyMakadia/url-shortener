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
} from '../../common/types/urls.types.js';
import { formatUrlResponse } from '../../common/functions.js';
import { GetUrlsQueryDto } from './dtos/get-urls-query.dto.js';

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
    const {
      page,
      limit,
      sortBy,
      order,
      createdFrom,
      createdTo,
      expiresFrom,
      expiresTo,
      ...filtersData
    } = query;

    const createdFromDate = createdFrom
      ? new Date(`${createdFrom}T00:00:00.000Z`)
      : undefined;

    const createdToDate = createdTo
      ? new Date(`${createdTo}T23:59:59.999Z`)
      : undefined;

    if (createdFromDate && createdToDate && createdFromDate > createdToDate) {
      throw new BadRequestException(
        '`createdFrom` cannot be later than `createdTo`.',
      );
    }

    const expiresFromDate = expiresFrom
      ? new Date(`${expiresFrom}T00:00:00.000Z`)
      : undefined;

    const expiresToDate = expiresTo
      ? new Date(`${expiresTo}T23:59:59.999Z`)
      : undefined;

    if (expiresFromDate && expiresToDate && expiresFromDate > expiresToDate) {
      throw new BadRequestException(
        '`expiresFrom` cannot be later than `expiresTo`.',
      );
    }

    const filters: UrlFilters = {
      ...filtersData,
      createdFrom: createdFromDate,
      createdTo: createdToDate,
      expiresFrom: expiresFromDate,
      expiresTo: expiresToDate,
    };

    const [urls, total] = await Promise.all([
      this.urlsRepository.findAll(page, limit, sortBy, order, filters),
      this.urlsRepository.countAll(filters),
    ]);

    const totalPages = Math.ceil(total / limit);

    return {
      data: urls.map((d) => formatUrlResponse(d, this.baseUrl)),
      meta: {
        total,
        page,
        limit,
        totalPages,
        hasNextPage: page < totalPages,
        hasPreviousPage: page > 1 && total > 0,
      },
    };
  }

  async findById(id: string) {
    const url = await this.urlsRepository.findById(id);
    if (!url) {
      throw new NotFoundException('Record not found.');
    }
    return url;
  }

  getStats() {
    return this.urlsRepository.getStats();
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
    const deletedUrl = await this.urlsRepository.deleteById(id, new Date());

    if (!deletedUrl) {
      throw new NotFoundException('Record not found.');
    }

    return {
      id: deletedUrl.id,
      code: deletedUrl.code,
      dateDeleted: deletedUrl.dateDeleted,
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
