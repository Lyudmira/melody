import { createHash, randomBytes } from 'node:crypto';
import type { NodePgDatabase } from 'drizzle-orm/node-postgres';
import type * as schema from './server/db/schema';
import { availableGenerationPointsInTransaction, settleGenerationCharge, generationPointsCost } from './server/billing/metering';

export const FREE_DAILY_USER_POINTS = 100;
export const FREE_DAILY_GLOBAL_LIMIT = 500;
export const PROMO_MEMBERSHIP_DAYS = 30;
const QUESTION_RUN_TTL_MS = 30 * 60 * 1000;

export interface AccessIdentity { accountKey: string; isAdmin: boolean }
export interface UsageStatus {
  day: string;
  globalLimit: number;
  globalRemaining: number | null;
  globalUsed: number;
  isAdmin: boolean;
  isMember: boolean;
  membershipExpiresAt: number | null;
  userLimit: number;
  userRemaining: number | null;
  userUsed: number;
  freePointsLimit: number;
  freePointsRemaining: number;
  freePointsUsed: number;
}
export type ConsumeQuestionResult = { allowed: true; status: UsageStatus } | { allowed: false; reason: 'global-limit' | 'user-limit'; status: UsageStatus };
export type QuestionStage = 'direct' | 'html' | 'preamble' | 'source';
export type ReserveQuestionResult = { allowed: true; requestToken: string; status: UsageStatus } | { allowed: false; reason: 'global-limit' | 'user-limit'; status: UsageStatus };
export type RedeemPromoResult = { ok: true; membershipExpiresAt: number } | { ok: false; reason: 'invalid' | 'used' };

type QueryResult<Row> = { rowCount: number | null; rows: Row[] };
export interface UsageQueryable { query<Row extends Record<string, unknown> = Record<string, unknown>>(text: string, values?: unknown[]): Promise<QueryResult<Row>> }
export interface UsageDatabase extends UsageQueryable { connect(): Promise<UsageDatabaseClient> }
export interface UsageDatabaseClient extends UsageQueryable { release(): void }
export type DrizzleDatabase = NodePgDatabase<typeof schema>;

const defaultDatabase = async (): Promise<UsageDatabase> => (await import('./server/db')).postgresPool;
const utcDay = (date = new Date()) => date.toISOString().slice(0, 10);
const hashToken = (value: string) => createHash('sha256').update(value.trim().toUpperCase()).digest('hex');
const toMilliseconds = (value: Date | string | null) => value === null ? null : new Date(value).getTime();

async function transaction<T>(database: UsageDatabase, operation: (client: UsageDatabaseClient) => Promise<T>): Promise<T> {
  const client = await database.connect();
  try {
    await client.query('BEGIN');
    const result = await operation(client);
    await client.query('COMMIT');
    return result;
  } catch (error) {
    await client.query('ROLLBACK');
    throw error;
  } finally {
    client.release();
  }
}

async function statusSnapshot(database: UsageQueryable, identity: AccessIdentity, day: string, now: Date, lockMembership = false): Promise<UsageStatus> {
  const membership = await database.query<{ ends_at: Date | string | null }>(`
    SELECT ends_at FROM memberships
    WHERE user_id = $1 AND status = 'active' AND (ends_at IS NULL OR ends_at > $2)
    ${lockMembership ? 'FOR SHARE' : ''}
  `, [identity.accountKey, now]);
  const counts = await database.query<{ global_used: number; user_used: number; points_used: number }>(`
    SELECT
      coalesce((SELECT accepted_count FROM quota_global_daily WHERE quota_date = $1), 0)::int AS global_used,
      coalesce((SELECT accepted_count FROM quota_daily WHERE user_id = $2 AND quota_date = $1), 0)::int AS user_used,
      coalesce((SELECT points_used FROM quota_daily WHERE user_id = $2 AND quota_date = $1), 0)::int AS points_used
  `, [day, identity.accountKey]);
  const expiryValues = membership.rows.map((row) => toMilliseconds(row.ends_at));
  const membershipExpiresAt = expiryValues.includes(null) ? null : expiryValues.length ? Math.max(...expiryValues as number[]) : null;
  const isMember = membership.rows.length > 0;
  const globalUsed = counts.rows[0]?.global_used ?? 0;
  const userUsed = counts.rows[0]?.user_used ?? 0;
  const unlimited = identity.isAdmin || isMember;
  const freePointsUsed = counts.rows[0]?.points_used ?? 0;
  return {
    day,
    globalLimit: FREE_DAILY_GLOBAL_LIMIT,
    globalRemaining: unlimited ? null : Math.max(0, FREE_DAILY_GLOBAL_LIMIT - globalUsed),
    globalUsed,
    isAdmin: identity.isAdmin,
    isMember,
    membershipExpiresAt,
    userLimit: FREE_DAILY_USER_POINTS,
    userRemaining: unlimited ? null : Math.max(0, FREE_DAILY_USER_POINTS - freePointsUsed),
    userUsed,
    freePointsLimit: FREE_DAILY_USER_POINTS,
    freePointsRemaining: Math.max(0, FREE_DAILY_USER_POINTS - freePointsUsed),
    freePointsUsed,
  };
}

