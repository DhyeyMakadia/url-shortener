import {
  CallHandler,
  ExecutionContext,
  HttpStatus,
  Injectable,
  NestInterceptor,
  StreamableFile,
} from '@nestjs/common';
import { HTTP_CODE_METADATA } from '@nestjs/common/constants.js';
import { Reflector } from '@nestjs/core';
import type { Request } from 'express';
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

    const request = context.switchToHttp().getRequest<Request>();
    const message =
      this.reflector.getAllAndOverride<string>(RESPONSE_MESSAGE, targets) ??
      'Success';
    const statusCode =
      this.reflector.get<number>(HTTP_CODE_METADATA, context.getHandler()) ??
      (request.method === 'POST' ? HttpStatus.CREATED : HttpStatus.OK);

    return next.handle().pipe(
      map((data: unknown) => {
        const warnings = this.cls.get<RestrictionWarning[]>(CLS_KEYS.WARNINGS);
        return data instanceof StreamableFile
          ? data
          : {
              statusCode,
              message,
              data: data ?? null,
              ...(warnings?.length ? { warnings } : {}),
              timestamp: new Date().toISOString(),
            };
      }),
    );
  }
}
