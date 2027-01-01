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
import { PoliciesService } from './policies.service.js';
import { ResponseMessage } from '../../../common/decorators/http-response.decorators.js';
import { AdminApiKeyGuard } from '../../../common/guards/admin-api-key.guard.js';
import { CreatePolicyDto } from './dtos/create-policy.dto.js';
import { GetPoliciesQueryDto } from './dtos/get-policies-query.dto.js';
import { UpdatePolicyDto } from './dtos/update-policy.dto.js';
import { BulkPolicyIdsDto } from './dtos/bulk-policy-ids.dto.js';
import { AssignPoliciesToGroupDto } from './dtos/assign-policies-to-group.dto.js';
import { RATE_LIMITS } from '../../../common/constants.js';
import { Throttle } from '@nestjs/throttler';
import {
  ApiAdmin,
  ApiDocs,
} from '../../../common/decorators/api-docs.decorator.js';
import { BulkUpdateStatusDto } from '../../../common/dtos/bulk-update-status.dto.js';

@Controller('admin/restrictions/policies')
@UseGuards(AdminApiKeyGuard)
@Throttle({ default: RATE_LIMITS.admin })
@ApiAdmin('Restriction Policies')
export class PoliciesController {
  constructor(private readonly policiesService: PoliciesService) {}

  @Get('stats')
  @ApiDocs({ summary: 'Get Policy statistics', ok: 'Policy statistics.' })
  statistics() {
    return this.policiesService.statistics();
  }

  @Get()
  @ApiDocs({
    summary: 'Get all Policies',
    ok: 'Paginated Policies.',
    badRequest: 'Invalid query or date range.',
  })
  findAll(@Query() query: GetPoliciesQueryDto) {
    return this.policiesService.findAll(query);
  }

  @Get(':id')
  @ApiDocs({
    summary: 'Get a Policy (including soft-deleted)',
    ok: 'The Policy.',
    id: true,
    badRequest: 'Invalid ID.',
    notFound: 'Record not found.',
  })
  findById(@Param('id', ParseUUIDPipe) id: string) {
    return this.policiesService.findById(id);
  }

  @Post()
  @ResponseMessage('Restriction policy created successfully.')
  @ApiDocs({
    summary: 'Create a Policy',
    ok: 'Policy created.',
    status: HttpStatus.CREATED,
    badRequest:
      'Invalid body, past expiry, or includeSubdomains on non-DOMAIN.',
    notFound: 'Restriction group not found.',
  })
  create(@Body() body: CreatePolicyDto) {
    return this.policiesService.create(body);
  }

  @Patch('status')
  @ResponseMessage('Restriction policies status updated successfully.')
  @ApiDocs({
    summary: 'Enable or disable multiple policies',
    ok: 'Returns updatedCount.',
    badRequest: 'Invalid body.',
  })
  updateStatus(@Body() body: BulkUpdateStatusDto) {
    return this.policiesService.updateStatus(body);
  }

  @Patch('assign-group')
  @ResponseMessage('Restriction policy group assignment updated successfully.')
  @ApiDocs({
    summary: 'Assign or detach Policies from a Group',
    ok: 'Returns updatedCount.',
    badRequest: 'Invalid body.',
    notFound: 'Restriction group not found.',
  })
  assignGroup(@Body() body: AssignPoliciesToGroupDto) {
    return this.policiesService.assignGroup(body);
  }

  @Patch('restore')
  @ResponseMessage('Restriction policies restored successfully.')
  @ApiDocs({
    summary: 'Restore multiple Policies',
    ok: 'Returns restoredCount.',
    badRequest: 'Invalid body.',
  })
  restoreMany(@Body() body: BulkPolicyIdsDto) {
    return this.policiesService.restoreMany(body);
  }

  @Patch(':id/restore')
  @ResponseMessage('Restriction policy restored successfully.')
  @ApiDocs({
    summary: 'Restore a Policy',
    ok: 'Policy restored.',
    id: true,
    badRequest: 'Invalid ID.',
    notFound: 'Deleted restriction policy not found.',
    conflict: 'Policy was deleted with its group. Restore the group instead.',
  })
  restore(@Param('id', ParseUUIDPipe) id: string) {
    return this.policiesService.restore(id);
  }

  @Patch(':id')
  @ResponseMessage('Restriction policy updated successfully.')
  @ApiDocs({
    summary: 'Update a Policy',
    ok: 'Policy updated.',
    id: true,
    badRequest:
      'Invalid ID, body or value for type, past expiry, includeSubdomains on non-DOMAIN, or no fields.',
    notFound: 'Restriction policy or group not found.',
  })
  update(
    @Param('id', ParseUUIDPipe) id: string,
    @Body() body: UpdatePolicyDto,
  ) {
    return this.policiesService.update(id, body);
  }

  @Delete()
  @ResponseMessage('Restriction policies deleted successfully.')
  @ApiDocs({
    summary: 'Delete multiple Policies',
    ok: 'Returns deletedCount.',
    badRequest: 'Invalid body.',
  })
  deleteMany(@Body() body: BulkPolicyIdsDto) {
    return this.policiesService.deleteMany(body);
  }

  @Delete(':id')
  @ResponseMessage('Restriction policy deleted successfully.')
  @ApiDocs({
    summary: 'Delete a Policy',
    ok: 'Policy deleted.',
    id: true,
    badRequest: 'Invalid ID.',
    notFound: 'Restriction policy not found.',
  })
  delete(@Param('id', ParseUUIDPipe) id: string) {
    return this.policiesService.delete(id);
  }
}
