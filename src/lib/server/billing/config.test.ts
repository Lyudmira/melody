/** @vitest-environment node */
import { afterEach, describe, expect, it, vi } from 'vitest';
vi.mock('server-only', () => ({}));
import { getBillingConfig, isBillingConfigured, pointsPackageForPriceId, POINTS_PACKAGES } from './config';

const keys = ['STRIPE_SECRET_KEY','STRIPE_WEBHOOK_SECRET','STRIPE_ULTRA_PRICE_ID','STRIPE_POINTS_STARTER_PRICE_ID','STRIPE_POINTS_POPULAR_PRICE_ID','STRIPE_POINTS_PREMIUM_PRICE_ID'] as const;
const saved = Object.fromEntries(keys.map((key) => [key, process.env[key]]));
afterEach(() => { for (const key of keys) { const value = saved[key]; if (value === undefined) delete process.env[key]; else process.env[key] = value; } });

describe('billing configuration', () => {
  it('reports optional billing as unavailable without a complete Stripe configuration', () => {
    for (const key of keys) delete process.env[key];
    expect(isBillingConfigured()).toBe(false);
  });

  it('maps configured price IDs to server-owned point packages', () => {
    Object.assign(process.env, {
      STRIPE_SECRET_KEY: 'sk_test', STRIPE_WEBHOOK_SECRET: 'whsec_test', STRIPE_ULTRA_PRICE_ID: 'price_ultra',
      STRIPE_POINTS_STARTER_PRICE_ID: 'price_start', STRIPE_POINTS_POPULAR_PRICE_ID: 'price_pop', STRIPE_POINTS_PREMIUM_PRICE_ID: 'price_premium',
    });
    expect(isBillingConfigured()).toBe(true);
    expect(getBillingConfig().pointsPriceIds.popular).toBe('price_pop');
    expect(pointsPackageForPriceId('price_premium')).toBe('premium');
    expect(pointsPackageForPriceId('unknown')).toBeNull();
    expect(POINTS_PACKAGES.starter.points).toBe(5_000);
  });
});
