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
import { AdminUrlsService } from './admin-urls.service.js';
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

@Controller({ path: 'admin/urls' })
@ApiSecurity('admin-api-key')
@UseGuards(AdminApiKeyGuard)
export class AdminUrlsController {
  constructor(private readonly adminUrlsService: AdminUrlsService) {}

  @Get('stats')
  @HttpCode(HttpStatus.OK)
  @ApiOperation({ summary: 'Get URL statistics' })
  @ApiResponse({
    status: HttpStatus.OK,
    description: 'Returns URL statistics for the admin dashboard.',
  })
  statistics() {
    return this.adminUrlsService.statistics();
  }

  @Get()
  @HttpCode(HttpStatus.OK)
  @ApiOperation({ summary: 'Get all URLs with pagination' })
  @ApiResponse({
    status: HttpStatus.OK,
    description: 'Paginated list of URL records.',
  })
  findAll(@Query() query: GetUrlsQueryDto) {
    return this.adminUrlsService.findAll(query);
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
    return this.adminUrlsService.findById(id);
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
    return this.adminUrlsService.update(id, body);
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
    return this.adminUrlsService.delete(id);
  }

  @Delete('delete-all')
  @HttpCode(HttpStatus.OK)
  @ResponseMessage('Deleted URLs permanently removed.')
  permanentlyDeleteSoftDeleted() {
    return this.adminUrlsService.purgeDeleted();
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
    return this.adminUrlsService.restore(id);
  }
}
