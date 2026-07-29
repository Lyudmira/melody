import 'server-only';
import type { UsageDatabase, UsageDatabaseClient } from '@/lib/usage';

// Stripe subscriptions are stored as source='billing' rows in the same memberships table that
// already holds promo/manual/admin memberships, so the existing usage.ts access check
// (status='active' AND (ends_at IS NULL OR ends_at > now())) grants unlimited questions to paid
// subscribers with zero changes to that hot path. We upsert by stripe_subscription_id rather than
// inserting per event, so subscription.updated / invoice.paid redeliveries converge on one row.
export type StripeSubscriptionStatus = string;
export interface UpsertBillingMembershipInput {
  userId: string;
  stripeCustomerId: string;
  stripeSubscriptionId: string;
  stripeSubscriptionStatus: StripeSubscriptionStatus;
  currentPeriodEnd: Date | null;
}
export interface BillingMembership { id: string; status: string; endsAt: number | null }

const defaultDatabase = async (): Promise<UsageDatabase> => (await import('@/lib/server/db')).postgresPool;
const toMs = (value: Date | string | null) => value === null ? null : new Date(value).getTime();

async function transaction<T>(database: UsageDatabase, operation: (client: UsageDatabaseClient) => Promise<T>): Promise<T> {
  const client = await database.connect();
  try { await client.query('BEGIN'); const result = await operation(client); await client.query('COMMIT'); return result; }
  catch (error) { await client.query('ROLLBACK'); throw error; }
  finally { client.release(); }
}

// Map Stripe's subscription status enum onto Melody's own membership lifecycle. Only 'active' and
// 'trialing' grant access; 'canceled' terminates it; every other transient state (past_due,
// unpaid, incomplete, paused) is recorded as 'expired' so the subscriber loses unlimited access
// until a subsequent event flips them back to active, without deleting the row.
export const mapSubscriptionStatus = (stripeStatus: StripeSubscriptionStatus): 'active' | 'expired' | 'cancelled' => {
  if (stripeStatus === 'active' || stripeStatus === 'trialing') return 'active';
  if (stripeStatus === 'canceled') return 'cancelled';
  return 'expired';
};

export const upsertBillingMembership = async (input: UpsertBillingMembershipInput, database?: UsageDatabase): Promise<BillingMembership> => transaction(database ?? await defaultDatabase(), async (client) => {
  const now = new Date();
  const status = mapSubscriptionStatus(input.stripeSubscriptionStatus);
  const existing = await client.query<{ id: string; starts_at: Date | string }>(`SELECT id, starts_at FROM memberships WHERE stripe_subscription_id = $1 FOR UPDATE`, [input.stripeSubscriptionId]);
  // ends_at must stay strictly after starts_at (memberships_date_order); clamp to null when a
  // (rare) period end lands at or before the row's start so the check constraint can't trip.
  const startsAt = existing.rows[0] ? new Date(existing.rows[0].starts_at) : now;
  const endsAt = input.currentPeriodEnd && input.currentPeriodEnd.getTime() > startsAt.getTime() ? input.currentPeriodEnd : null;
  if (existing.rows[0]) {
    const updated = await client.query<{ id: string; status: string; ends_at: Date | string | null }>(`
      UPDATE memberships SET status = $2, stripe_customer_id = $3, stripe_subscription_status = $4, current_period_end = $5, ends_at = $6, updated_at = $7
      WHERE id = $1 RETURNING id, status, ends_at
    `, [existing.rows[0].id, status, input.stripeCustomerId, input.stripeSubscriptionStatus, input.currentPeriodEnd, endsAt, now]);
    return { id: updated.rows[0].id, status: updated.rows[0].status, endsAt: toMs(updated.rows[0].ends_at) };
  }
  const inserted = await client.query<{ id: string; status: string; ends_at: Date | string | null }>(`
    INSERT INTO memberships (user_id, source, status, starts_at, ends_at, stripe_customer_id, stripe_subscription_id, stripe_subscription_status, current_period_end, metadata)
    VALUES ($1, 'billing', $2, $3, $4, $5, $6, $7, $8, '{}'::jsonb) RETURNING id, status, ends_at
  `, [input.userId, status, startsAt, endsAt, input.stripeCustomerId, input.stripeSubscriptionId, input.stripeSubscriptionStatus, input.currentPeriodEnd]);
  return { id: inserted.rows[0].id, status: inserted.rows[0].status, endsAt: toMs(inserted.rows[0].ends_at) };
});

// Look up the Melody user that owns a Stripe customer. Billing events reference customers/
// subscriptions, not Melody user ids, so we resolve through an existing billing membership first
// (the reliable link once a subscription exists) and fall back to email match for the very first
// checkout, matching how get-saas locates users by customer email.
export const findUserByStripeCustomer = async (stripeCustomerId: string, email: string | null, database?: UsageDatabase): Promise<string | null> => {
  const db = database ?? await defaultDatabase();
  const byMembership = await db.query<{ user_id: string }>(`SELECT user_id FROM memberships WHERE stripe_customer_id = $1 ORDER BY created_at DESC LIMIT 1`, [stripeCustomerId]);
  if (byMembership.rows[0]) return byMembership.rows[0].user_id;
  if (!email) return null;
  const byEmail = await db.query<{ id: string }>(`SELECT id FROM users WHERE lower(email) = lower($1) LIMIT 1`, [email]);
  return byEmail.rows[0]?.id ?? null;
};
