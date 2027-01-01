import { afterAll, beforeAll, describe, expect, it } from '@jest/globals';
import { NestExpressApplication } from '@nestjs/platform-express';
import request from 'supertest';
import { UrlsRepository } from '../src/urls/urls.repository.js';
import { createTestApp } from './utils/create-test-app.js';

describe('Shortener (e2e)', () => {
  let app: NestExpressApplication;
  const url = `https://www.wikipedia.org/wiki/e2e-${Date.now()}`;

  const create = (body: object) =>
    request(app.getHttpServer()).post('/api/create').send(body);

  beforeAll(async () => {
    app = await createTestApp();
  });

  afterAll(async () => {
    await app?.close();
  });

  it('should create once, reuse and redirect', async () => {
    const first = await create({ url }).expect(201);
    const second = await create({ url }).expect(201);
    expect((second.body as { data: unknown }).data).toEqual(
      (first.body as { data: unknown }).data,
    );

    const stored = await app
      .get(UrlsRepository, { strict: false })
      .findByOriginalUrl(url);

    await request(app.getHttpServer())
      .get(`/${stored!.code}`)
      .expect(302)
      .expect('Location', url);
  });

  it.each([
    ['an invalid URL', { url: 'not-a-url' }],
    ['a missing URL', {}],
    ['an unknown property', { url, extra: true }],
  ])('should reject %s', async (_case, body) => {
    await create(body).expect(400);
  });

  it.each(['http://localhost/', 'http://10.0.0.1/'])(
    'should block %s',
    async (blocked) => {
      await create({ url: blocked }).expect(403);
    },
  );

  it('should reject a malformed code', async () => {
    await request(app.getHttpServer()).get('/abc').expect(400);
  });

  it('should return 404 for an unknown code', async () => {
    await request(app.getHttpServer()).get('/zzzzzzz').expect(404);
  });
});
