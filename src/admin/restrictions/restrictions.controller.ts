import {
  Body,
  Controller,
  Get,
  Param,
  Patch,
  Post,
  Query,
  UseGuards,
} from '@nestjs/common';
import { RestrictionsService } from './restrictions.service.js';
import { CreateRestrictionPolicyDto } from './dtos/create-restriction-policy.dto.js';
import { AdminApiKeyGuard } from '../../common/guards/admin-api-key.guard.js';
import { ApiSecurity } from '@nestjs/swagger';
import { UpdateRestrictionPolicyDto } from './dtos/update-restriction-policy.dto.js';
import { GetRestrictionPoliciesQueryDto } from './dtos/get-restriction-policies-query.dto.js';

@Controller('admin/restrictions')
@ApiSecurity('admin-api-key')
@UseGuards(AdminApiKeyGuard)
export class RestrictionsController {
  constructor(private readonly restrictionsService: RestrictionsService) {}

  @Get('policies')
  findAll(@Query() query: GetRestrictionPoliciesQueryDto) {
    return this.restrictionsService.findAll(query);
  }

  @Post('policies')
  createPolicy(@Body() body: CreateRestrictionPolicyDto) {
    return this.restrictionsService.createPolicy(body);
  }

  @Patch('policies/:id')
  updatePolicy(
    @Param('id') id: string,
    @Body() body: UpdateRestrictionPolicyDto,
  ) {
    return this.restrictionsService.updatePolicy(id, body);
  }
}
