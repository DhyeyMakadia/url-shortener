import {
  Body,
  Controller,
  Delete,
  Get,
  Param,
  ParseUUIDPipe,
  Patch,
  Query,
  UseGuards,
} from '@nestjs/common';
import { UrlsService } from './urls.service.js';
import { AdminApiKeyGuard } from '../../common/guards/admin-api-key.guard.js';
import { UpdateUrlDto } from './dtos/update-url.dto.js';
import { ResponseMessage } from '../../common/decorators/http-response.decorators.js';
import { GetUrlsQueryDto } from './dtos/get-urls-query.dto.js';
import { BulkUrlIdsDto } from './dtos/bulk-url-ids.dto.js';
import { Throttle } from '@nestjs/throttler';
import { RATE_LIMITS } from '../../common/constants.js';
import { BulkUpdateStatusDto } from '../../common/dtos/bulk-update-status.dto.js';
import {
  ApiAdmin,
  ApiDocs,
} from '../../common/decorators/api-docs.decorator.js';

@Controller({ path: 'admin/urls' })
@UseGuards(AdminApiKeyGuard)
@Throttle({ default: RATE_LIMITS.admin })
@ApiAdmin('Admin URLs')
export class UrlsController {
  constructor(private readonly urlsService: UrlsService) {}

  @Get('stats')
  @ApiDocs({ summary: 'Get URL statistics', ok: 'URL statistics.' })
  statistics() {
    return this.urlsService.statistics();
  }

  @Get()
  @ApiDocs({
    summary: 'Get all URLs',
    ok: 'Paginated URLs.',
    badRequest: 'Invalid query or date range.',
  })
  findAll(@Query() query: GetUrlsQueryDto) {
    return this.urlsService.findAll(query);
  }

  @Get(':id')
  @ApiDocs({
    summary: 'Get a URL (including soft-deleted)',
    ok: 'The URL.',
    id: true,
    badRequest: 'Invalid ID.',
    notFound: 'Record not found.',
  })
  findById(@Param('id', ParseUUIDPipe) id: string) {
    return this.urlsService.findById(id);
  }

  @Patch('status')
  @ResponseMessage('URLs status updated successfully.')
  @ApiDocs({
    summary: 'Enable or disable multiple URLs',
    ok: 'Returns updatedCount.',
    badRequest: 'Invalid body.',
  })
  updateStatus(@Body() body: BulkUpdateStatusDto) {
    return this.urlsService.updateStatus(body);
  }

  @Patch('restore')
  @ResponseMessage('URLs restored successfully.')
  @ApiDocs({
    summary: 'Restore multiple URLs',
    ok: 'Returns restoredCount.',
    badRequest: 'Invalid body.',
  })
  restoreMany(@Body() body: BulkUrlIdsDto) {
    return this.urlsService.restoreMany(body);
  }

  @Patch(':id/restore')
  @ResponseMessage('URL restored successfully.')
  @ApiDocs({
    summary: 'Restore a URL',
    ok: 'URL restored.',
    id: true,
    badRequest: 'Invalid ID.',
    notFound: 'Record not found.',
  })
  restore(@Param('id', ParseUUIDPipe) id: string) {
    return this.urlsService.restore(id);
  }

  @Patch(':id')
  @ResponseMessage('URL updated successfully.')
  @ApiDocs({
    summary: 'Update a URL',
    ok: 'URL updated.',
    id: true,
    badRequest: 'Invalid ID or body, past expiry, or no fields.',
    notFound: 'Record not found.',
    conflict: 'Another URL record already uses this destination.',
    forbidden: 'Destination URL is blocked by a restriction policy.',
  })
  update(@Param('id', ParseUUIDPipe) id: string, @Body() body: UpdateUrlDto) {
    return this.urlsService.update(id, body);
  }

  @Delete()
  @ResponseMessage('URLs deleted successfully.')
  @ApiDocs({
    summary: 'Soft-delete multiple URLs',
    ok: 'Returns deletedCount.',
    badRequest: 'Invalid body.',
  })
  deleteMany(@Body() body: BulkUrlIdsDto) {
    return this.urlsService.deleteMany(body);
  }

  @Delete('delete-all')
  @ResponseMessage('Deleted URLs permanently removed.')
  @ApiDocs({
    summary: 'Permanently delete all soft-deleted URLs',
    ok: 'Returns deletedCount.',
  })
  permanentlyDeleteSoftDeleted() {
    return this.urlsService.purgeDeleted();
  }

  @Delete(':id')
  @ResponseMessage('URL deleted successfully.')
  @ApiDocs({
    summary: 'Soft-delete a URL',
    ok: 'URL deleted.',
    id: true,
    badRequest: 'Invalid ID.',
    notFound: 'Record not found.',
  })
  delete(@Param('id', ParseUUIDPipe) id: string) {
    return this.urlsService.delete(id);
  }
}
