import { applyDecorators, HttpStatus } from '@nestjs/common';
import {
  ApiOperation,
  ApiParam,
  ApiResponse,
  ApiSecurity,
  ApiTags,
} from '@nestjs/swagger';

const response = (status: HttpStatus, description: string) =>
  ApiResponse({ status, description });

export const ApiPublic = (tag: string) =>
  applyDecorators(ApiTags(tag), response(429, 'Rate limit exceeded.'));

export const ApiAdmin = (tag: string) =>
  applyDecorators(
    ApiTags(tag),
    ApiSecurity('admin-api-key'),
    response(401, 'Missing or invalid admin API key.'),
    response(429, 'Rate limit exceeded.'),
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
    response(o.status ?? 200, o.ok),
    ...(o.id ? [ApiParam({ name: 'id', format: 'uuid' })] : []),
    ...(o.badRequest ? [response(400, o.badRequest)] : []),
    ...(o.notFound ? [response(404, o.notFound)] : []),
    ...(o.conflict ? [response(409, o.conflict)] : []),
    ...(o.forbidden ? [response(403, o.forbidden)] : []),
    ...(o.gone ? [response(410, o.gone)] : []),
    ...(o.tooMany ? [response(429, o.tooMany)] : []),
    ...(o.unavailable ? [response(503, o.unavailable)] : []),
  );
