#!/usr/bin/env -S node
import type { Contract as Start } from '../../snapshots/3027e3af41517ed115998820f1827ae2a421d694bd02c66419e9f4a495230c20/contract.js';
import startContract from '../../snapshots/3027e3af41517ed115998820f1827ae2a421d694bd02c66419e9f4a495230c20/contract.json' with { type: 'json' };
import type { Contract as End } from '../../snapshots/e1a7a50283c89dbb3d7ade9895f20fdb0add1501540a45683fb721c11114d4e8/contract.js';
import endContract from '../../snapshots/e1a7a50283c89dbb3d7ade9895f20fdb0add1501540a45683fb721c11114d4e8/contract.json' with { type: 'json' };
import { Migration, MigrationCLI } from '@prisma/orm-postgres/migration';

export default class M extends Migration<Start, End> {
  override readonly startContractJson = startContract;
  override readonly endContractJson = endContract;

  override get operations() {
    return [
      this.addUnique({
        schema: 'public',
        table: 'RestrictionGroups',
        constraint: 'RestrictionGroups_name_key',
        columns: ['name'],
      }),
    ];
  }
}

MigrationCLI.run(import.meta.url, M);
