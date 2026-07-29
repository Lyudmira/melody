import { apiJson, withV1Auth } from '@/lib/server/workspace/api';
import { getPointsBalance } from '@/lib/server/billing/points';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

export const GET = withV1Auth(async (request, requestId) => apiJson(requestId, await getPointsBalance(request.auth.user.id)));
