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
  Post,
  Query,
  UseGuards,
} from '@nestjs/common';
import { GroupsService } from './groups.service.js';
import { CreateGroupDto } from './dtos/create-group.dto.js';
import { UpdateGroupDto } from './dtos/update-group.dto.js';
import { BulkGroupIdsDto } from './dtos/bulk-group-ids.dto.js';
import { ResponseMessage } from '../../../common/decorators/http-response.decorators.js';
import {
  ApiOperation,
  ApiParam,
  ApiResponse,
  ApiSecurity,
} from '@nestjs/swagger';
import { GetGroupsQueryDto } from './dtos/get-groups-query.dto.js';
import { Throttle } from '@nestjs/throttler';
import { AdminApiKeyGuard } from '../../../common/guards/admin-api-key.guard.js';
import { RATE_LIMITS } from '../../../common/constants.js';

@Controller('admin/restrictions/groups')
@ApiSecurity('admin-api-key')
@UseGuards(AdminApiKeyGuard)
@Throttle({ default: RATE_LIMITS.admin })
export class GroupsController {
  constructor(private readonly groupsService: GroupsService) {}

  @Get('stats')
  @HttpCode(HttpStatus.OK)
  @ApiOperation({ summary: 'Get Group statistics' })
  @ApiResponse({
    status: HttpStatus.OK,
    description: 'Returns Group statistics for the admin dashboard.',
  })
  statistics() {
    return this.groupsService.statistics();
  }

  @Get()
  @HttpCode(HttpStatus.OK)
  @ApiOperation({ summary: 'Get all Groups with pagination' })
  @ApiResponse({
    status: HttpStatus.OK,
    description: 'Paginated list of Groups records.',
  })
  findAll(@Query() query: GetGroupsQueryDto) {
    return this.groupsService.findAll(query);
  }

  @Get(':id')
  @HttpCode(HttpStatus.OK)
  @ApiParam({
    name: 'id',
    description: 'Unique ID of the Group record.',
    example: '550e8400-e29b-41d4-a716-446655440000',
  })
  findById(@Param('id', ParseUUIDPipe) id: string) {
    return this.groupsService.findById(id);
  }

  @Post()
  @HttpCode(HttpStatus.CREATED)
  @ResponseMessage('Restriction group created successfully.')
  create(@Body() body: CreateGroupDto) {
    return this.groupsService.create(body);
  }

  @Patch('restore')
  @HttpCode(HttpStatus.OK)
  @ResponseMessage('Restriction groups restored successfully.')
  restoreMany(@Body() body: BulkGroupIdsDto) {
    return this.groupsService.restoreMany(body);
  }

  @Patch(':id/restore')
  @HttpCode(HttpStatus.OK)
  @ResponseMessage('Restriction group restored successfully.')
  restore(@Param('id', ParseUUIDPipe) id: string) {
    return this.groupsService.restore(id);
  }

  @Patch(':id')
  @HttpCode(HttpStatus.OK)
  @ResponseMessage('Restriction group updated successfully.')
  update(@Param('id', ParseUUIDPipe) id: string, @Body() body: UpdateGroupDto) {
    return this.groupsService.update(id, body);
  }

  @Delete()
  @HttpCode(HttpStatus.OK)
  @ResponseMessage('Restriction groups deleted successfully.')
  deleteMany(@Body() body: BulkGroupIdsDto) {
    return this.groupsService.deleteMany(body);
  }

  @Delete(':id')
  @HttpCode(HttpStatus.OK)
  @ResponseMessage('Restriction group deleted successfully.')
  delete(@Param('id', ParseUUIDPipe) id: string) {
    return this.groupsService.delete(id);
  }
}
