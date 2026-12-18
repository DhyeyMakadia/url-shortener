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
import { RestrictionsService } from './restrictions.service.js';
import { CreateRestrictionPolicyDto } from './dtos/create-restriction-policy.dto.js';
import { AdminApiKeyGuard } from '../../common/guards/admin-api-key.guard.js';
import {
  ApiOperation,
  ApiParam,
  ApiResponse,
  ApiSecurity,
} from '@nestjs/swagger';
import { UpdateRestrictionPolicyDto } from './dtos/update-restriction-policy.dto.js';
import { GetRestrictionPoliciesQueryDto } from './dtos/get-restriction-policies-query.dto.js';
import { ResponseMessage } from '../../common/decorators/http-response.decorators.js';

@Controller('admin/restrictions')
@ApiSecurity('admin-api-key')
@UseGuards(AdminApiKeyGuard)
export class RestrictionsController {
  constructor(private readonly restrictionsService: RestrictionsService) {}

  @Get('policies/stats')
  @HttpCode(HttpStatus.OK)
  @ApiOperation({ summary: 'Get Policy statistics' })
  @ApiResponse({
    status: HttpStatus.OK,
    description: 'Returns Policy statistics for the admin dashboard.',
  })
  getPolicyStats() {
    return this.restrictionsService.getPolicyStats();
  }

  @Get('policies')
  @HttpCode(HttpStatus.OK)
  @ApiOperation({ summary: 'Get all Policies with pagination' })
  @ApiResponse({
    status: HttpStatus.OK,
    description: 'Paginated list of Policies records.',
  })
  findAll(@Query() query: GetRestrictionPoliciesQueryDto) {
    return this.restrictionsService.findAll(query);
  }

  @Get('policies/:id')
  @HttpCode(HttpStatus.OK)
  @ApiParam({
    name: 'id',
    description: 'Unique ID of the Policy record.',
    example: '550e8400-e29b-41d4-a716-446655440000',
  })
  findPolicyById(@Param('id', ParseUUIDPipe) id: string) {
    return this.restrictionsService.findById(id);
  }

  @Post('policies')
  @HttpCode(HttpStatus.CREATED)
  createPolicy(@Body() body: CreateRestrictionPolicyDto) {
    return this.restrictionsService.createPolicy(body);
  }

  @Patch('policies/:id')
  @HttpCode(HttpStatus.OK)
  @ResponseMessage('URL updated successfully.')
  @ApiParam({
    name: 'id',
    description: 'Unique ID of the Policy record.',
    example: '550e8400-e29b-41d4-a716-446655440000',
  })
  updatePolicy(
    @Param('id', ParseUUIDPipe) id: string,
    @Body() body: UpdateRestrictionPolicyDto,
  ) {
    return this.restrictionsService.updatePolicy(id, body);
  }

  @Delete('policies/:id')
  @HttpCode(HttpStatus.OK)
  @ResponseMessage('URL deleted successfully.')
  @ApiParam({
    name: 'id',
    description: 'Unique ID of the Policy record.',
    example: '550e8400-e29b-41d4-a716-446655440000',
  })
  deletePolicy(@Param('id', ParseUUIDPipe) id: string) {
    return this.restrictionsService.deletePolicy(id);
  }

  @Patch('policies/:id/restore')
  @HttpCode(HttpStatus.OK)
  @ResponseMessage('URL restored successfully.')
  @ApiParam({
    name: 'id',
    description: 'Unique ID of the Policy record.',
    example: '550e8400-e29b-41d4-a716-446655440000',
  })
  restorePolicy(@Param('id', ParseUUIDPipe) id: string) {
    return this.restrictionsService.restorePolicy(id);
  }
}
