import { AttachmentService } from '@/lib/server/attachments/service';
import { apiJson, withV1Auth } from '@/lib/server/workspace/api';
export const runtime = 'nodejs'; export const dynamic = 'force-dynamic';
export const POST = withV1Auth(async (request, requestId) => { const id = new URL(request.url).pathname.split('/').filter(Boolean).at(-2)!; return apiJson(requestId, await new AttachmentService().complete(request.auth.user.id, id)); });
