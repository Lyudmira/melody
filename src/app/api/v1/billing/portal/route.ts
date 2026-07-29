import { isBillingConfigured } from '@/lib/server/billing/config';
import { apiJson, withV1Auth } from '@/lib/server/workspace/api';
import { createBillingPortalSession } from '@/lib/server/billing/checkout';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

export const POST = withV1Auth(async (request, requestId) => {
  if (!isBillingConfigured()) return apiJson(requestId, { error: { code: 'billing_unavailable', message: 'Billing is not configured', requestId } }, 503);
  const appUrl = process.env.NEXT_PUBLIC_APP_URL || new URL(request.url).origin;
  const result = await createBillingPortalSession({ userId: request.auth.user.id, appUrl });
  if (!result) return apiJson(requestId, { error: { code: 'no_stripe_customer', message: 'No billing account found for this user', requestId } }, 404);
  return apiJson(requestId, result);
});
