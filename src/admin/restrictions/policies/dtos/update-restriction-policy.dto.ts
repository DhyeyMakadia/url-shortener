import { PartialType } from '@nestjs/swagger';
import { CreateRestrictionPolicyDto } from './create-restriction-policy.dto.js';

export class UpdateRestrictionPolicyDto extends PartialType(
  CreateRestrictionPolicyDto,
  { skipNullProperties: false },
) {}
