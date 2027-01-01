import { afterAll, beforeAll, describe, expect, it } from '@jest/globals';
import { NestExpressApplication } from '@nestjs/platform-express';
import request from 'supertest';
import { createTestApp } from './utils/create-test-app.js';

const BASE = '/api/admin/restrictions/policies';
const GROUPS = '/api/admin/restrictions/groups';
const MISSING_ID = '550e8400-e29b-41d4-a716-446655440000';

type Body = { data: { id: string; updatedCount: number } };

describe('Admin Policies (e2e)', () => {
  let app: NestExpressApplication;
  let id: string;
  let groupId: string;
  const domain = `e2e-policy-${Date.now()}.com`;
  const policy = { type: 'DOMAIN', value: domain, category: 'SPAM' };

  const api = (
    method: 'get' | 'post' | 'patch' | 'delete',
    path: string,
  ): request.Test =>
    request(app.getHttpServer())
      [method](path)
      .set('x-admin-api-key', process.env['ADMIN_API_KEY']!);

  const shorten = (path: string) =>
    request(app.getHttpServer())
      .post('/api/create')
      .send({ url: `https://${domain}/${path}` });

  beforeAll(async () => {
    app = await createTestApp();

    const res = await api('post', BASE).send(policy).expect(201);
    id = (res.body as Body).data.id;

    const group = await api('post', GROUPS)
      .send({ name: `e2e-policies-${Date.now()}` })
      .expect(201);
    groupId = (group.body as Body).data.id;
  });

  afterAll(async () => {
    await app?.close();
  });

  it('should require the API key', async () => {
    await request(app.getHttpServer()).get(BASE).expect(401);
  });

  it('should return stats, list and record', async () => {
    await api('get', `${BASE}/stats`).expect(200);
    await api('get', `${BASE}?search=${domain}&type=DOMAIN`).expect(200);
    await api('get', `${BASE}/${id}`).expect(200);
  });

  it('should validate input', async () => {
    await api('get', `${BASE}/abc`).expect(400);
    await api('get', `${BASE}/${MISSING_ID}`).expect(404);
    await api('post', BASE).send({}).expect(400);
    await api('post', BASE)
      .send({ ...policy, expiresAt: '2000-01-01' })
      .expect(400);
    await api('post', BASE)
      .send({ ...policy, groupId: MISSING_ID })
      .expect(404);
    await api('patch', `${BASE}/${id}`).send({}).expect(400);
    await api('patch', `${BASE}/${id}`).send({ type: 'URL' }).expect(400);
  });

  it('should block matching URLs only while active', async () => {
    await shorten('blocked').expect(403);

    await api('patch', `${BASE}/${id}`).send({ isActive: false }).expect(200);
    await shorten('allowed').expect(201);

    await api('patch', `${BASE}/${id}`).send({ isActive: true }).expect(200);
    await shorten('blocked').expect(403);
  });

  it('should assign and detach a group', async () => {
    for (const target of [groupId, null]) {
      const res = await api('patch', `${BASE}/assign-group`)
        .send({ ids: [id], groupId: target })
        .expect(200);
      expect((res.body as Body).data.updatedCount).toBe(1);
    }
  });

  it('should delete and restore one', async () => {
    await api('delete', `${BASE}/${id}`).expect(200);
    await api('delete', `${BASE}/${id}`).expect(404);
    await api('patch', `${BASE}/${id}/restore`).expect(200);
    await api('patch', `${BASE}/${id}/restore`).expect(404);
  });

  it('should delete and restore many', async () => {
    await api('delete', BASE)
      .send({ ids: [id] })
      .expect(200);
    await api('patch', `${BASE}/restore`)
      .send({ ids: [id] })
      .expect(200);
  });

  it('should not restore a policy deleted with its group', async () => {
    await api('patch', `${BASE}/assign-group`)
      .send({ ids: [id], groupId })
      .expect(200);
    await api('delete', `${GROUPS}/${groupId}`).expect(200);

    // The policy stays deleted, which also cleans up.
    await api('patch', `${BASE}/${id}/restore`).expect(409);
  });
});
