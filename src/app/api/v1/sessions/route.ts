import { apiJson, queryObject, readJson, withV1Auth } from '@/lib/server/workspace/api';
import { WorkspaceRepository } from '@/lib/server/workspace/repository';
import { sessionCreateSchema, sessionListQuerySchema } from '@/lib/workspace-contract';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';
export const GET = withV1Auth(async (request, requestId) => apiJson(requestId, await new WorkspaceRepository().listSessions(request.auth.user.id, sessionListQuerySchema.parse(queryObject(request)))));
export const POST = withV1Auth(async (request, requestId) => apiJson(requestId, await new WorkspaceRepository().createSession(request.auth.user.id, await readJson(request, sessionCreateSchema)), 201));
