import { afterAll, beforeAll, describe, it } from '@jest/globals';
import { NestExpressApplication } from '@nestjs/platform-express';
import request from 'supertest';
import { UrlsRepository } from '../src/urls/urls.repository.js';
import { createTestApp } from './utils/create-test-app.js';

const BASE = '/api/admin/urls';
const MISSING_ID = '550e8400-e29b-41d4-a716-446655440000';

describe('Admin URLs (e2e)', () => {
  let app: NestExpressApplication;
  let id: string;
  let code: string;
  const url = `https://www.wikipedia.org/wiki/admin-${Date.now()}`;
  const otherUrl = `${url}-other`;

  const api = (
    method: 'get' | 'patch' | 'delete',
    path: string,
  ): request.Test =>
    request(app.getHttpServer())
      [method](`${BASE}${path}`)
      .set('x-admin-api-key', process.env['ADMIN_API_KEY']!);

  beforeAll(async () => {
    app = await createTestApp();

    for (const originalUrl of [url, otherUrl]) {
      await request(app.getHttpServer())
        .post('/api/create')
        .send({ url: originalUrl })
        .expect(201);
    }

    const stored = await app
      .get(UrlsRepository, { strict: false })
      .findByOriginalUrl(url);
    id = stored!.id;
    code = stored!.code;
  });

  afterAll(async () => {
    await app?.close();
  });

  it('should require the API key', async () => {
    await request(app.getHttpServer()).get(BASE).expect(401);
  });

  it('should return stats, list and record', async () => {
    await api('get', '/stats').expect(200);
    await api('get', `?search=${code}`).expect(200);
    await api('get', `/${id}`).expect(200);
  });

  it('should validate ids and queries', async () => {
    await api('get', '/abc').expect(400);
    await api('get', `/${MISSING_ID}`).expect(404);
    await api('get', '?limit=101').expect(400);
  });

  it('should reject invalid updates', async () => {
    await api('patch', `/${id}`).send({}).expect(400);
    await api('patch', `/${id}`).send({ url: 'http://localhost/' }).expect(403);
    await api('patch', `/${id}`).send({ url: otherUrl }).expect(409);
  });

  it('should disable and enable the redirect', async () => {
    await api('patch', `/${id}`).send({ isActive: false }).expect(200);
    await request(app.getHttpServer()).get(`/${code}`).expect(404);

    await api('patch', '/status')
      .send({ ids: [id], isActive: true })
      .expect(200);
    await request(app.getHttpServer()).get(`/${code}`).expect(302);
  });

  it('should delete and restore one', async () => {
    await api('delete', `/${id}`).expect(200);
    await api('delete', `/${id}`).expect(404);
    await api('patch', `/${id}/restore`).expect(200);
    await api('patch', `/${id}/restore`).expect(404);
  });

  it('should delete and restore many', async () => {
    await api('delete', '')
      .send({ ids: [id] })
      .expect(200);
    await api('patch', '/restore')
      .send({ ids: [id] })
      .expect(200);
  });

  // Permanently removes ALL soft-deleted URLs: test database only.
  it('should purge deleted records', async () => {
    await api('delete', `/${id}`).expect(200);
    await api('delete', '/delete-all').expect(200);
    await api('get', `/${id}`).expect(404);
  });
});
