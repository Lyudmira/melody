import { ApiError, apiJson, readJson, withV1Auth } from '@/lib/server/workspace/api';
import { WorkspaceRepository } from '@/lib/server/workspace/repository';
import { adminPromptPatchRequestSchema } from '@/lib/workspace-contract';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';
export const PATCH = withV1Auth(async (request, requestId) => {
  if (!request.auth.user.isAdmin) throw new ApiError(403, 'forbidden', 'Administrator access required');
  const input = await readJson(request, adminPromptPatchRequestSchema);
  return apiJson(requestId, await new WorkspaceRepository().patchSettings(request.auth.user.id, input.version, input.prompts));
});
