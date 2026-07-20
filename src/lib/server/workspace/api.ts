import 'server-only';

import { randomUUID } from 'node:crypto';
import type { Session } from 'next-auth';
import type { NextRequest } from 'next/server';
import { ZodError, type ZodType } from 'zod';

import { auth } from '@/lib/auth';
import { AttachmentError } from '@/lib/server/attachments/service';
import { WorkspaceConflictError, WorkspaceNotFoundError } from './repository';

export const privateHeaders = { 'Cache-Control': 'private, no-store', 'X-Content-Type-Options': 'nosniff' };
export class ApiError extends Error { constructor(public status: number, public code: string, message: string, public details?: unknown) { super(message); } }
export const apiJson = (requestId: string, body: unknown, status = 200) => Response.json(body, { headers: { ...privateHeaders, 'X-Request-ID': requestId }, status });
export const requestIdFor = (request: Request) => request.headers.get('x-request-id')?.slice(0, 128) || randomUUID();
export async function readJson<T>(request: Request, schema: ZodType<T>): Promise<T> {
  let body: unknown;
  try { body = await request.json(); } catch { throw new ApiError(400, 'invalid_json', 'Request body must be valid JSON'); }
  return schema.parse(body);
}
export const queryObject = (request: Request) => Object.fromEntries(new URL(request.url).searchParams.entries());
export const handleApiError = (requestId: string, error: unknown) => {
  if (error instanceof AttachmentError) return apiJson(requestId, { error: { code: error.code, message: error.message, requestId } }, error.status);
  if (error instanceof ApiError) return apiJson(requestId, { error: { code: error.code, details: error.details, message: error.message, requestId } }, error.status);
  if (error instanceof ZodError) return apiJson(requestId, { error: { code: 'validation_failed', details: error.flatten(), message: 'Request validation failed', requestId } }, 400);
  if (error instanceof WorkspaceNotFoundError) return apiJson(requestId, { error: { code: 'not_found', message: 'Resource not found', requestId } }, 404);
  if (error instanceof WorkspaceConflictError) return apiJson(requestId, { error: { code: 'version_conflict', details: { current: error.current }, message: error.message, requestId } }, 409);
  if (error instanceof Error && error.message === 'Invalid cursor') return apiJson(requestId, { error: { code: 'invalid_cursor', message: error.message, requestId } }, 400);
  console.error('API request failed', { error, requestId });
  return apiJson(requestId, { error: { code: 'internal_error', message: 'Internal server error', requestId } }, 500);
};

type AuthedRequest = NextRequest & { auth: Session };
export const withV1Auth = (handler: (request: AuthedRequest, requestId: string) => Promise<Response>) => auth(async (request) => {
  const requestId = requestIdFor(request);
  try {
    if (!request.auth) throw new ApiError(401, 'unauthorized', 'Authentication required');
    const response = await handler(request as AuthedRequest, requestId);
    for (const [key, value] of Object.entries(privateHeaders)) response.headers.set(key, value);
    response.headers.set('X-Request-ID', requestId);
    return response;
  } catch (error) { return handleApiError(requestId, error); }
});
