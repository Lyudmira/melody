import { apiJson, readJson, withV1Auth } from '@/lib/server/workspace/api';
import { WorkspaceRepository } from '@/lib/server/workspace/repository';
import { forkSessionSchema } from '@/lib/workspace-contract';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';
export const POST = withV1Auth(async (request, requestId) => {
  const sessionId = new URL(request.url).pathname.split('/').filter(Boolean).at(-2)!;
  const input = await readJson(request, forkSessionSchema);
  return apiJson(requestId, await new WorkspaceRepository().forkSession(request.auth.user.id, sessionId, input.throughMessageId, input.title), 201);
});
