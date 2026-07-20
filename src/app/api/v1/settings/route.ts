import { apiJson, readJson, withV1Auth } from '@/lib/server/workspace/api';
import { WorkspaceRepository } from '@/lib/server/workspace/repository';
import { settingsPatchRequestSchema } from '@/lib/workspace-contract';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';
export const GET = withV1Auth(async (request, requestId) => apiJson(requestId, await new WorkspaceRepository().getOrCreateSettings(request.auth.user.id)));
export const PATCH = withV1Auth(async (request, requestId) => {
  const input = await readJson(request, settingsPatchRequestSchema);
  return apiJson(requestId, await new WorkspaceRepository().patchSettings(request.auth.user.id, input.version, input.settings));
});
