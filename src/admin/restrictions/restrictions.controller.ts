import {
  Body,
  Controller,
  Param,
  Patch,
  Post,
  UseGuards,
} from '@nestjs/common';
import { RestrictionsService } from './restrictions.service.js';
import { CreateRestrictionPolicyDto } from './dtos/create-restriction-policy.dto.js';
import { AdminApiKeyGuard } from '../../common/guards/admin-api-key.guard.js';
import { ApiSecurity } from '@nestjs/swagger';
import { UpdateRestrictionPolicyDto } from './dtos/update-restriction-policy.dto.js';

@Controller('admin/restrictions')
@ApiSecurity('admin-api-key')
@UseGuards(AdminApiKeyGuard)
export class RestrictionsController {
  constructor(private readonly restrictionsService: RestrictionsService) {}

  @Post('policies')
  createPolicy(@Body() body: CreateRestrictionPolicyDto) {
    return this.restrictionsService.createPolicy(body);
  }

  @Patch('policies/:id')
  updatePolicy(
    @Param('id') id: string,
    @Body() body: UpdateRestrictionPolicyDto,
  ) {
    console.log('body', body);
    // return body;
    return this.restrictionsService.updatePolicy(id, body);
  }
}
