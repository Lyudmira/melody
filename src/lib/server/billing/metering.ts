import { consumePointsInTransaction, getPointsBalance } from './points';
import type { UsageDatabase, UsageDatabaseClient } from '@/lib/usage';

export const DAILY_FREE_POINTS = 100;
export const INPUT_POINTS_PER_1K_TOKENS = 35;
export const OUTPUT_POINTS_PER_1K_TOKENS = 105;

export interface GenerationCharge { inputTokens: number; outputTokens: number; points: number }
export interface ChargeSettlement extends GenerationCharge { freePointsUsed: number; balancePointsUsed: number; unpaidPoints: number }

export const generationPointsCost = (inputTokens: number, outputTokens: number): GenerationCharge => {
  if (!Number.isFinite(inputTokens) || !Number.isFinite(outputTokens) || inputTokens < 0 || outputTokens < 0) throw new Error('Token counts must be nonnegative finite numbers');
  const normalizedInput = Math.floor(inputTokens);
  const normalizedOutput = Math.floor(outputTokens);
  return { inputTokens: normalizedInput, outputTokens: normalizedOutput, points: Math.ceil((normalizedInput * INPUT_POINTS_PER_1K_TOKENS + normalizedOutput * OUTPUT_POINTS_PER_1K_TOKENS) / 1000) };
};

export async function availableGenerationPoints(userId: string, database: UsageDatabase, now = new Date()) {
  const day = now.toISOString().slice(0, 10);
  const daily = await database.query<{ points_used: number }>('SELECT points_used FROM quota_daily WHERE user_id=$1 AND quota_date=$2', [userId, day]);
  const freePointsRemaining = Math.max(0, DAILY_FREE_POINTS - (daily.rows[0]?.points_used ?? 0));
  const balance = await getPointsBalance(userId, database);
  return { freePointsRemaining, balancePoints: balance.totalPoints, totalPoints: freePointsRemaining + balance.totalPoints };
}

export async function availableGenerationPointsInTransaction(client: UsageDatabaseClient, userId: string, now = new Date()) {
  const day = now.toISOString().slice(0, 10);
  await client.query(`INSERT INTO quota_daily (user_id, quota_date) VALUES ($1, $2) ON CONFLICT (user_id, quota_date) DO NOTHING`, [userId, day]);
  const daily = await client.query<{ points_used: number }>('SELECT points_used FROM quota_daily WHERE user_id=$1 AND quota_date=$2 FOR UPDATE', [userId, day]);
  const balancePoints = await getPointsBalanceFromClient(client, userId, now);
  const freePointsRemaining = Math.max(0, DAILY_FREE_POINTS - (daily.rows[0]?.points_used ?? 0));
  return { freePointsRemaining, balancePoints, totalPoints: freePointsRemaining + balancePoints };
}

export async function settleGenerationCharge(client: UsageDatabaseClient, userId: string, inputTokens: number, outputTokens: number, description: string, now = new Date()): Promise<ChargeSettlement> {
  const charge = generationPointsCost(inputTokens, outputTokens);
  if (charge.points === 0) return { ...charge, freePointsUsed: 0, balancePointsUsed: 0, unpaidPoints: 0 };
  const day = now.toISOString().slice(0, 10);
  await client.query(`INSERT INTO quota_daily (user_id, quota_date) VALUES ($1, $2) ON CONFLICT (user_id, quota_date) DO NOTHING`, [userId, day]);
  const daily = await client.query<{ points_used: number }>('SELECT points_used FROM quota_daily WHERE user_id=$1 AND quota_date=$2 FOR UPDATE', [userId, day]);
  const freePointsUsed = Math.min(charge.points, Math.max(0, DAILY_FREE_POINTS - (daily.rows[0]?.points_used ?? 0)));
  if (freePointsUsed > 0) await client.query('UPDATE quota_daily SET points_used=points_used+$3, token_count=token_count+$4, updated_at=$5 WHERE user_id=$1 AND quota_date=$2', [userId, day, freePointsUsed, charge.inputTokens + charge.outputTokens, now]);
  else await client.query('UPDATE quota_daily SET token_count=token_count+$3, updated_at=$4 WHERE user_id=$1 AND quota_date=$2', [userId, day, charge.inputTokens + charge.outputTokens, now]);
  const balanceRequired = charge.points - freePointsUsed;
  let balancePointsUsed = 0;
  if (balanceRequired > 0) {
    const balance = await getPointsBalanceFromClient(client, userId, now);
    balancePointsUsed = Math.min(balance, balanceRequired);
    if (balancePointsUsed > 0) await consumePointsInTransaction(client, userId, balancePointsUsed, description);
  }
  return { ...charge, freePointsUsed, balancePointsUsed, unpaidPoints: charge.points - freePointsUsed - balancePointsUsed };
}

async function getPointsBalanceFromClient(client: UsageDatabaseClient, userId: string, now: Date): Promise<number> {
  const existing = await client.query<{ purchased_points: number; gifted_points: number; gifted_points_expire_at: Date | string | null }>('SELECT purchased_points,gifted_points,gifted_points_expire_at FROM points_balances WHERE user_id=$1 FOR UPDATE', [userId]);
  const row = existing.rows[0];
  if (!row) return 0;
  if (row.gifted_points_expire_at && new Date(row.gifted_points_expire_at).getTime() <= now.getTime() && row.gifted_points > 0) {
    await client.query("UPDATE points_balances SET gifted_points=0,gifted_points_expire_at=NULL,updated_at=$2 WHERE user_id=$1", [userId, now]);
    await client.query("INSERT INTO points_ledger(user_id,points,points_type,action,description) VALUES($1,$2,'gifted','expire',$3)", [userId, -row.gifted_points, 'Gifted points expired with the billing period']);
    return row.purchased_points;
  }
  return row.purchased_points + row.gifted_points;
}
