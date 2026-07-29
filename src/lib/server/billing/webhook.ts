import 'server-only';
import type Stripe from 'stripe';
import { getBillingConfig, ULTRA_PLAN_GIFTED_POINTS, pointsPackageForPriceId, POINTS_PACKAGES } from './config';
import { getStripe } from './stripe';
import { findUserByStripeCustomer, upsertBillingMembership } from './memberships';
import { grantPoints } from './points';

export class InvalidSignatureError extends Error { constructor() { super('Invalid Stripe webhook signature'); } }

// Verify the raw request body against STRIPE_WEBHOOK_SECRET. Must run on the untouched request
// text (not a re-serialized JSON.parse), which is why the route handler reads request.text().
export const verifyStripeWebhook = (payload: string, signature: string | null): Stripe.Event => {
  if (!signature) throw new InvalidSignatureError();
  try { return getStripe().webhooks.constructEvent(payload, signature, getBillingConfig().webhookSecret); }
  catch { throw new InvalidSignatureError(); }
};

const proSubscriptionItem = (subscription: Stripe.Subscription) => subscription.items.data.find((item) => item.price.id === getBillingConfig().ultraPriceId);

const subscriptionPeriodEnd = (subscription: Stripe.Subscription): Date | null => {
  const end = proSubscriptionItem(subscription)?.current_period_end;
  return end ? new Date(end * 1000) : null;
};

async function resolveUserId(customerId: string, event: Stripe.Event): Promise<string | null> {
  const stripe = getStripe();
  const customer = await stripe.customers.retrieve(customerId);
  const email = customer && !customer.deleted ? customer.email : null;
  const userId = await findUserByStripeCustomer(customerId, email);
  if (!userId) console.error('Stripe webhook: no Melody user found for customer', { customerId, eventId: event.id, eventType: event.type });
  return userId;
}

// checkout.session.completed only fires the one-off points purchase path here; subscription
// checkouts are intentionally left to invoice.paid below, since that is the event that recurs on
// every renewal and carries the authoritative period end - handling subscription grants in both
// places would risk double-crediting the first period.
async function handleCheckoutCompleted(session: Stripe.Checkout.Session, event: Stripe.Event) {
  if (session.mode !== 'payment' || session.payment_status !== 'paid' || session.metadata?.type !== 'points_purchase') return;
  const userId = session.metadata.userId;
  const lineItems = await getStripe().checkout.sessions.listLineItems(session.id, { limit: 2 });
  const priceId = lineItems.data.length === 1 ? lineItems.data[0]?.price?.id : null;
  const packageId = priceId ? pointsPackageForPriceId(priceId) : null;
  if (!userId || !packageId) {
    console.error('Stripe webhook: points purchase does not match a configured package', { eventId: event.id, sessionId: session.id, priceId });
    return;
  }
  await grantPoints({
    userId,
    points: POINTS_PACKAGES[packageId].points,
    pointsType: 'purchased',
    description: `Purchased ${POINTS_PACKAGES[packageId].points.toLocaleString()} points`,
    stripeEventId: event.id,
  });
}

// invoice.paid covers both the first subscription payment and every renewal, and is the only
// event carrying a confirmed payment plus the line item's authoritative current_period_end, so
// gifted points are granted here rather than off checkout.session.completed or
// subscription.updated (which can fire before payment settles or without a period change).
async function handleInvoicePaid(invoice: Stripe.Invoice, event: Stripe.Event) {
  const parent = invoice.parent;
  if (parent?.type !== 'subscription_details' || !parent.subscription_details?.subscription) return;
  const subscriptionId = typeof parent.subscription_details.subscription === 'string' ? parent.subscription_details.subscription : parent.subscription_details.subscription.id;
  const customerId = typeof invoice.customer === 'string' ? invoice.customer : invoice.customer?.id;
  if (!customerId) return;
  const subscription = await getStripe().subscriptions.retrieve(subscriptionId);
  const metadataUserId = subscription.metadata.melodyUserId;
  const userId = metadataUserId || await resolveUserId(customerId, event);
  if (!userId) return;
  const periodEnd = subscriptionPeriodEnd(subscription);
  if (!proSubscriptionItem(subscription) || !periodEnd) {
    console.error('Stripe webhook: paid subscription does not contain the configured Ultra price', { eventId: event.id, subscriptionId });
    return;
  }
  const membership = await upsertBillingMembership({
    userId,
    stripeCustomerId: customerId,
    stripeSubscriptionId: subscription.id,
    stripeSubscriptionStatus: subscription.status,
    currentPeriodEnd: periodEnd,
  });
  await grantPoints({
    userId,
    points: ULTRA_PLAN_GIFTED_POINTS,
    pointsType: 'gifted',
    description: invoice.billing_reason === 'subscription_create' ? 'Subscribed to the Ultra plan' : 'Ultra plan renewal',
    membershipId: membership.id,
    giftedExpiresAt: periodEnd,
    stripeEventId: event.id,
  });
}

// Subscription-level events (plan changes, dunning retries succeeding/failing, portal
// cancellations) update status without granting or revoking points; point grants/expiry stay tied
// to invoice.paid and the lazy gifted-points expiry check in points.ts respectively.
async function handleSubscriptionUpdated(subscription: Stripe.Subscription, event: Stripe.Event) {
  if (!proSubscriptionItem(subscription)) return;
  const customerId = typeof subscription.customer === 'string' ? subscription.customer : subscription.customer.id;
  const userId = subscription.metadata.melodyUserId || await resolveUserId(customerId, event);
  if (!userId) return;
  await upsertBillingMembership({
    userId,
    stripeCustomerId: customerId,
    stripeSubscriptionId: subscription.id,
    stripeSubscriptionStatus: subscription.status,
    currentPeriodEnd: subscriptionPeriodEnd(subscription),
  });
}

export async function handleStripeWebhookEvent(event: Stripe.Event): Promise<void> {
  switch (event.type) {
    case 'checkout.session.completed':
    case 'checkout.session.async_payment_succeeded': return handleCheckoutCompleted(event.data.object, event);
    case 'invoice.paid': return handleInvoicePaid(event.data.object, event);
    case 'customer.subscription.updated':
    case 'customer.subscription.deleted': return handleSubscriptionUpdated(event.data.object, event);
    default: return;
  }
}
