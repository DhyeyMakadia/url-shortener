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
import { CreateRestrictionPolicyDto } from './dtos/create-restriction-policy.dto.js';
import { GetRestrictionPoliciesQueryDto } from './dtos/get-restriction-policies-query.dto.js';
import { UpdateRestrictionPolicyDto } from './dtos/update-restriction-policy.dto.js';

@Controller('admin/restrictions/policies')
@ApiSecurity('admin-api-key')
@UseGuards(AdminApiKeyGuard)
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
  findAll(@Query() query: GetRestrictionPoliciesQueryDto) {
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
  create(@Body() body: CreateRestrictionPolicyDto) {
    return this.policiesService.create(body);
  }

  @Patch(':id')
  @HttpCode(HttpStatus.OK)
  @ResponseMessage('URL updated successfully.')
  @ApiParam({
    name: 'id',
    description: 'Unique ID of the Policy record.',
    example: '550e8400-e29b-41d4-a716-446655440000',
  })
  update(
    @Param('id', ParseUUIDPipe) id: string,
    @Body() body: UpdateRestrictionPolicyDto,
  ) {
    return this.policiesService.update(id, body);
  }

  @Delete(':id')
  @HttpCode(HttpStatus.OK)
  @ResponseMessage('URL deleted successfully.')
  @ApiParam({
    name: 'id',
    description: 'Unique ID of the Policy record.',
    example: '550e8400-e29b-41d4-a716-446655440000',
  })
  delete(@Param('id', ParseUUIDPipe) id: string) {
    return this.policiesService.delete(id);
  }

  @Patch(':id/restore')
  @HttpCode(HttpStatus.OK)
  @ResponseMessage('URL restored successfully.')
  @ApiParam({
    name: 'id',
    description: 'Unique ID of the Policy record.',
    example: '550e8400-e29b-41d4-a716-446655440000',
  })
  restore(@Param('id', ParseUUIDPipe) id: string) {
    return this.policiesService.restore(id);
  }
}
