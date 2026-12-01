#!/usr/bin/env -S node
import type { Contract as Start } from '../../snapshots/2680beeb46355e3ad99510ea1beb9f0292458d71411f4f5bc03048ee0cfd24f9/contract.js';
import startContract from '../../snapshots/2680beeb46355e3ad99510ea1beb9f0292458d71411f4f5bc03048ee0cfd24f9/contract.json' with { type: 'json' };
import type { Contract as End } from '../../snapshots/43b2153e0f7f92fe0f045e3789429b0adedf2213cf4c49386569c188a2990302/contract.js';
import endContract from '../../snapshots/43b2153e0f7f92fe0f045e3789429b0adedf2213cf4c49386569c188a2990302/contract.json' with { type: 'json' };
import { Migration, MigrationCLI } from '@prisma/orm-postgres/migration';

export default class M extends Migration<Start, End> {
  override readonly startContractJson = startContract;
  override readonly endContractJson = endContract;

  override get operations() {
    return [
      this.alterColumnType({
        schema: 'public',
        table: 'Urls',
        column: 'code',
        type: 'character varying(7)',
      }),
    ];
  }
}

MigrationCLI.run(import.meta.url, M);
