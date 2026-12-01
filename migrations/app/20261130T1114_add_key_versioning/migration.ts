#!/usr/bin/env -S node
import type { Contract as Start } from '../../snapshots/1ef6ca6f47927854ceaf1c0a9c2fedb24ba170490bae7d69ca58ab8f7d08b8d2/contract.js';
import startContract from '../../snapshots/1ef6ca6f47927854ceaf1c0a9c2fedb24ba170490bae7d69ca58ab8f7d08b8d2/contract.json' with { type: 'json' };
import type { Contract as End } from '../../snapshots/2680beeb46355e3ad99510ea1beb9f0292458d71411f4f5bc03048ee0cfd24f9/contract.js';
import endContract from '../../snapshots/2680beeb46355e3ad99510ea1beb9f0292458d71411f4f5bc03048ee0cfd24f9/contract.json' with { type: 'json' };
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
        table: 'Urls',
        column: col('keyVersion', 'int4', {
          notNull: true,
          default: lit(1),
          codecRef: { codecId: 'pg/int4@1' },
        }),
      }),
    ];
  }
}

MigrationCLI.run(import.meta.url, M);
