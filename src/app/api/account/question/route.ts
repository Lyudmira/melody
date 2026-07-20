import { auth } from '@/lib/auth';
import { accessIdentity } from '@/lib/access';
import { reserveQuestion } from '@/lib/usage';

export const runtime = 'nodejs';

export const POST = auth(async (request) => {
  if (!request.auth) return Response.json({ error: 'Unauthorized' }, { status: 401 });
  const result = await reserveQuestion(accessIdentity(request.auth));
  if (!result.allowed) return Response.json({ error: result.reason === 'global-limit' ? 'The free service has reached its daily 500-question limit. Please try again after 00:00 UTC.' : 'You have used your 10 free questions for today. Redeem a membership promo code or try again after 00:00 UTC.', code: result.reason, usage: result.status }, { status: 429 });
  return Response.json(result, { headers: { 'Cache-Control': 'no-store' } });
});
