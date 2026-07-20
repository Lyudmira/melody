import { apiJson, readJson, withV1Auth } from '@/lib/server/workspace/api';
import { WorkspaceRepository } from '@/lib/server/workspace/repository';
import { sessionPatchSchema } from '@/lib/workspace-contract';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';
const sessionId = (request: Request) => new URL(request.url).pathname.split('/').filter(Boolean).at(-1)!;
export const GET = withV1Auth(async (request, requestId) => apiJson(requestId, await new WorkspaceRepository().getSession(request.auth.user.id, sessionId(request))));
export const PATCH = withV1Auth(async (request, requestId) => apiJson(requestId, await new WorkspaceRepository().patchSession(request.auth.user.id, sessionId(request), await readJson(request, sessionPatchSchema))));
export const DELETE = withV1Auth(async (request, requestId) => { await new WorkspaceRepository().deleteSession(request.auth.user.id, sessionId(request)); return apiJson(requestId, { deleted: true }); });
