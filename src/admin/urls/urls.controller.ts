import {
  Body,
  Controller,
  Delete,
  Get,
  HttpCode,
  HttpStatus,
  Param,
  ParseUUIDPipe,
  Patch,
  Query,
  UseGuards,
} from '@nestjs/common';
import { UrlsService } from './urls.service.js';
import { AdminApiKeyGuard } from '../../common/guards/admin-api-key.guard.js';
import {
  ApiOperation,
  ApiParam,
  ApiResponse,
  ApiSecurity,
} from '@nestjs/swagger';
import { UpdateUrlDto } from './dtos/update-url.dto.js';
import { ResponseMessage } from '../../common/decorators/http-response.decorators.js';
import { GetUrlsQueryDto } from './dtos/get-urls-query.dto.js';
import { BulkUrlIdsDto } from './dtos/bulk-url-ids.dto.js';
import { Throttle } from '@nestjs/throttler';
import { RATE_LIMITS } from '../../common/constants.js';
import { BulkUpdateStatusDto } from './dtos/bulk-update-status.dto.js';

@Controller({ path: 'admin/urls' })
@ApiSecurity('admin-api-key')
@UseGuards(AdminApiKeyGuard)
@Throttle({ default: RATE_LIMITS.admin })
export class UrlsController {
  constructor(private readonly urlsService: UrlsService) {}

  @Get('stats')
  @HttpCode(HttpStatus.OK)
  @ApiOperation({ summary: 'Get URL statistics' })
  @ApiResponse({
    status: HttpStatus.OK,
    description: 'Returns URL statistics for the admin dashboard.',
  })
  statistics() {
    return this.urlsService.statistics();
  }

  @Get()
  @HttpCode(HttpStatus.OK)
  @ApiOperation({ summary: 'Get all URLs with pagination' })
  @ApiResponse({
    status: HttpStatus.OK,
    description: 'Paginated list of URL records.',
  })
  findAll(@Query() query: GetUrlsQueryDto) {
    return this.urlsService.findAll(query);
  }

  @Get(':id')
  @HttpCode(HttpStatus.OK)
  @ApiOperation({ summary: 'Get URL details by ID' })
  @ApiParam({
    name: 'id',
    description: 'Unique ID of the URL record.',
    example: '550e8400-e29b-41d4-a716-446655440000',
  })
  findById(@Param('id', ParseUUIDPipe) id: string) {
    return this.urlsService.findById(id);
  }

  @Patch('status')
  @HttpCode(HttpStatus.OK)
  @ResponseMessage('URLs status updated successfully.')
  updateStatus(@Body() body: BulkUpdateStatusDto) {
    return this.urlsService.updateStatus(body);
  }

  @Patch('restore')
  @HttpCode(HttpStatus.OK)
  @ResponseMessage('URLs restored successfully.')
  restoreMany(@Body() body: BulkUrlIdsDto) {
    return this.urlsService.restoreMany(body);
  }

  @Patch(':id/restore')
  @HttpCode(HttpStatus.OK)
  @ResponseMessage('URL restored successfully.')
  @ApiParam({
    name: 'id',
    description: 'Unique ID of the URL record.',
    example: '550e8400-e29b-41d4-a716-446655440000',
  })
  restore(@Param('id', ParseUUIDPipe) id: string) {
    return this.urlsService.restore(id);
  }

  @Patch(':id')
  @HttpCode(HttpStatus.OK)
  @ResponseMessage('URL updated successfully.')
  @ApiParam({
    name: 'id',
    description: 'Unique ID of the URL record.',
    example: '550e8400-e29b-41d4-a716-446655440000',
  })
  update(@Param('id', ParseUUIDPipe) id: string, @Body() body: UpdateUrlDto) {
    return this.urlsService.update(id, body);
  }

  @Delete()
  @HttpCode(HttpStatus.OK)
  @ResponseMessage('URLs deleted successfully.')
  deleteMany(@Body() body: BulkUrlIdsDto) {
    return this.urlsService.deleteMany(body);
  }

  @Delete('delete-all')
  @HttpCode(HttpStatus.OK)
  @ResponseMessage('Deleted URLs permanently removed.')
  permanentlyDeleteSoftDeleted() {
    return this.urlsService.purgeDeleted();
  }

  @Delete(':id')
  @HttpCode(HttpStatus.OK)
  @ResponseMessage('URL deleted successfully.')
  @ApiParam({
    name: 'id',
    description: 'Unique ID of the URL record.',
    example: '550e8400-e29b-41d4-a716-446655440000',
  })
  delete(@Param('id', ParseUUIDPipe) id: string) {
    return this.urlsService.delete(id);
  }
}