export const getUsageStatus = async (identity: AccessIdentity, database?: UsageDatabase): Promise<UsageStatus> => {
  const now = new Date();
  database ??= await defaultDatabase();
  return statusSnapshot(database, identity, utcDay(now), now);
};

export async function consumeQuestionInTransaction(client: UsageDatabaseClient, identity: AccessIdentity, now: Date): Promise<ConsumeQuestionResult> {
  const day = utcDay(now);
  await client.query(`INSERT INTO quota_global_daily (quota_date) VALUES ($1) ON CONFLICT (quota_date) DO NOTHING`, [day]);
  await client.query(`SELECT quota_date FROM quota_global_daily WHERE quota_date = $1 FOR UPDATE`, [day]);
  await client.query(`INSERT INTO quota_daily (user_id, quota_date) VALUES ($1, $2) ON CONFLICT (user_id, quota_date) DO NOTHING`, [identity.accountKey, day]);
  await client.query(`SELECT user_id FROM quota_daily WHERE user_id = $1 AND quota_date = $2 FOR UPDATE`, [identity.accountKey, day]);
  const status = await statusSnapshot(client, identity, day, now, true);
  if (status.isAdmin || status.isMember) return { allowed: true, status };
  if (status.globalUsed >= FREE_DAILY_GLOBAL_LIMIT) return { allowed: false, reason: 'global-limit', status };
  const available = await availableGenerationPointsInTransaction(client, identity.accountKey, now);
  if (available.totalPoints <= 0) return { allowed: false, reason: 'user-limit', status };
  await client.query(`UPDATE quota_global_daily SET accepted_count = accepted_count + 1, updated_at = $2 WHERE quota_date = $1`, [day, now]);
  await client.query(`UPDATE quota_daily SET accepted_count = accepted_count + 1, updated_at = $3 WHERE user_id = $1 AND quota_date = $2`, [identity.accountKey, day, now]);
  return { allowed: true, status: { ...status, globalUsed: status.globalUsed + 1, userUsed: status.userUsed + 1, globalRemaining: FREE_DAILY_GLOBAL_LIMIT - status.globalUsed - 1 } };
}

export const consumeQuestion = async (identity: AccessIdentity, database?: UsageDatabase): Promise<ConsumeQuestionResult> => transaction(database ?? await defaultDatabase(), (client) => consumeQuestionInTransaction(client, identity, new Date()));

export const reserveQuestion = async (identity: AccessIdentity, database?: UsageDatabase): Promise<ReserveQuestionResult> => transaction(database ?? await defaultDatabase(), async (client) => {
  const now = new Date();
  const consumed = await consumeQuestionInTransaction(client, identity, now);
  if (!consumed.allowed) return consumed;
  const requestToken = randomBytes(24).toString('base64url');
  await client.query(`INSERT INTO question_runs (user_id, token_hash, expires_at) VALUES ($1, $2, $3)`, [identity.accountKey, hashToken(requestToken), new Date(now.getTime() + QUESTION_RUN_TTL_MS)]);
  return { allowed: true, requestToken, status: consumed.status };
});

export const authorizeQuestionStage = async (accountKey: string, requestToken: string, stage: QuestionStage, database?: UsageDatabase): Promise<boolean> => transaction(database ?? await defaultDatabase(), async (client) => {
  const run = await client.query<{ id: string; expires_at: Date | string }>(`SELECT id, expires_at FROM question_runs WHERE token_hash = $1 AND user_id = $2 FOR UPDATE`, [hashToken(requestToken), accountKey]);
  if (!run.rows[0] || new Date(run.rows[0].expires_at).getTime() <= Date.now()) return false;
  const stages = await client.query<{ stage: QuestionStage }>(`SELECT stage FROM question_run_stages WHERE run_id = $1`, [run.rows[0].id]);
  if (stages.rows.some((row) => row.stage === stage)) return false;
  const directConflicts = stage === 'direct' && stages.rows.some((row) => row.stage === 'source' || row.stage === 'html');
  const pipelineConflicts = (stage === 'source' || stage === 'html') && stages.rows.some((row) => row.stage === 'direct');
  if (directConflicts || pipelineConflicts) return false;
  const inserted = await client.query(`INSERT INTO question_run_stages (run_id, stage) VALUES ($1, $2) ON CONFLICT (run_id, stage) DO NOTHING`, [run.rows[0].id, stage]);
  return inserted.rowCount === 1;
});

