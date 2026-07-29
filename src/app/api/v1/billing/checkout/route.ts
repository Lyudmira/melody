import { isBillingConfigured } from '@/lib/server/billing/config';
import { apiJson, readJson, withV1Auth } from '@/lib/server/workspace/api';
import { billingCheckoutSchema } from '@/lib/workspace-contract';
import { createPointsCheckout, createSubscriptionCheckout } from '@/lib/server/billing/checkout';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

export const POST = withV1Auth(async (request, requestId) => {
  if (!isBillingConfigured()) return apiJson(requestId, { error: { code: 'billing_unavailable', message: 'Billing is not configured', requestId } }, 503);
  const input = await readJson(request, billingCheckoutSchema);
  const appUrl = process.env.NEXT_PUBLIC_APP_URL || new URL(request.url).origin;
  const email = request.auth.user.email;
  if (!email) return apiJson(requestId, { error: { code: 'email_required', message: 'A verified email is required for billing', requestId } }, 400);
  const shared = { userId: request.auth.user.id, email, name: request.auth.user.name ?? null, appUrl };
  const result = input.kind === 'subscription' ? await createSubscriptionCheckout(shared) : await createPointsCheckout({ ...shared, packageId: input.packageId });
  return apiJson(requestId, result);
});
