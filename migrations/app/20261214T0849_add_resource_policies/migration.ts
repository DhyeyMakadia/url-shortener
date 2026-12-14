#!/usr/bin/env -S node
import type { Contract as Start } from '../../snapshots/5f6304f42eb60c02152c147ccc36de12bdbdd50dc27012bcae3f92b8c7d034b4/contract.js';
import startContract from '../../snapshots/5f6304f42eb60c02152c147ccc36de12bdbdd50dc27012bcae3f92b8c7d034b4/contract.json' with { type: 'json' };
import type { Contract as End } from '../../snapshots/aff0e919aecfee99b69583bc2092f49c8f2243b0cd3450463170fce291bcf0ec/contract.js';
import endContract from '../../snapshots/aff0e919aecfee99b69583bc2092f49c8f2243b0cd3450463170fce291bcf0ec/contract.json' with { type: 'json' };
import {
  Migration,
  MigrationCLI,
  checkExpression,
  col,
  fn,
  lit,
  primaryKey,
  sql,
} from '@prisma/orm-postgres/migration';

export default class M extends Migration<Start, End> {
  override readonly startContractJson = startContract;
  override readonly endContractJson = endContract;

  override get operations() {
    return [
      this.createTable({
        schema: 'public',
        table: 'RestrictionGroups',
        columns: [
          col('createdAt', 'timestamptz(3)', {
            notNull: true,
            default: fn(sql`now()`),
            codecRef: {
              codecId: 'pg/timestamptz-date@1',
              typeParams: { precision: 3 },
            },
          }),
          col('dateDeleted', 'timestamptz(3)', {
            codecRef: {
              codecId: 'pg/timestamptz-date@1',
              typeParams: { precision: 3 },
            },
          }),
          col('description', 'text', { codecRef: { codecId: 'pg/text@1' } }),
          col('id', 'text', {
            notNull: true,
            codecRef: { codecId: 'pg/text@1' },
          }),
          col('isActive', 'bool', {
            notNull: true,
            default: lit(true),
            codecRef: { codecId: 'pg/bool@1' },
          }),
          col('name', 'text', {
            notNull: true,
            codecRef: { codecId: 'pg/text@1' },
          }),
          col('updatedAt', 'timestamptz(3)', {
            notNull: true,
            default: fn(sql`now()`),
            codecRef: {
              codecId: 'pg/timestamptz-date@1',
              typeParams: { precision: 3 },
            },
          }),
        ],
        constraints: [primaryKey(['id'])],
      }),
      this.createTable({
        schema: 'public',
        table: 'RestrictionPolicies',
        columns: [
          col('action', 'text', {
            notNull: true,
            default: lit('BLOCK'),
            codecRef: { codecId: 'pg/text@1' },
          }),
          col('category', 'text', {
            notNull: true,
            codecRef: { codecId: 'pg/text@1' },
          }),
          col('createdAt', 'timestamptz(3)', {
            notNull: true,
            default: fn(sql`now()`),
            codecRef: {
              codecId: 'pg/timestamptz-date@1',
              typeParams: { precision: 3 },
            },
          }),
          col('dateDeleted', 'timestamptz(3)', {
            codecRef: {
              codecId: 'pg/timestamptz-date@1',
              typeParams: { precision: 3 },
            },
          }),
          col('expiresAt', 'timestamptz(3)', {
            codecRef: {
              codecId: 'pg/timestamptz-date@1',
              typeParams: { precision: 3 },
            },
          }),
          col('groupId', 'text', { codecRef: { codecId: 'pg/text@1' } }),
          col('id', 'text', {
            notNull: true,
            codecRef: { codecId: 'pg/text@1' },
          }),
          col('includeSubdomains', 'bool', {
            notNull: true,
            default: lit(true),
            codecRef: { codecId: 'pg/bool@1' },
          }),
          col('isActive', 'bool', {
            notNull: true,
            default: lit(true),
            codecRef: { codecId: 'pg/bool@1' },
          }),
          col('matchType', 'text', {
            notNull: true,
            codecRef: { codecId: 'pg/text@1' },
          }),
          col('matchValue', 'text', {
            notNull: true,
            codecRef: { codecId: 'pg/text@1' },
          }),
          col('priority', 'int4', {
            notNull: true,
            default: lit(100),
            codecRef: { codecId: 'pg/int4@1' },
          }),
          col('reason', 'text', { codecRef: { codecId: 'pg/text@1' } }),
          col('source', 'text', {
            notNull: true,
            default: lit('MANUAL'),
            codecRef: { codecId: 'pg/text@1' },
          }),
          col('tags', 'text[]', {
            notNull: true,
            default: lit([]),
            codecRef: { codecId: 'pg/text@1', many: true },
          }),
          col('updatedAt', 'timestamptz(3)', {
            notNull: true,
            default: fn(sql`now()`),
            codecRef: {
              codecId: 'pg/timestamptz-date@1',
              typeParams: { precision: 3 },
            },
          }),
        ],
        constraints: [
          primaryKey(['id']),
          checkExpression(
            'RestrictionPolicies_action_check_2c7001a4',
            sql`"action" IN ('BLOCK', 'WARN', 'FLAG')`,
          ),
          checkExpression(
            'RestrictionPolicies_category_check_94229a86',
            sql`"category" IN ('MALWARE', 'PHISHING', 'SPAM', 'PROHIBITED_CONTENT', 'ADMINISTRATIVE', 'OTHER')`,
          ),
          checkExpression(
            'RestrictionPolicies_matchType_check_9785474b',
            sql`"matchType" IN ('DOMAIN', 'URL', 'URL_PREFIX', 'RESOURCE', 'IP')`,
          ),
          checkExpression(
            'RestrictionPolicies_source_check_67baac8a',
            sql`"source" IN ('MANUAL', 'THREAT_INTELLIGENCE', 'SYSTEM')`,
          ),
          checkExpression(
            'RestrictionPolicies_tags_elem_not_null_aecbe9e2',
            sql`array_position("tags", NULL) IS NULL`,
          ),
        ],
      }),
      this.createIndex({
        schema: 'public',
        table: 'RestrictionGroups',
        index: 'RestrictionGroups_isActive_idx_77fe3ba1',
        columns: ['isActive'],
      }),
      this.createIndex({
        schema: 'public',
        table: 'RestrictionPolicies',
        index: 'RestrictionPolicies_category_isActive_idx_4e40b1fd',
        columns: ['category', 'isActive'],
      }),
      this.createIndex({
        schema: 'public',
        table: 'RestrictionPolicies',
        index: 'RestrictionPolicies_expiresAt_idx_6b6b8c10',
        columns: ['expiresAt'],
      }),
      this.createIndex({
        schema: 'public',
        table: 'RestrictionPolicies',
        index: 'RestrictionPolicies_groupId_idx_e2fb5578',
        columns: ['groupId'],
      }),
      this.createIndex({
        schema: 'public',
        table: 'RestrictionPolicies',
        index: 'RestrictionPolicies_groupId_isActive_idx_7157e000',
        columns: ['groupId', 'isActive'],
      }),
      this.createIndex({
        schema: 'public',
        table: 'RestrictionPolicies',
        index: 'RestrictionPolicies_matchType_isActive_idx_caa166b7',
        columns: ['matchType', 'isActive'],
      }),
      this.addForeignKey({
        schema: 'public',
        table: 'RestrictionPolicies',
        foreignKey: {
          name: 'RestrictionPolicies_groupId_fkey',
          columns: ['groupId'],
          references: {
            schema: 'public',
            table: 'RestrictionGroups',
            columns: ['id'],
          },
        },
      }),
    ];
  }
}

MigrationCLI.run(import.meta.url, M);
