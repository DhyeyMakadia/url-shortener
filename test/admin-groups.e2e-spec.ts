import { afterAll, beforeAll, describe, expect, it } from '@jest/globals';
import { NestExpressApplication } from '@nestjs/platform-express';
import request from 'supertest';
import { createTestApp } from './utils/create-test-app.js';

const BASE = '/api/admin/restrictions/groups';
const POLICIES = '/api/admin/restrictions/policies';
const MISSING_ID = '550e8400-e29b-41d4-a716-446655440000';

type Body = { data: { id: string; dateDeleted: string | null } };

describe('Admin Groups (e2e)', () => {
  let app: NestExpressApplication;
  let id: string;
  const policyIds: string[] = [];
  const name = `e2e-group-${Date.now()}`;

  const api = (
    method: 'get' | 'post' | 'patch' | 'delete',
    path: string,
  ): request.Test =>
    request(app.getHttpServer())
      [method](path)
      .set('x-admin-api-key', process.env['ADMIN_API_KEY']!);

  const expectPoliciesDeleted = async (deleted: boolean) => {
    for (const policyId of policyIds) {
      const res = await api('get', `${POLICIES}/${policyId}`).expect(200);
      expect((res.body as Body).data.dateDeleted !== null).toBe(deleted);
    }
  };

  beforeAll(async () => {
    app = await createTestApp();

    const group = await api('post', BASE).send({ name }).expect(201);
    id = (group.body as Body).data.id;

    for (const n of [1, 2]) {
      const policy = await api('post', POLICIES)
        .send({
          type: 'DOMAIN',
          value: `${name}-${n}.com`,
          category: 'SPAM',
          groupId: id,
        })
        .expect(201);
      policyIds.push((policy.body as Body).data.id);
    }
  });

  afterAll(async () => {
    await app?.close();
  });

  it('should require the API key', async () => {
    await request(app.getHttpServer()).get(BASE).expect(401);
  });

  it('should return stats, list and record', async () => {
    await api('get', `${BASE}/stats`).expect(200);
    await api('get', `${BASE}?search=${name}`).expect(200);
    await api('get', `${BASE}/${id}`).expect(200);
  });

  it('should validate input', async () => {
    await api('get', `${BASE}/abc`).expect(400);
    await api('get', `${BASE}/${MISSING_ID}`).expect(404);
    await api('post', BASE).send({}).expect(400);
    await api('patch', `${BASE}/${id}`).send({}).expect(400);
  });

  it('should reject a duplicate name', async () => {
    await api('post', BASE).send({ name }).expect(409);
  });

  it('should update', async () => {
    await api('patch', `${BASE}/${id}`)
      .send({ description: 'updated' })
      .expect(200);
  });

  it('should delete and restore with all its policies', async () => {
    await api('delete', `${BASE}/${id}`).expect(200);
    await expectPoliciesDeleted(true);

    await api('patch', `${BASE}/${id}/restore`).expect(200);
    await expectPoliciesDeleted(false);
  });

  it('should delete and restore many', async () => {
    await api('delete', BASE)
      .send({ ids: [id] })
      .expect(200);
    await expectPoliciesDeleted(true);

    await api('patch', `${BASE}/restore`)
      .send({ ids: [id] })
      .expect(200);
    await expectPoliciesDeleted(false);

    // cleanup
    await api('delete', `${BASE}/${id}`).expect(200);
  });
});
