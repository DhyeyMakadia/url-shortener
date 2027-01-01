import {
  Body,
  Controller,
  Delete,
  Get,
  HttpStatus,
  Param,
  ParseUUIDPipe,
  Patch,
  Post,
  Query,
  UseGuards,
} from '@nestjs/common';
import { GroupsService } from './groups.service.js';
import { CreateGroupDto } from './dtos/create-group.dto.js';
import { UpdateGroupDto } from './dtos/update-group.dto.js';
import { BulkGroupIdsDto } from './dtos/bulk-group-ids.dto.js';
import { ResponseMessage } from '../../../common/decorators/http-response.decorators.js';
import { GetGroupsQueryDto } from './dtos/get-groups-query.dto.js';
import { Throttle } from '@nestjs/throttler';
import { AdminApiKeyGuard } from '../../../common/guards/admin-api-key.guard.js';
import { RATE_LIMITS } from '../../../common/constants.js';
import {
  ApiAdmin,
  ApiDocs,
} from '../../../common/decorators/api-docs.decorator.js';
import { BulkUpdateStatusDto } from '../../../common/dtos/bulk-update-status.dto.js';

@Controller('admin/restrictions/groups')
@UseGuards(AdminApiKeyGuard)
@Throttle({ default: RATE_LIMITS.admin })
@ApiAdmin('Restriction Groups')
export class GroupsController {
  constructor(private readonly groupsService: GroupsService) {}

  @Get('stats')
  @ApiDocs({ summary: 'Get Group statistics', ok: 'Group statistics.' })
  statistics() {
    return this.groupsService.statistics();
  }

  @Get()
  @ApiDocs({
    summary: 'Get all Groups',
    ok: 'Paginated Groups.',
    badRequest: 'Invalid query or date range.',
  })
  findAll(@Query() query: GetGroupsQueryDto) {
    return this.groupsService.findAll(query);
  }

  @Get(':id')
  @ApiDocs({
    summary: 'Get a Group (including soft-deleted)',
    ok: 'The Group.',
    id: true,
    badRequest: 'Invalid ID.',
    notFound: 'Record not found.',
  })
  findById(@Param('id', ParseUUIDPipe) id: string) {
    return this.groupsService.findById(id);
  }

  @Post()
  @ResponseMessage('Restriction group created successfully.')
  @ApiDocs({
    summary: 'Create a Group',
    ok: 'Group created.',
    status: HttpStatus.CREATED,
    badRequest: 'Invalid body.',
    conflict: 'Group name already exists.',
  })
  create(@Body() body: CreateGroupDto) {
    return this.groupsService.create(body);
  }

  @Patch('status')
  @ResponseMessage('Restriction groups status updated successfully.')
  @ApiDocs({
    summary: 'Enable or disable multiple groups',
    ok: 'Returns updatedCount.',
    badRequest: 'Invalid body.',
  })
  updateStatus(@Body() body: BulkUpdateStatusDto) {
    return this.groupsService.updateStatus(body);
  }

  @Patch('restore')
  @ResponseMessage('Restriction groups restored successfully.')
  @ApiDocs({
    summary: 'Restore multiple Groups',
    ok: 'Restored counts.',
    badRequest: 'Invalid body.',
  })
  restoreMany(@Body() body: BulkGroupIdsDto) {
    return this.groupsService.restoreMany(body);
  }

  @Patch(':id/restore')
  @ResponseMessage('Restriction group restored successfully.')
  @ApiDocs({
    summary: 'Restore a Group',
    ok: 'Group restored.',
    id: true,
    badRequest: 'Invalid ID.',
    notFound: 'Deleted restriction group not found.',
  })
  restore(@Param('id', ParseUUIDPipe) id: string) {
    return this.groupsService.restore(id);
  }

  @Patch(':id')
  @ResponseMessage('Restriction group updated successfully.')
  @ApiDocs({
    summary: 'Update a Group',
    ok: 'Group updated.',
    id: true,
    badRequest: 'Invalid ID or body, or no fields.',
    notFound: 'Restriction group not found.',
    conflict: 'Group name already exists.',
  })
  update(@Param('id', ParseUUIDPipe) id: string, @Body() body: UpdateGroupDto) {
    return this.groupsService.update(id, body);
  }

  @Delete()
  @ResponseMessage('Restriction groups deleted successfully.')
  @ApiDocs({
    summary: 'Delete multiple Groups',
    ok: 'Deleted counts.',
    badRequest: 'Invalid body.',
  })
  deleteMany(@Body() body: BulkGroupIdsDto) {
    return this.groupsService.deleteMany(body);
  }

  @Delete(':id')
  @ResponseMessage('Restriction group deleted successfully.')
  @ApiDocs({
    summary: 'Delete a Group',
    ok: 'Group deleted.',
    id: true,
    badRequest: 'Invalid ID.',
    notFound: 'Restriction group not found.',
  })
  delete(@Param('id', ParseUUIDPipe) id: string) {
    return this.groupsService.delete(id);
  }
}
