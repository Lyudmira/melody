import 'server-only';
import { z } from 'zod';

// Point package and subscription plan shapes are configuration, not environment-dependent
// secrets, so they are plain constants rather than parsed from process.env like the Stripe
// price IDs below. Point counts and membership duration mirror the get-saas reference template
// (see /tmp/get-saas/lib/stripe.ts) but are adapted to Melody's split memberships/points_balances
// schema instead of columns on a single users row.
export const ULTRA_PLAN_GIFTED_POINTS = 10_000;
export const ULTRA_PLAN_MEMBERSHIP_DAYS = 30;

export const POINTS_PACKAGES = {
  starter: { points: 5_000 },
  popular: { points: 10_000 },
  premium: { points: 100_000 },
} as const;
export type PointsPackageId = keyof typeof POINTS_PACKAGES;

const billingSchema = z.object({
  STRIPE_SECRET_KEY: z.string().min(1),
  STRIPE_WEBHOOK_SECRET: z.string().min(1),
  STRIPE_ULTRA_PRICE_ID: z.string().min(1),
  STRIPE_POINTS_STARTER_PRICE_ID: z.string().min(1),
  STRIPE_POINTS_POPULAR_PRICE_ID: z.string().min(1),
  STRIPE_POINTS_PREMIUM_PRICE_ID: z.string().min(1),
});

export interface BillingConfig {
  secretKey: string;
  webhookSecret: string;
  ultraPriceId: string;
  pointsPriceIds: Record<PointsPackageId, string>;
}

export const getBillingConfig = (): BillingConfig => {
  const env = billingSchema.parse(process.env);
  return {
    secretKey: env.STRIPE_SECRET_KEY,
    webhookSecret: env.STRIPE_WEBHOOK_SECRET,
    ultraPriceId: env.STRIPE_ULTRA_PRICE_ID,
    pointsPriceIds: {
      starter: env.STRIPE_POINTS_STARTER_PRICE_ID,
      popular: env.STRIPE_POINTS_POPULAR_PRICE_ID,
      premium: env.STRIPE_POINTS_PREMIUM_PRICE_ID,
    },
  };
};

// Billing is optional: deployments without Stripe configured should not crash on import, only
// when a billing route or webhook is actually invoked. isBillingConfigured lets callers guard
// (e.g. hide the pricing UI, 404 the webhook route) without triggering the zod parse above.
export const isBillingConfigured = () => billingSchema.safeParse(process.env).success;

export const pointsPackageForPriceId = (priceId: string): PointsPackageId | null => {
  const config = getBillingConfig();
  return (Object.keys(config.pointsPriceIds) as PointsPackageId[]).find((id) => config.pointsPriceIds[id] === priceId) ?? null;
};
