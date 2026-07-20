import { apiJson, readJson, withV1Auth } from '@/lib/server/workspace/api';
import { WorkspaceRepository } from '@/lib/server/workspace/repository';
import { folderCreateSchema } from '@/lib/workspace-contract';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';
export const GET = withV1Auth(async (request, requestId) => apiJson(requestId, { items: await new WorkspaceRepository().listFolders(request.auth.user.id) }));
export const POST = withV1Auth(async (request, requestId) => apiJson(requestId, await new WorkspaceRepository().createFolder(request.auth.user.id, await readJson(request, folderCreateSchema)), 201));
