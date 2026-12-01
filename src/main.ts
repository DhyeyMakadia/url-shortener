import { NestFactory } from '@nestjs/core';
import { AppModule } from './app.module.js';
import { configureApp } from './configure-app.js';
import { NestExpressApplication } from '@nestjs/platform-express';

async function bootstrap() {
  const app: NestExpressApplication = await NestFactory.create(AppModule, {
    bodyParser: false,
  });
  configureApp(app);
  await app.listen(process.env.PORT ?? 3000);
}

void bootstrap();
