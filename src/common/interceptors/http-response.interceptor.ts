import {
  CallHandler,
  ExecutionContext,
  Injectable,
  NestInterceptor,
  StreamableFile,
} from '@nestjs/common';
import type { Response } from 'express';
import { Reflector } from '@nestjs/core';
import { map, type Observable } from 'rxjs';
import {
  RESPONSE_MESSAGE,
  SKIP_RESPONSE_WRAP,
} from '../decorators/http-response.decorators.js';
import { ClsService } from 'nestjs-cls';
import { CLS_KEYS } from '../constants.js';
import { RestrictionWarning } from '../../url-safety/url-safety.types.js';

@Injectable()
export class HttpResponseInterceptor implements NestInterceptor {
  constructor(
    private readonly reflector: Reflector,
    private readonly cls: ClsService,
  ) {}

  intercept(context: ExecutionContext, next: CallHandler): Observable<unknown> {
    if (context.getType() !== 'http') return next.handle();

    const targets = [context.getHandler(), context.getClass()];

    if (
      this.reflector.getAllAndOverride<boolean>(SKIP_RESPONSE_WRAP, targets)
    ) {
      return next.handle();
    }

    const response = context.switchToHttp().getResponse<Response>();

    const message =
      this.reflector.getAllAndOverride<string>(RESPONSE_MESSAGE, targets) ??
      'Success';

    return next.handle().pipe(
      map((data: unknown) => {
        const warnings = this.cls.get<RestrictionWarning[]>(CLS_KEYS.WARNINGS);

        return data instanceof StreamableFile
          ? data
          : {
              statusCode: response.statusCode,
              message,
              data: data ?? null,
              ...(warnings?.length ? { warnings } : {}),
              timestamp: new Date().toISOString(),
            };
      }),
    );
  }
}
