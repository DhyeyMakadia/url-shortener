import { Module } from '@nestjs/common';
import { AppController } from './app.controller.js';
import { AppService } from './app.service.js';
import { ConfigModule } from '@nestjs/config';
import { ShortenerModule } from './shortener/shortener.module.js';
import { PrismaModule } from './prisma/prisma.module.js';
import { validateEnvironment } from './config/env.validation.js';
import { ThrottlerGuard, ThrottlerModule } from '@nestjs/throttler';
import { ScheduleModule } from '@nestjs/schedule';
import { AdminModule } from './admin/admin.module.js';
import { UrlsModule } from './urls/urls.module.js';
import { APP_FILTER, APP_GUARD, APP_INTERCEPTOR } from '@nestjs/core';
import { HttpExceptionFilter } from './common/filters/http-exception.filter.js';
import { HttpResponseInterceptor } from './common/interceptors/http-response.interceptor.js';
import { UrlSafetyModule } from './url-safety/url-safety.module.js';
import { ClsModule } from 'nestjs-cls';
import { InstanceCoordinationModule } from './instance-coordination/instance-coordination.module.js';
import { RATE_LIMITS } from './common/constants.js';
import { SharedThrottler } from './instance-coordination/throttler/shared.throttler.js';

@Module({
  imports: [
    ConfigModule.forRoot({ isGlobal: true, validate: validateEnvironment }),
    ClsModule.forRoot({
      global: true,
      middleware: {
        mount: false,
        generateId: true,
      },
    }),
    ThrottlerModule.forRootAsync({
      inject: [SharedThrottler],
      useFactory: (storage: SharedThrottler) => ({
        throttlers: [RATE_LIMITS.public],
        storage,
      }),
    }),
    ScheduleModule.forRoot(),

    InstanceCoordinationModule,
    ShortenerModule,
    PrismaModule,
    AdminModule,
    UrlsModule,
    UrlSafetyModule,
  ],
  controllers: [AppController],
  providers: [
    { provide: APP_FILTER, useClass: HttpExceptionFilter },
    { provide: APP_INTERCEPTOR, useClass: HttpResponseInterceptor },
    { provide: APP_GUARD, useClass: ThrottlerGuard },

    AppService,
  ],
})
export class AppModule {}
