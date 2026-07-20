import { apiJson, queryObject, readJson, withV1Auth } from '@/lib/server/workspace/api';
import { WorkspaceRepository } from '@/lib/server/workspace/repository';
import { folderDeleteQuerySchema, folderPatchSchema } from '@/lib/workspace-contract';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';
const resourceId = (request: Request) => new URL(request.url).pathname.split('/').filter(Boolean).at(-1)!;
export const PATCH = withV1Auth(async (request, requestId) => {
  const folderId = resourceId(request);
  return apiJson(requestId, await new WorkspaceRepository().patchFolder(request.auth.user.id, folderId, await readJson(request, folderPatchSchema)));
});
export const DELETE = withV1Auth(async (request, requestId) => {
  const folderId = resourceId(request);
  const { mode } = folderDeleteQuerySchema.parse(queryObject(request));
  await new WorkspaceRepository().deleteFolder(request.auth.user.id, folderId, mode);
  return apiJson(requestId, { deleted: true, mode });
});
