#!/usr/bin/env -S node
import type { Contract as Start } from '../../snapshots/01f278e9f920e740357195d21aeba2e891a99c31c64af9427e3034619879982b/contract.js';
import startContract from '../../snapshots/01f278e9f920e740357195d21aeba2e891a99c31c64af9427e3034619879982b/contract.json' with { type: 'json' };
import type { Contract as End } from '../../snapshots/e163bb2278858609fcb6fd9ba0b732b6662cccdbaa647cb24e44c7e379daf2ee/contract.js';
import endContract from '../../snapshots/e163bb2278858609fcb6fd9ba0b732b6662cccdbaa647cb24e44c7e379daf2ee/contract.json' with { type: 'json' };
import { Migration, MigrationCLI } from '@prisma/orm-postgres/migration';

export default class M extends Migration<Start, End> {
  override readonly startContractJson = startContract;
  override readonly endContractJson = endContract;

  override get operations() {
    return [
      this.addUnique({
        schema: 'public',
        table: 'Urls',
        constraint: 'Urls_originalUrl_key',
        columns: ['originalUrl'],
      }),
    ];
  }
}

MigrationCLI.run(import.meta.url, M);
