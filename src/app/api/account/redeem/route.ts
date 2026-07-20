import { auth } from '@/lib/auth';
import { accessIdentity } from '@/lib/access';
import { getUsageStatus, redeemPromoCode } from '@/lib/usage';

export const runtime = 'nodejs';

export const POST = auth(async (request) => {
  if (!request.auth) return Response.json({ error: 'Unauthorized' }, { status: 401 });
  let body: { code?: unknown };
  try { body = (await request.json()) as { code?: unknown }; } catch { return Response.json({ error: 'Invalid JSON body' }, { status: 400 }); }
  if (typeof body.code !== 'string' || !body.code.trim()) return Response.json({ error: 'Promo code is required' }, { status: 400 });
  const identity = accessIdentity(request.auth);
  const result = await redeemPromoCode(identity.accountKey, body.code);
  if (!result.ok) return Response.json({ error: result.reason === 'used' ? 'This promo code has already been redeemed.' : 'Invalid promo code.' }, { status: 400 });
  return Response.json(await getUsageStatus(identity), { headers: { 'Cache-Control': 'no-store' } });
});
