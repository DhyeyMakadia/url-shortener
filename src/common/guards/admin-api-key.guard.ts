import {
  CanActivate,
  ExecutionContext,
  Injectable,
  UnauthorizedException,
} from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { Request } from 'express';

@Injectable()
export class AdminApiKeyGuard implements CanActivate {
  constructor(private readonly configService: ConfigService) {}

  canActivate(context: ExecutionContext): boolean {
    const request = context.switchToHttp().getRequest<Request>();

    const providedKey = request.headers['x-admin-api-key'];

    if (typeof providedKey !== 'string') {
      throw new UnauthorizedException('Invalid access.');
    }

    const expectedKey = this.configService.getOrThrow<string>('ADMIN_API_KEY');

    if (providedKey !== expectedKey) {
      throw new UnauthorizedException('Invalid access.');
    }

    return true;
  }
}