export const redeemPromoCode = async (accountKey: string, code: string, database?: UsageDatabase): Promise<RedeemPromoResult> => transaction(database ?? await defaultDatabase(), async (client) => {
  const now = new Date();
  const promo = await client.query<{ disabled_at: Date | string | null; duration_days: number; expires_at: Date | string | null; id: string; max_redemptions: number; redemption_count: number }>(`
    SELECT id, duration_days, max_redemptions, redemption_count, expires_at, disabled_at
    FROM promo_codes WHERE code_hash = $1 FOR UPDATE
  `, [hashToken(code)]);
  const row = promo.rows[0];
  if (!row || row.disabled_at !== null || (row.expires_at !== null && new Date(row.expires_at).getTime() <= now.getTime())) return { ok: false, reason: 'invalid' };
  const existing = await client.query(`SELECT id FROM promo_redemptions WHERE promo_code_id = $1 AND user_id = $2`, [row.id, accountKey]);
  if (existing.rows.length || row.redemption_count >= row.max_redemptions) return { ok: false, reason: 'used' };
  const membership = await client.query<{ ends_at: Date | string | null }>(`
    SELECT ends_at FROM memberships
    WHERE user_id = $1 AND status = 'active' AND (ends_at IS NULL OR ends_at > $2)
    FOR UPDATE
  `, [accountKey, now]);
  const currentExpiries = membership.rows.map((item) => toMilliseconds(item.ends_at));
  const hasUnlimitedMembership = currentExpiries.includes(null);
  const currentExpiry = hasUnlimitedMembership ? null : currentExpiries.length ? Math.max(...currentExpiries as number[]) : null;
  const startsAt = new Date(Math.max(now.getTime(), currentExpiry ?? 0));
  const membershipExpiresAt = new Date(startsAt.getTime() + row.duration_days * 86_400_000);
  const insertedMembership = await client.query<{ id: string }>(`
    INSERT INTO memberships (user_id, source, source_reference, status, starts_at, ends_at, metadata)
    VALUES ($1, 'promo', $2, 'active', $3, $4, $5::jsonb) RETURNING id
  `, [accountKey, `${row.id}:${accountKey}`, startsAt, membershipExpiresAt, JSON.stringify({ durationDays: row.duration_days, promoCodeId: row.id })]);
  await client.query(`INSERT INTO promo_redemptions (promo_code_id, user_id, membership_id, redeemed_at) VALUES ($1, $2, $3, $4)`, [row.id, accountKey, insertedMembership.rows[0].id, now]);
  await client.query(`UPDATE promo_codes SET redemption_count = redemption_count + 1 WHERE id = $1`, [row.id]);
  return { ok: true, membershipExpiresAt: membershipExpiresAt.getTime() };
});


export interface QuestionStageSettlement { inputTokens: number; outputTokens: number; points: number; freePointsUsed: number; balancePointsUsed: number; unpaidPoints: number }

export const settleQuestionStage = async (identity: AccessIdentity, requestToken: string, stage: QuestionStage, inputTokens: number, outputTokens: number, database?: UsageDatabase): Promise<QuestionStageSettlement> => transaction(database ?? await defaultDatabase(), async (client) => {
  const run = await client.query<{ id: string }>('SELECT id FROM question_runs WHERE token_hash=$1 AND user_id=$2 FOR UPDATE', [hashToken(requestToken), identity.accountKey]);
  if (!run.rows[0]) throw new Error('Question run not found for settlement');
  const existing = await client.query<{ input_tokens: number | null; output_tokens: number | null; points_cost: number | null; free_points_used: number | null; balance_points_used: number | null }>('SELECT input_tokens,output_tokens,points_cost,free_points_used,balance_points_used FROM question_run_stages WHERE run_id=$1 AND stage=$2 FOR UPDATE', [run.rows[0].id, stage]);
  if (!existing.rows[0]) throw new Error('Question stage was not authorized');
  if (existing.rows[0].points_cost !== null) return { inputTokens: existing.rows[0].input_tokens ?? 0, outputTokens: existing.rows[0].output_tokens ?? 0, points: existing.rows[0].points_cost, freePointsUsed: existing.rows[0].free_points_used ?? 0, balancePointsUsed: existing.rows[0].balance_points_used ?? 0, unpaidPoints: 0 };
  const status = await statusSnapshot(client, identity, utcDay(), new Date(), true);
  const charge = status.isAdmin || status.isMember ? { ...generationPointsCost(inputTokens, outputTokens), points: 0, freePointsUsed: 0, balancePointsUsed: 0, unpaidPoints: 0 } : await settleGenerationCharge(client, identity.accountKey, inputTokens, outputTokens, `Generation ${stage} usage`);
  await client.query('UPDATE question_run_stages SET input_tokens=$3,output_tokens=$4,points_cost=$5,free_points_used=$6,balance_points_used=$7,settled_at=now() WHERE run_id=$1 AND stage=$2', [run.rows[0].id, stage, charge.inputTokens, charge.outputTokens, charge.points, charge.freePointsUsed, charge.balancePointsUsed]);
  return charge;
});
