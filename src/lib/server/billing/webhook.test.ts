/** @vitest-environment node */
import type Stripe from 'stripe';
import { beforeEach, describe, expect, it, vi } from 'vitest';
vi.mock('server-only', () => ({}));

const mocks = vi.hoisted(() => ({
  grantPoints: vi.fn(),
  upsertBillingMembership: vi.fn(),
  findUserByStripeCustomer: vi.fn(),
  listLineItems: vi.fn(),
  retrieveSubscription: vi.fn(),
  retrieveCustomer: vi.fn(),
}));

vi.mock('./config', () => ({
  getBillingConfig: () => ({ ultraPriceId: 'price_ultra', webhookSecret: 'whsec_test' }),
  ULTRA_PLAN_GIFTED_POINTS: 10_000,
  POINTS_PACKAGES: { starter: { points: 5_000 }, popular: { points: 10_000 }, premium: { points: 100_000 } },
  pointsPackageForPriceId: (priceId: string) => priceId === 'price_starter' ? 'starter' : null,
}));
vi.mock('./memberships', () => ({ findUserByStripeCustomer: mocks.findUserByStripeCustomer, upsertBillingMembership: mocks.upsertBillingMembership }));
vi.mock('./points', () => ({ grantPoints: mocks.grantPoints }));
vi.mock('./stripe', () => ({
  getStripe: () => ({
    checkout: { sessions: { listLineItems: mocks.listLineItems } },
    subscriptions: { retrieve: mocks.retrieveSubscription },
    customers: { retrieve: mocks.retrieveCustomer },
    webhooks: { constructEvent: vi.fn() },
  }),
}));

import { handleStripeWebhookEvent } from './webhook';

const event = (type: Stripe.Event.Type, object: unknown, id = 'evt_test') => ({ id, type, data: { object } }) as Stripe.Event;

beforeEach(() => {
  vi.clearAllMocks();
  mocks.upsertBillingMembership.mockResolvedValue({ id: 'membership_1', status: 'active', endsAt: null });
});

describe('Stripe billing webhook', () => {
  it('credits a paid points checkout from the actual configured line-item price', async () => {
    mocks.listLineItems.mockResolvedValue({ data: [{ price: { id: 'price_starter' } }] });
    await handleStripeWebhookEvent(event('checkout.session.completed', {
      id: 'cs_1', mode: 'payment', payment_status: 'paid', metadata: { type: 'points_purchase', userId: 'user_1', packageId: 'premium' },
    }));
    expect(mocks.grantPoints).toHaveBeenCalledWith(expect.objectContaining({ userId: 'user_1', points: 5_000, pointsType: 'purchased', stripeEventId: 'evt_test' }));
  });

  it('does not credit an unpaid points checkout', async () => {
    await handleStripeWebhookEvent(event('checkout.session.completed', {
      id: 'cs_1', mode: 'payment', payment_status: 'unpaid', metadata: { type: 'points_purchase', userId: 'user_1' },
    }));
    expect(mocks.listLineItems).not.toHaveBeenCalled();
    expect(mocks.grantPoints).not.toHaveBeenCalled();
  });

  it('uses subscription metadata and the configured Pro item for a paid invoice', async () => {
    const periodEnd = Math.floor(Date.now() / 1000) + 86_400;
    mocks.retrieveSubscription.mockResolvedValue({
      id: 'sub_1', status: 'active', metadata: { melodyUserId: 'user_1' },
      items: { data: [{ price: { id: 'price_ultra' }, current_period_end: periodEnd }] },
    });
    await handleStripeWebhookEvent(event('invoice.paid', {
      billing_reason: 'subscription_cycle', customer: 'cus_1',
      parent: { type: 'subscription_details', subscription_details: { subscription: 'sub_1' } },
    }));
    expect(mocks.findUserByStripeCustomer).not.toHaveBeenCalled();
    expect(mocks.upsertBillingMembership).toHaveBeenCalledWith(expect.objectContaining({ userId: 'user_1', stripeSubscriptionId: 'sub_1' }));
    expect(mocks.grantPoints).toHaveBeenCalledWith(expect.objectContaining({ userId: 'user_1', points: 10_000, pointsType: 'gifted', membershipId: 'membership_1' }));
  });
});
