import { AttachmentService } from '@/lib/server/attachments/service';
import { apiJson, withV1Auth } from '@/lib/server/workspace/api';
export const runtime = 'nodejs'; export const dynamic = 'force-dynamic';
export const DELETE = withV1Auth(async (request, requestId) => { const id = new URL(request.url).pathname.split('/').filter(Boolean).at(-1)!; await new AttachmentService().requestDeletion(request.auth.user.id, id); return apiJson(requestId, { attachmentId: id, status: 'deleting' }, 202); });
