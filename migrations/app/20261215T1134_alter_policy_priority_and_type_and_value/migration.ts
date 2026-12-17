#!/usr/bin/env -S node
import type { Contract as End } from '../../snapshots/3027e3af41517ed115998820f1827ae2a421d694bd02c66419e9f4a495230c20/contract.js';
import endContract from '../../snapshots/3027e3af41517ed115998820f1827ae2a421d694bd02c66419e9f4a495230c20/contract.json' with { type: 'json' };
import type { Contract as Start } from '../../snapshots/aff0e919aecfee99b69583bc2092f49c8f2243b0cd3450463170fce291bcf0ec/contract.js';
import startContract from '../../snapshots/aff0e919aecfee99b69583bc2092f49c8f2243b0cd3450463170fce291bcf0ec/contract.json' with { type: 'json' };
import { Migration, MigrationCLI, sql } from '@prisma/orm-postgres/migration';

export default class M extends Migration<Start, End> {
  override readonly startContractJson = startContract;
  override readonly endContractJson = endContract;

  override get operations() {
    return [
      ...this.renameColumn({
        schema: 'public',
        table: 'RestrictionPolicies',
        column: 'matchValue',
        to: 'value',
      }),
      ...this.renameColumn({
        schema: 'public',
        table: 'RestrictionPolicies',
        column: 'matchType',
        to: 'type',
      }),
      this.dropCheckConstraint({
        schema: 'public',
        table: 'RestrictionPolicies',
        constraint: 'RestrictionPolicies_matchType_check_9785474b',
      }),
      this.addCheckConstraint({
        schema: 'public',
        table: 'RestrictionPolicies',
        constraint: 'RestrictionPolicies_type_check_80abdeec',
        expression: sql`"type" IN ('DOMAIN', 'URL', 'URL_PREFIX', 'RESOURCE', 'IP')`,
      }),
      this.addCheckConstraint({
        schema: 'public',
        table: 'RestrictionPolicies',
        constraint: 'restriction_policy_priority_range_9b28bbd5',
        expression: sql`priority >= 1 AND priority <=1000`,
      }),
    ];
  }
}

MigrationCLI.run(import.meta.url, M);
