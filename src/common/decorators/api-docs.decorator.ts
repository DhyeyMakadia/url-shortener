import { applyDecorators, HttpStatus } from '@nestjs/common';
import {
  ApiOperation,
  ApiParam,
  ApiResponse,
  ApiSecurity,
  ApiTags,
} from '@nestjs/swagger';

const {
  OK,
  BAD_REQUEST,
  UNAUTHORIZED,
  FORBIDDEN,
  NOT_FOUND,
  CONFLICT,
  GONE,
  TOO_MANY_REQUESTS,
  SERVICE_UNAVAILABLE,
} = HttpStatus;

const response = (status: HttpStatus, description: string) =>
  ApiResponse({ status, description });

export const ApiPublic = (tag: string) =>
  applyDecorators(
    ApiTags(tag),
    response(TOO_MANY_REQUESTS, 'Rate limit exceeded.'),
  );

export const ApiAdmin = (tag: string) =>
  applyDecorators(
    ApiTags(tag),
    ApiSecurity('admin-api-key'),
    response(UNAUTHORIZED, 'Missing or invalid admin API key.'),
    response(TOO_MANY_REQUESTS, 'Rate limit exceeded.'),
  );

interface ApiDocsOptions {
  summary: string;
  ok: string;
  status?: HttpStatus;
  id?: boolean;
  badRequest?: string;
  notFound?: string;
  conflict?: string;
  forbidden?: string;
  gone?: string;
  tooMany?: string;
  unavailable?: string;
}

export const ApiDocs = (o: ApiDocsOptions) =>
  applyDecorators(
    ApiOperation({ summary: o.summary }),
    response(o.status ?? OK, o.ok),
    ...(o.id ? [ApiParam({ name: 'id', format: 'uuid' })] : []),
    ...(o.badRequest ? [response(BAD_REQUEST, o.badRequest)] : []),
    ...(o.notFound ? [response(NOT_FOUND, o.notFound)] : []),
    ...(o.conflict ? [response(CONFLICT, o.conflict)] : []),
    ...(o.forbidden ? [response(FORBIDDEN, o.forbidden)] : []),
    ...(o.gone ? [response(GONE, o.gone)] : []),
    ...(o.tooMany ? [response(TOO_MANY_REQUESTS, o.tooMany)] : []),
    ...(o.unavailable ? [response(SERVICE_UNAVAILABLE, o.unavailable)] : []),
  );
