#!/usr/bin/env -S node
import type { Contract as End } from '../../snapshots/37fd38f0550aaecd946f409d1ef8d47de760656630467476bc35f97b6083d2ab/contract.js';
import endContract from '../../snapshots/37fd38f0550aaecd946f409d1ef8d47de760656630467476bc35f97b6083d2ab/contract.json' with { type: 'json' };
import type { Contract as Start } from '../../snapshots/e1a7a50283c89dbb3d7ade9895f20fdb0add1501540a45683fb721c11114d4e8/contract.js';
import startContract from '../../snapshots/e1a7a50283c89dbb3d7ade9895f20fdb0add1501540a45683fb721c11114d4e8/contract.json' with { type: 'json' };
import {
  Migration,
  MigrationCLI,
  col,
  lit,
} from '@prisma/orm-postgres/migration';

export default class M extends Migration<Start, End> {
  override readonly startContractJson = startContract;
  override readonly endContractJson = endContract;

  override get operations() {
    return [
      this.addColumn({
        schema: 'public',
        table: 'RestrictionPolicies',
        column: col('deletedByGroup', 'bool', {
          notNull: true,
          default: lit(false),
          codecRef: { codecId: 'pg/bool@1' },
        }),
      }),
    ];
  }
}

MigrationCLI.run(import.meta.url, M);
