import { createHash, randomUUID } from 'node:crypto';
import { afterEach, describe, expect, it, vi } from 'vitest';
vi.mock('server-only', () => ({}));
import { createTestPostgres } from './test-postgres';
import { authorizeQuestionStage, getUsageStatus, redeemPromoCode, reserveQuestion } from './usage';

const pools: Array<{ end(): Promise<void> }> = [];
const setup = async () => { const { pool } = await createTestPostgres(); pools.push(pool); return pool; };
const user = async (pool: Awaited<ReturnType<typeof setup>>, id = randomUUID()) => { await pool.query('INSERT INTO users(id) VALUES($1)', [id]); return id; };
const hash = (code: string) => createHash('sha256').update(code.trim().toUpperCase()).digest('hex');

describe('PostgreSQL usage, question runs, and promo redemption', () => {
  afterEach(async () => { await Promise.all(pools.splice(0).map((pool) => pool.end())); });

  it('allows multiple reservations while daily points remain', async () => {
    const pool = await setup(); const accountKey = await user(pool); const identity = { accountKey, isAdmin: false };
    const results = await Promise.all(Array.from({ length: 20 }, () => reserveQuestion(identity, pool)));
    expect(results.filter((result) => result.allowed)).toHaveLength(20);
    const status = await getUsageStatus(identity, pool);
    expect(status.userUsed).toBe(20);
    expect(status.freePointsRemaining).toBe(100);
  });

  it('rejects the 501st free reservation at the global limit across users', async () => {
    const pool = await setup();
    const accountKeys = Array.from({ length: 501 }, () => randomUUID());
    const placeholders = accountKeys.map((_, index) => `($${index + 1})`).join(',');
    await pool.query(`INSERT INTO users(id) VALUES ${placeholders}`, accountKeys);
    const results = await Promise.all(accountKeys.map((accountKey) => reserveQuestion({ accountKey, isAdmin: false }, pool)));
    expect(results.slice(0, 500).every((result) => result.allowed)).toBe(true);
    expect(results[500]).toMatchObject({ allowed: false, reason: 'global-limit' });
    expect((await getUsageStatus({ accountKey: accountKeys[500], isAdmin: false }, pool)).globalUsed).toBe(500);
  }, 30_000);

  it('keeps administrators and active members unlimited without incrementing free counts', async () => {
    const pool = await setup(); const admin = await user(pool); const member = await user(pool);
    await pool.query(`INSERT INTO memberships(user_id,source,status,ends_at) VALUES($1,'manual','active',$2)`, [member, new Date(Date.now() + 15 * 86_400_000)]);
    await Promise.all([reserveQuestion({ accountKey: admin, isAdmin: true }, pool), reserveQuestion({ accountKey: member, isAdmin: false }, pool)]);
    expect((await getUsageStatus({ accountKey: admin, isAdmin: true }, pool)).userUsed).toBe(0);
    expect((await getUsageStatus({ accountKey: member, isAdmin: false }, pool)).userUsed).toBe(0);
  });

  it('enforces stage single-use, expiry, cross-user isolation, and direct/pipeline exclusivity', async () => {
    const pool = await setup(); const owner = await user(pool); const other = await user(pool);
    const pipeline = await reserveQuestion({ accountKey: owner, isAdmin: false }, pool); if (!pipeline.allowed) throw new Error('expected reservation');
    expect(await authorizeQuestionStage(other, pipeline.requestToken, 'source', pool)).toBe(false);
    expect(await authorizeQuestionStage(owner, pipeline.requestToken, 'preamble', pool)).toBe(true);
    expect(await authorizeQuestionStage(owner, pipeline.requestToken, 'source', pool)).toBe(true);
    expect(await authorizeQuestionStage(owner, pipeline.requestToken, 'source', pool)).toBe(false);
    expect(await authorizeQuestionStage(owner, pipeline.requestToken, 'html', pool)).toBe(true);
    expect(await authorizeQuestionStage(owner, pipeline.requestToken, 'direct', pool)).toBe(false);

    const directAfterPreamble = await reserveQuestion({ accountKey: owner, isAdmin: false }, pool); if (!directAfterPreamble.allowed) throw new Error('expected reservation');
    expect(await authorizeQuestionStage(owner, directAfterPreamble.requestToken, 'preamble', pool)).toBe(true);
    expect(await authorizeQuestionStage(owner, directAfterPreamble.requestToken, 'direct', pool)).toBe(true);
    expect(await authorizeQuestionStage(owner, directAfterPreamble.requestToken, 'source', pool)).toBe(false);
    expect(await authorizeQuestionStage(owner, directAfterPreamble.requestToken, 'html', pool)).toBe(false);

    const preambleAfterDirect = await reserveQuestion({ accountKey: owner, isAdmin: false }, pool); if (!preambleAfterDirect.allowed) throw new Error('expected reservation');
    expect(await authorizeQuestionStage(owner, preambleAfterDirect.requestToken, 'direct', pool)).toBe(true);
    expect(await authorizeQuestionStage(owner, preambleAfterDirect.requestToken, 'preamble', pool)).toBe(true);
    expect(await authorizeQuestionStage(owner, preambleAfterDirect.requestToken, 'direct', pool)).toBe(false);

    const expired = await reserveQuestion({ accountKey: other, isAdmin: false }, pool); if (!expired.allowed) throw new Error('expected reservation');
    await pool.query(`UPDATE question_runs SET expires_at = $1 WHERE user_id = $2`, [new Date(Date.now() - 3_600_000), other]);
    expect(await authorizeQuestionStage(other, expired.requestToken, 'direct', pool)).toBe(false);
  });

  it('redeems one-use promos once under concurrency and stacks after the latest active membership', async () => {
    const pool = await setup(); const accountKey = await user(pool); const code = 'MELODY-CONCURRENT';
    await pool.query(`INSERT INTO memberships(user_id,source,status,ends_at) VALUES($1,'manual','active',$2)`, [accountKey, new Date(Date.now() + 15 * 86_400_000)]);
    await pool.query(`INSERT INTO promo_codes(code_hash,duration_days,max_redemptions) VALUES($1,30,1)`, [hash(code)]);
    const results = await Promise.all([redeemPromoCode(accountKey, code, pool), redeemPromoCode(accountKey, code, pool)]);
    expect(results.filter((result) => result.ok)).toHaveLength(1);
    const success = results.find((result) => result.ok); if (!success?.ok) throw new Error('expected redemption');
    expect(success.membershipExpiresAt).toBeGreaterThan(Date.now() + 44 * 86_400_000);
  });
});
