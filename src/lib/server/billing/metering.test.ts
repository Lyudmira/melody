/** @vitest-environment node */
import { randomUUID } from 'node:crypto';
import { afterEach, describe, expect, it, vi } from 'vitest';
vi.mock('server-only', () => ({}));
import { createTestPostgres } from '@/lib/test-postgres';
import { generationPointsCost, settleGenerationCharge } from './metering';
import { grantPoints } from './points';

const pools: Array<{ end(): Promise<void> }> = [];
afterEach(async () => { while (pools.length) await pools.pop()!.end(); });

const setup = async () => { const { pool } = await createTestPostgres(); pools.push(pool); const userId=randomUUID(); await pool.query('INSERT INTO users(id) VALUES($1)',[userId]); return {pool,userId}; };

describe('generation point metering', () => {
  it('prices aggregate input and output usage then rounds the final charge up', () => {
    expect(generationPointsCost(1000,1000)).toEqual({inputTokens:1000,outputTokens:1000,points:140});
    expect(generationPointsCost(1,1).points).toBe(1);
    expect(generationPointsCost(999,0).points).toBe(35);
  });

  it('uses the daily 100 free points before account balance', async () => {
    const {pool,userId}=await setup();
    await grantPoints({userId,points:100,pointsType:'purchased'},pool);
    const settled=await pool.connect();
    await settled.query('BEGIN');
    const result=await settleGenerationCharge(settled,userId,1000,1000,'Generation usage',new Date('2026-07-28T12:00:00Z'));
    await settled.query('COMMIT'); settled.release();
    expect(result).toMatchObject({points:140,freePointsUsed:100,balancePointsUsed:40,unpaidPoints:0});
    expect((await pool.query('SELECT purchased_points FROM points_balances WHERE user_id=$1',[userId])).rows[0].purchased_points).toBe(60);
  });

  it('allows the current generation to finish and reports unpaid points', async () => {
    const {pool,userId}=await setup();
    const client=await pool.connect(); await client.query('BEGIN');
    const result=await settleGenerationCharge(client,userId,1000,1000,'Generation usage',new Date('2026-07-28T12:00:00Z'));
    await client.query('COMMIT'); client.release();
    expect(result).toMatchObject({points:140,freePointsUsed:100,balancePointsUsed:0,unpaidPoints:40});
  });
});
