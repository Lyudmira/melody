import 'server-only';
import { getStripe } from './stripe';
import { getBillingConfig, POINTS_PACKAGES, type PointsPackageId } from './config';
import type { UsageDatabase } from '@/lib/usage';

const defaultDatabase = async (): Promise<UsageDatabase> => (await import('@/lib/server/db')).postgresPool;

// Reuse the Stripe customer already on file for this user (recorded the first time any
// membership row picked one up) before falling back to a fresh Customers.list/create pair, so a
// returning subscriber's second purchase does not create a duplicate Stripe customer.
async function resolveCustomerId(userId: string, email: string, name: string | null, database?: UsageDatabase): Promise<string> {
  const db = database ?? await defaultDatabase();
  const existing = await db.query<{ stripe_customer_id: string | null }>(`SELECT stripe_customer_id FROM memberships WHERE user_id = $1 AND stripe_customer_id IS NOT NULL ORDER BY created_at DESC LIMIT 1`, [userId]);
  if (existing.rows[0]?.stripe_customer_id) return existing.rows[0].stripe_customer_id;
  const stripe = getStripe();
  const found = await stripe.customers.list({ email, limit: 1 });
  if (found.data[0]) return found.data[0].id;
  const created = await stripe.customers.create({ email, name: name ?? undefined, metadata: { melodyUserId: userId } });
  return created.id;
}

export interface CreateCheckoutInput { userId: string; email: string; name: string | null; appUrl: string }

export const createSubscriptionCheckout = async (input: CreateCheckoutInput): Promise<{ url: string }> => {
  const stripe = getStripe();
  const customerId = await resolveCustomerId(input.userId, input.email, input.name);
  const session = await stripe.checkout.sessions.create({
    customer: customerId,
    mode: 'subscription',
    line_items: [{ price: getBillingConfig().ultraPriceId, quantity: 1 }],
    success_url: `${input.appUrl}/settings?billing=success`,
    cancel_url: `${input.appUrl}/settings?billing=cancelled`,
    metadata: { userId: input.userId, type: 'subscription' },
    subscription_data: { metadata: { melodyUserId: input.userId } },
  });
  if (!session.url) throw new Error('Stripe did not return a checkout URL');
  return { url: session.url };
};

export const createPointsCheckout = async (input: CreateCheckoutInput & { packageId: PointsPackageId }): Promise<{ url: string }> => {
  const stripe = getStripe();
  const customerId = await resolveCustomerId(input.userId, input.email, input.name);
  const config = getBillingConfig();
  const session = await stripe.checkout.sessions.create({
    customer: customerId,
    mode: 'payment',
    line_items: [{ price: config.pointsPriceIds[input.packageId], quantity: 1 }],
    success_url: `${input.appUrl}/settings?billing=success`,
    cancel_url: `${input.appUrl}/settings?billing=cancelled`,
    metadata: { userId: input.userId, type: 'points_purchase', packageId: input.packageId, points: String(POINTS_PACKAGES[input.packageId].points) },
  });
  if (!session.url) throw new Error('Stripe did not return a checkout URL');
  return { url: session.url };
};

export const createBillingPortalSession = async (input: { userId: string; appUrl: string }): Promise<{ url: string } | null> => {
  const db = await defaultDatabase();
  const existing = await db.query<{ stripe_customer_id: string | null }>(`SELECT stripe_customer_id FROM memberships WHERE user_id = $1 AND stripe_customer_id IS NOT NULL ORDER BY created_at DESC LIMIT 1`, [input.userId]);
  const customerId = existing.rows[0]?.stripe_customer_id;
  if (!customerId) return null;
  const session = await getStripe().billingPortal.sessions.create({ customer: customerId, return_url: `${input.appUrl}/settings` });
  return { url: session.url };
};
