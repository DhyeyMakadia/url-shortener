#!/usr/bin/env -S node
import type { Contract as Start } from '../../snapshots/43b2153e0f7f92fe0f045e3789429b0adedf2213cf4c49386569c188a2990302/contract.js';
import startContract from '../../snapshots/43b2153e0f7f92fe0f045e3789429b0adedf2213cf4c49386569c188a2990302/contract.json' with { type: 'json' };
import type { Contract as End } from '../../snapshots/5f6304f42eb60c02152c147ccc36de12bdbdd50dc27012bcae3f92b8c7d034b4/contract.js';
import endContract from '../../snapshots/5f6304f42eb60c02152c147ccc36de12bdbdd50dc27012bcae3f92b8c7d034b4/contract.json' with { type: 'json' };
import { Migration, MigrationCLI, col } from '@prisma/orm-postgres/migration';

export default class M extends Migration<Start, End> {
  override readonly startContractJson = startContract;
  override readonly endContractJson = endContract;

  override get operations() {
    return [
      this.addColumn({
        schema: 'public',
        table: 'Urls',
        column: col('dateDeleted', 'timestamptz(3)', {
          codecRef: {
            codecId: 'pg/timestamptz-date@1',
            typeParams: { precision: 3 },
          },
        }),
      }),
    ];
  }
}

MigrationCLI.run(import.meta.url, M);
