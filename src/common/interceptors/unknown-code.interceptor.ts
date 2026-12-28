import {
  CallHandler,
  ExecutionContext,
  HttpException,
  HttpStatus,
  Injectable,
  NestInterceptor,
} from '@nestjs/common';
import type { Request } from 'express';
import { catchError, from, Observable, switchMap, throwError } from 'rxjs';
import { SharedThrottler } from '../../instance-coordination/throttler/shared.throttler.js';
import { UnknownCodeException } from '../../shortener/unknown-code.exception.js';
import { RATE_LIMITS } from '../constants.js';

const NAME = 'unknown-code';
const { ttl, limit } = RATE_LIMITS.unknownCode;

@Injectable()
export class UnknownCodeInterceptor implements NestInterceptor {
  constructor(private readonly throttler: SharedThrottler) {}

  async intercept(
    context: ExecutionContext,
    next: CallHandler,
  ): Promise<Observable<unknown>> {
    const request = context.switchToHttp().getRequest<Request>();
    const key = `${NAME}:${request.ip}`;

    if (await this.throttler.isBlocked(key, limit)) {
      throw new HttpException(
        'Too many invalid requests. Please try again later.',
        HttpStatus.TOO_MANY_REQUESTS,
      );
    }

    return next.handle().pipe(
      catchError((error: unknown) => {
        if (!(error instanceof UnknownCodeException)) {
          return throwError(() => error);
        }

        return from(this.throttler.increment(key, ttl, limit, ttl, NAME)).pipe(
          switchMap(() => throwError(() => error)),
        );
      }),
    );
  }
}
