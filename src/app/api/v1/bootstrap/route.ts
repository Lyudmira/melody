import { accessIdentity } from '@/lib/access';
import { apiJson, withV1Auth } from '@/lib/server/workspace/api';
import { WorkspaceService } from '@/lib/server/workspace/service';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';
export const GET = withV1Auth(async (request, requestId) => apiJson(requestId, await new WorkspaceService().bootstrap(accessIdentity(request.auth))));
