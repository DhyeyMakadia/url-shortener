import {
  RequestMethod,
  ValidationPipe,
  VERSION_NEUTRAL,
  VersioningType,
} from '@nestjs/common';
import { NestExpressApplication } from '@nestjs/platform-express';
import helmet from 'helmet';
import { DocumentBuilder, SwaggerModule } from '@nestjs/swagger';
import basicAuth from 'express-basic-auth';
import { serializeBigInt } from './common/functions.js';
import { ClsMiddleware } from 'nestjs-cls';

const swaggerUrl = process.env['SWAGGER_URL'];
const trustedHops = Number(process.env['TRUST_PROXY_HOPS'] ?? 0);

export function configureApp(app: NestExpressApplication): void {
  // app.enableCors({
  //   origin: ['*'],
  //   methods: ['GET', 'POST'],
  //   allowedHeaders: ['Content-Type'],
  // });

  app.set('trust proxy', trustedHops);

  // TEMP
  // app.use(helmet());
  app.use(
    helmet({
      contentSecurityPolicy: {
        directives: {
          ...helmet.contentSecurityPolicy.getDefaultDirectives(),
          'upgrade-insecure-requests': null,
        },
      },
    }),
  );
  app.useBodyParser('json', { limit: '10kb' });
  app.enableShutdownHooks();
  app.setGlobalPrefix('api', {
    exclude: [{ path: ':code', method: RequestMethod.GET }],
  });
  app.enableVersioning({
    type: VersioningType.URI,
    defaultVersion: VERSION_NEUTRAL,
  });
  app.useGlobalPipes(
    new ValidationPipe({
      transform: true,
      whitelist: true,
      forbidNonWhitelisted: true,
    }),
  );
  app.getHttpAdapter().getInstance().set('json replacer', serializeBigInt);
  app.use(
    new ClsMiddleware({
      generateId: true,
    }).use,
  );

  app.use(
    [swaggerUrl, `${swaggerUrl}-json`, `${swaggerUrl}-yaml`],
    basicAuth({
      challenge: true,
      users: {
        [process.env['SWAGGER_USERNAME']!]: process.env['SWAGGER_PASSWORD']!,
      },
    }),
  );
  const config = new DocumentBuilder()
    .setTitle('URL Shortener API')
    .setDescription('API documentation for the URL Shortener.')
    .setVersion('1.0')
    .addApiKey(
      {
        type: 'apiKey',
        in: 'header',
        name: 'x-admin-api-key',
      },
      'admin-api-key',
    )
    .build();
  const document = SwaggerModule.createDocument(app, config);
  SwaggerModule.setup(`${swaggerUrl}`, app, document);
}
