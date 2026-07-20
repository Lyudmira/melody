import { apiJson, queryObject, withV1Auth } from '@/lib/server/workspace/api';
import { WorkspaceRepository } from '@/lib/server/workspace/repository';
import { messageListQuerySchema } from '@/lib/workspace-contract';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';
export const GET = withV1Auth(async (request, requestId) => {
  const sessionId = new URL(request.url).pathname.split('/').filter(Boolean).at(-2)!;
  return apiJson(requestId, await new WorkspaceRepository().listMessages(request.auth.user.id, sessionId, messageListQuerySchema.parse(queryObject(request))));
});
