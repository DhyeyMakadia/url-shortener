import { Test, TestingModule } from '@nestjs/testing';
import request from 'supertest';
import { AppModule } from '../src/app.module.js';
import { afterEach, beforeEach, describe, it } from '@jest/globals';
import { configureApp } from '../src/configure-app.js';
import { NestExpressApplication } from '@nestjs/platform-express';

describe('AppController (e2e)', () => {
  let app: NestExpressApplication;

  beforeEach(async () => {
    const moduleFixture: TestingModule = await Test.createTestingModule({
      imports: [AppModule],
    }).compile();

    app = moduleFixture.createNestApplication();
    configureApp(app);
    await app.init();
  });

  it('/ (GET)', () => {
    return request(app.getHttpServer())
      .get('/api/app/health')
      .expect(200)
      .expect('{"status":"ok","database":"connected"}');
  });

  afterEach(async () => {
    await app.close();
  });
});
