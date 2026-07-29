import { isBillingConfigured } from '@/lib/server/billing/config';
import { handleStripeWebhookEvent, InvalidSignatureError, verifyStripeWebhook } from '@/lib/server/billing/webhook';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

export async function POST(request: Request) {
  if (!isBillingConfigured()) return Response.json({ error: 'Billing is not configured' }, { status: 404 });
  try {
    const event = verifyStripeWebhook(await request.text(), request.headers.get('stripe-signature'));
    await handleStripeWebhookEvent(event);
    return Response.json({ received: true });
  } catch (error) {
    if (error instanceof InvalidSignatureError) return Response.json({ error: error.message }, { status: 400 });
    console.error('Stripe webhook handling failed', error);
    return Response.json({ error: 'Webhook handling failed' }, { status: 500 });
  }
}
