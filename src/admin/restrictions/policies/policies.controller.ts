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
import { PoliciesService } from './policies.service.js';
import {
  ApiSecurity,
  ApiOperation,
  ApiResponse,
  ApiParam,
} from '@nestjs/swagger';
import { ResponseMessage } from '../../../common/decorators/http-response.decorators.js';
import { AdminApiKeyGuard } from '../../../common/guards/admin-api-key.guard.js';
import { CreatePolicyDto } from './dtos/create-policy.dto.js';
import { GetPoliciesQueryDto } from './dtos/get-policies-query.dto.js';
import { UpdatePolicyDto } from './dtos/update-policy.dto.js';
import { BulkPolicyIdsDto } from './dtos/bulk-policy-ids.dto.js';
import { AssignPoliciesToGroupDto } from './dtos/assign-policies-to-group.dto.js';
import { RATE_LIMITS } from '../../../common/constants.js';
import { Throttle } from '@nestjs/throttler';

@Controller('admin/restrictions/policies')
@ApiSecurity('admin-api-key')
@UseGuards(AdminApiKeyGuard)
@Throttle({ default: RATE_LIMITS.admin })
export class PoliciesController {
  constructor(private readonly policiesService: PoliciesService) {}

  @Get('stats')
  @HttpCode(HttpStatus.OK)
  @ApiOperation({ summary: 'Get Policy statistics' })
  @ApiResponse({
    status: HttpStatus.OK,
    description: 'Returns Policy statistics for the admin dashboard.',
  })
  statistics() {
    return this.policiesService.statistics();
  }

  @Get()
  @HttpCode(HttpStatus.OK)
  @ApiOperation({ summary: 'Get all Policies with pagination' })
  @ApiResponse({
    status: HttpStatus.OK,
    description: 'Paginated list of Policies records.',
  })
  findAll(@Query() query: GetPoliciesQueryDto) {
    return this.policiesService.findAll(query);
  }

  @Get(':id')
  @HttpCode(HttpStatus.OK)
  @ApiParam({
    name: 'id',
    description: 'Unique ID of the Policy record.',
    example: '550e8400-e29b-41d4-a716-446655440000',
  })
  findById(@Param('id', ParseUUIDPipe) id: string) {
    return this.policiesService.findById(id);
  }

  @Post()
  @HttpCode(HttpStatus.CREATED)
  create(@Body() body: CreatePolicyDto) {
    return this.policiesService.create(body);
  }

  @Patch('assign-group')
  updateMany(@Body() body: AssignPoliciesToGroupDto) {
    return this.policiesService.assignGroup(body);
  }

  @Patch('restore')
  @HttpCode(HttpStatus.OK)
  @ResponseMessage('Restriction policies restored successfully.')
  restoreMany(@Body() body: BulkPolicyIdsDto) {
    return this.policiesService.restoreMany(body);
  }

  @Patch(':id/restore')
  @HttpCode(HttpStatus.OK)
  @ResponseMessage('Restriction policy restored successfully.')
  @ApiParam({
    name: 'id',
    description: 'Unique ID of the Policy record.',
    example: '550e8400-e29b-41d4-a716-446655440000',
  })
  restore(@Param('id', ParseUUIDPipe) id: string) {
    return this.policiesService.restore(id);
  }

  @Patch(':id')
  @HttpCode(HttpStatus.OK)
  @ResponseMessage('Restriction policy updated successfully.')
  @ApiParam({
    name: 'id',
    description: 'Unique ID of the Policy record.',
    example: '550e8400-e29b-41d4-a716-446655440000',
  })
  update(
    @Param('id', ParseUUIDPipe) id: string,
    @Body() body: UpdatePolicyDto,
  ) {
    return this.policiesService.update(id, body);
  }

  @Delete()
  @HttpCode(HttpStatus.OK)
  @ResponseMessage('Restriction policies deleted successfully.')
  deleteMany(@Body() body: BulkPolicyIdsDto) {
    return this.policiesService.deleteMany(body);
  }

  @Delete(':id')
  @HttpCode(HttpStatus.OK)
  @ResponseMessage('Restriction policy deleted successfully.')
  @ApiParam({
    name: 'id',
    description: 'Unique ID of the Policy record.',
    example: '550e8400-e29b-41d4-a716-446655440000',
  })
  delete(@Param('id', ParseUUIDPipe) id: string) {
    return this.policiesService.delete(id);
  }
}
