import { Module } from '@nestjs/common';
import { PoliciesModule } from './policies/policies.module.js';
import { GroupsModule } from './groups/groups.module.js';

@Module({
  imports: [PoliciesModule, GroupsModule],
})
export class RestrictionsModule {}
