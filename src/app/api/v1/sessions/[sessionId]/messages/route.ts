import { apiJson, queryObject, readJson, withV1Auth } from '@/lib/server/workspace/api';
import { WorkspaceRepository } from '@/lib/server/workspace/repository';
import { messageAppendSchema, messageListQuerySchema } from '@/lib/workspace-contract';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';
export const GET = withV1Auth(async (request, requestId) => {
  const sessionId = new URL(request.url).pathname.split('/').filter(Boolean).at(-2)!;
  return apiJson(requestId, await new WorkspaceRepository().listMessages(request.auth.user.id, sessionId, messageListQuerySchema.parse(queryObject(request))));
});
export const POST = withV1Auth(async (request, requestId) => {
  const sessionId = new URL(request.url).pathname.split('/').filter(Boolean).at(-2)!;
  const input = await readJson(request, messageAppendSchema);
  return apiJson(requestId, await new WorkspaceRepository().appendMessage(request.auth.user.id, sessionId, input), 201);
});
