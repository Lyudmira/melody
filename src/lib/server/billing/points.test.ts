/** @vitest-environment node */
import { randomUUID } from 'node:crypto';
import { afterEach, describe, expect, it, vi } from 'vitest';
vi.mock('server-only', () => ({}));
import { createTestPostgres } from '@/lib/test-postgres';
import { consumePoints, getPointsBalance, grantPoints, InsufficientPointsError } from './points';

const pools: Array<{ end(): Promise<void> }> = [];
afterEach(async () => { while (pools.length) await pools.pop()!.end(); });

async function setup() {
  const { pool } = await createTestPostgres();
  pools.push(pool);
  const userId = randomUUID();
  await pool.query('INSERT INTO users(id) VALUES($1)', [userId]);
  return { pool, userId };
}

describe('billing points', () => {
  it('grants purchased points idempotently by Stripe event', async () => {
    const { pool, userId } = await setup();
    await grantPoints({ userId, points: 5000, pointsType: 'purchased', stripeEventId: 'evt_purchase' }, pool);
    await grantPoints({ userId, points: 5000, pointsType: 'purchased', stripeEventId: 'evt_purchase' }, pool);
    expect(await getPointsBalance(userId, pool)).toMatchObject({ purchasedPoints: 5000, giftedPoints: 0, totalPoints: 5000 });
    expect((await pool.query('SELECT count(*)::int AS count FROM points_ledger WHERE stripe_event_id=$1', ['evt_purchase'])).rows[0].count).toBe(1);
  });

  it('replaces recurring gifted points and spends expiring points first', async () => {
    const { pool, userId } = await setup();
    const expires = new Date(Date.now() + 86_400_000);
    await grantPoints({ userId, points: 5000, pointsType: 'purchased' }, pool);
    await grantPoints({ userId, points: 10000, pointsType: 'gifted', giftedExpiresAt: expires, stripeEventId: 'evt_period_1' }, pool);
    await grantPoints({ userId, points: 10000, pointsType: 'gifted', giftedExpiresAt: expires, stripeEventId: 'evt_period_2' }, pool);
    expect(await consumePoints(userId, 12000, 'Generate lesson', pool)).toMatchObject({ purchasedPoints: 3000, giftedPoints: 0, totalPoints: 3000 });
  });

  it('expires lapsed gifted points lazily and rejects overspending', async () => {
    const { pool, userId } = await setup();
    await grantPoints({ userId, points: 1000, pointsType: 'gifted', giftedExpiresAt: new Date(Date.now() - 1000) }, pool);
    expect(await getPointsBalance(userId, pool)).toMatchObject({ giftedPoints: 0, totalPoints: 0 });
    await expect(consumePoints(userId, 1, 'Generate lesson', pool)).rejects.toBeInstanceOf(InsufficientPointsError);
    expect((await pool.query("SELECT points FROM points_ledger WHERE action='expire'")).rows[0].points).toBe(-1000);
  });
});
