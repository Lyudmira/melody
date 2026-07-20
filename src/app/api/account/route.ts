import { auth } from '@/lib/auth';
import { accessIdentity } from '@/lib/access';
import { getUsageStatus } from '@/lib/usage';

export const runtime = 'nodejs';

export const GET = auth(async (request) => {
  if (!request.auth) return Response.json({ error: 'Unauthorized' }, { status: 401 });
  return Response.json(await getUsageStatus(accessIdentity(request.auth)), { headers: { 'Cache-Control': 'no-store' } });
});
