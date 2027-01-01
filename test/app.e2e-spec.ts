import { afterAll, beforeAll, describe, expect, it } from '@jest/globals';
import { NestExpressApplication } from '@nestjs/platform-express';
import request from 'supertest';
import { createTestApp } from './utils/create-test-app.js';

describe('Health (e2e)', () => {
  let app: NestExpressApplication;

  beforeAll(async () => {
    app = await createTestApp();
  });

  afterAll(async () => {
    await app?.close();
  });

  it('should report a connected database', async () => {
    const res = await request(app.getHttpServer())
      .get('/api/app/health')
      .expect(200);

    expect(res.body).toMatchObject({
      data: { status: 'ok', database: 'connected' },
    });
  });
});
