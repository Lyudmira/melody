import 'server-only';
import type { UsageDatabase, UsageDatabaseClient } from '@/lib/usage';

// Points model, adapted from the get-saas reference (which kept balances as columns on `users`)
// to Melody's split points_balances (hot-path current state) + points_ledger (append-only audit)
// tables. Two point buckets: purchased points never expire; gifted points are granted per paid
// billing period and lazily zeroed once giftedPointsExpireAt passes, mirroring get-saas's
// isExpired check but without a cron job.
export type PointsType = 'purchased' | 'gifted';
export type PointsAction = 'grant' | 'use' | 'expire' | 'refund' | 'adjustment';
export interface PointsBalance { purchasedPoints: number; giftedPoints: number; giftedPointsExpireAt: number | null; totalPoints: number }

const defaultDatabase = async (): Promise<UsageDatabase> => (await import('@/lib/server/db')).postgresPool;
const toMs = (value: Date | string | null) => value === null ? null : new Date(value).getTime();

async function transaction<T>(database: UsageDatabase, operation: (client: UsageDatabaseClient) => Promise<T>): Promise<T> {
  const client = await database.connect();
  try { await client.query('BEGIN'); const result = await operation(client); await client.query('COMMIT'); return result; }
  catch (error) { await client.query('ROLLBACK'); throw error; }
  finally { client.release(); }
}

interface BalanceRow extends Record<string, unknown> { purchased_points: number; gifted_points: number; gifted_points_expire_at: Date | string | null }
const shape = (row: BalanceRow | undefined): PointsBalance => {
  const purchasedPoints = row?.purchased_points ?? 0;
  const giftedPoints = row?.gifted_points ?? 0;
  const giftedPointsExpireAt = toMs(row?.gifted_points_expire_at ?? null);
  return { purchasedPoints, giftedPoints, giftedPointsExpireAt, totalPoints: purchasedPoints + giftedPoints };
};

// Lazily expire gifted points inside an already-open transaction holding a row lock. Called on
// every balance read/mutation path so a lapsed subscription's gifted points stop counting the
// moment they are next touched, without a scheduled job. Writes an 'expire' ledger row for audit.
export async function expireGiftedIfLapsedInTransaction(client: UsageDatabaseClient, userId: string, now: Date, row: BalanceRow | undefined): Promise<BalanceRow | undefined> {
  if (!row) return row;
  const expireAt = row.gifted_points_expire_at === null ? null : new Date(row.gifted_points_expire_at);
  if (expireAt === null || expireAt.getTime() > now.getTime() || row.gifted_points <= 0) return row;
  const zeroed = row.gifted_points;
  await client.query(`UPDATE points_balances SET gifted_points = 0, gifted_points_expire_at = NULL, updated_at = $2 WHERE user_id = $1`, [userId, now]);
  await client.query(`INSERT INTO points_ledger (user_id, points, points_type, action, description) VALUES ($1, $2, 'gifted', 'expire', $3)`, [userId, -zeroed, 'Gifted points expired with the billing period']);
  return { ...row, gifted_points: 0, gifted_points_expire_at: null };
}

async function lockedBalance(client: UsageDatabaseClient, userId: string, now: Date): Promise<BalanceRow | undefined> {
  const existing = await client.query<BalanceRow>(`SELECT purchased_points, gifted_points, gifted_points_expire_at FROM points_balances WHERE user_id = $1 FOR UPDATE`, [userId]);
  return expireGiftedIfLapsedInTransaction(client, userId, now, existing.rows[0]);
}

export const getPointsBalance = async (userId: string, database?: UsageDatabase): Promise<PointsBalance> => transaction(database ?? await defaultDatabase(), async (client) => {
  const now = new Date();
  return shape(await lockedBalance(client, userId, now));
});

export class InsufficientPointsError extends Error { constructor() { super('Insufficient points'); } }

// Idempotency backstop for webhook-driven grants. A prior ledger row carrying the same
// stripeEventId means this Stripe event was already applied, so callers must no-op. This is a
// SELECT under the balance row lock for the common sequential-redelivery case; the partial unique
// index on points_ledger.stripe_event_id is the concurrency backstop (a racing duplicate raises
// 23505 and aborts that transaction) so a balance can never be credited twice for one event.
async function alreadyApplied(client: UsageDatabaseClient, stripeEventId: string | null): Promise<boolean> {
  if (!stripeEventId) return false;
  const existing = await client.query(`SELECT id FROM points_ledger WHERE stripe_event_id = $1 LIMIT 1`, [stripeEventId]);
  return existing.rows.length > 0;
}

