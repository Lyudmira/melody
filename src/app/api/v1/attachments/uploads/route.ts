import { AttachmentService } from '@/lib/server/attachments/service';
import { uploadRequestSchema } from '@/lib/server/attachments/contract';
import { apiJson, readJson, withV1Auth } from '@/lib/server/workspace/api';
export const runtime = 'nodejs'; export const dynamic = 'force-dynamic';
export const POST = withV1Auth(async (request, requestId) => apiJson(requestId, await new AttachmentService().createUploads(request.auth.user.id, (await readJson(request, uploadRequestSchema)).files), 201));
