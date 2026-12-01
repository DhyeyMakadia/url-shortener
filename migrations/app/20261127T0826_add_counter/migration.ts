#!/usr/bin/env -S node
import type { Contract as End } from '../../snapshots/1ef6ca6f47927854ceaf1c0a9c2fedb24ba170490bae7d69ca58ab8f7d08b8d2/contract.js';
import endContract from '../../snapshots/1ef6ca6f47927854ceaf1c0a9c2fedb24ba170490bae7d69ca58ab8f7d08b8d2/contract.json' with { type: 'json' };
import type { Contract as Start } from '../../snapshots/e163bb2278858609fcb6fd9ba0b732b6662cccdbaa647cb24e44c7e379daf2ee/contract.js';
import startContract from '../../snapshots/e163bb2278858609fcb6fd9ba0b732b6662cccdbaa647cb24e44c7e379daf2ee/contract.json' with { type: 'json' };
import {
  Migration,
  MigrationCLI,
  rawSql,
} from '@prisma/orm-postgres/migration';

export default class M extends Migration<Start, End> {
  override readonly startContractJson = startContract;
  override readonly endContractJson = endContract;

  override get operations() {
    return [
      this.addRequiredColumnToEmptyTable({
        schema: 'public',
        table: 'Urls',
        column: 'counter',
        type: 'int8',
      }),
      this.addUnique({
        schema: 'public',
        table: 'Urls',
        constraint: 'Urls_counter_key',
        columns: ['counter'],
      }),
      rawSql({
        id: 'sequence.public.url_code_counter',
        label: 'Create sequence "public"."url_code_counter"',
        operationClass: 'additive',
        target: { id: 'postgres' },

        precheck: [
          {
            description: 'sequence does not exist yet',
            sql: `SELECT NOT EXISTS (
                    SELECT 1
                    FROM pg_sequences
                    WHERE schemaname = 'public'
                      AND sequencename = 'url_code_counter'
                  )`,
            expectation: {
              expects: 'absent',
              object: 'sequence "public"."url_code_counter"',
            },
          },
        ],

        execute: [
          {
            description: 'create sequence',
            sql: `CREATE SEQUENCE "public"."url_code_counter"
                  START WITH 0
                  INCREMENT BY 1
                  MINVALUE 0
                  MAXVALUE 3521614606207
                  NO CYCLE`,
          },
        ],

        postcheck: [
          {
            description: 'sequence exists',
            sql: `SELECT EXISTS (
                    SELECT 1
                    FROM pg_sequences
                    WHERE schemaname = 'public'
                      AND sequencename = 'url_code_counter'
                  )`,
            expectation: {
              expects: 'present',
              object: 'sequence "public"."url_code_counter"',
            },
          },
        ],
      }),
    ];
  }
}

MigrationCLI.run(import.meta.url, M);