export interface GrantPointsInput { userId: string; points: number; pointsType: PointsType; description?: string; membershipId?: string; stripeEventId?: string; giftedExpiresAt?: Date | null }

// Credit points. Purchased grants accumulate and never expire. Gifted grants set/refresh the
// expiry to the current billing period end; because each paid period grants a fixed gifted
// amount, gifted balance is replaced (not accumulated) so a lapsed-then-renewed subscription
// never stacks stale gifted points. Returns the balance after the grant (or the unchanged balance
// when the event was already applied).
export const grantPoints = async (input: GrantPointsInput, database?: UsageDatabase): Promise<PointsBalance> => transaction(database ?? await defaultDatabase(), async (client) => {
  const now = new Date();
  if (input.points <= 0) throw new Error('grantPoints requires a positive amount');
  const current = await lockedBalance(client, input.userId, now);
  if (await alreadyApplied(client, input.stripeEventId ?? null)) return shape(current);
  if (input.pointsType === 'purchased') {
    await client.query(`
      INSERT INTO points_balances (user_id, purchased_points, updated_at) VALUES ($1, $2, $3)
      ON CONFLICT (user_id) DO UPDATE SET purchased_points = points_balances.purchased_points + EXCLUDED.purchased_points, updated_at = EXCLUDED.updated_at
    `, [input.userId, input.points, now]);
  } else {
    await client.query(`
      INSERT INTO points_balances (user_id, gifted_points, gifted_points_expire_at, updated_at) VALUES ($1, $2, $3, $4)
      ON CONFLICT (user_id) DO UPDATE SET gifted_points = EXCLUDED.gifted_points, gifted_points_expire_at = EXCLUDED.gifted_points_expire_at, updated_at = EXCLUDED.updated_at
    `, [input.userId, input.points, input.giftedExpiresAt ?? null, now]);
  }
  await client.query(`INSERT INTO points_ledger (user_id, points, points_type, action, description, membership_id, stripe_event_id) VALUES ($1, $2, $3, 'grant', $4, $5, $6)`, [input.userId, input.points, input.pointsType, input.description ?? null, input.membershipId ?? null, input.stripeEventId ?? null]);
  return shape(await lockedBalance(client, input.userId, now));
});

// Spend points, drawing gifted points first (they expire, so use them before purchased) then
// purchased, matching the get-saas usePoints ordering. Writes one ledger row per bucket touched.

export async function consumePointsInTransaction(client: UsageDatabaseClient, userId: string, amount: number, description: string): Promise<PointsBalance> {
  const now = new Date();
  if (amount <= 0) throw new Error('consumePoints requires a positive amount');
  const current = shape(await lockedBalance(client, userId, now));
  if (current.totalPoints < amount) throw new InsufficientPointsError();
  const giftedUsed = Math.min(current.giftedPoints, amount);
  const purchasedUsed = amount - giftedUsed;
  const nextGiftedPoints = current.giftedPoints - giftedUsed;
  const nextPurchasedPoints = current.purchasedPoints - purchasedUsed;
  const updated = await client.query(`UPDATE points_balances SET gifted_points = $2, purchased_points = $3, updated_at = $4 WHERE user_id = $1`, [userId, nextGiftedPoints, nextPurchasedPoints, now]);
  if (updated.rowCount !== 1) throw new Error('Points balance disappeared while locked');
  if (giftedUsed > 0) await client.query(`INSERT INTO points_ledger (user_id, points, points_type, action, description) VALUES ($1, $2, 'gifted', 'use', $3)`, [userId, -giftedUsed, description]);
  if (purchasedUsed > 0) await client.query(`INSERT INTO points_ledger (user_id, points, points_type, action, description) VALUES ($1, $2, 'purchased', 'use', $3)`, [userId, -purchasedUsed, description]);
  return shape(await lockedBalance(client, userId, now));
}

export const consumePoints = async (userId: string, amount: number, description: string, database?: UsageDatabase): Promise<PointsBalance> => transaction(database ?? await defaultDatabase(), (client) => consumePointsInTransaction(client, userId, amount, description));
