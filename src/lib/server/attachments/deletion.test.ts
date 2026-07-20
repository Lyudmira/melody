/** @vitest-environment node */
import { randomUUID } from 'node:crypto';
import { afterEach, describe, expect, it, vi } from 'vitest';
vi.mock('server-only', () => ({}));
import { createTestPostgres } from '@/lib/test-postgres';
import type { ObjectStorage } from '@/lib/server/object-storage/client';
import type { WorkspaceDatabase } from '@/lib/server/workspace/repository';
import { ObjectDeletionProcessor } from './deletion';

const pools: Array<{ end(): Promise<void> }> = [];
afterEach(async () => { while (pools.length) await pools.pop()!.end(); });
async function setup(remove: ObjectStorage['delete']) {
  const test = await createTestPostgres(); pools.push(test.pool);
  const user = randomUUID(), attachment = randomUUID();
  await test.pool.query('INSERT INTO users(id) VALUES($1)', [user]);
  await test.pool.query(`INSERT INTO attachments(id,user_id,storage_bucket,storage_key,upload_status,file_name,mime_type,byte_size) VALUES($1,$2,'bucket','key','deleting','a','image/png',1)`, [attachment, user]);
  await test.pool.query(`INSERT INTO object_deletion_jobs(user_id,attachment_id,storage_provider,storage_bucket,storage_key) VALUES($1,$2,'s3','bucket','key')`, [user, attachment]);
  const storage: ObjectStorage = { presignPut: async () => '', presignGet: async () => '', head: async () => ({}), delete: remove };
  return { attachment, pool: test.pool, processor: new ObjectDeletionProcessor(test.pool as WorkspaceDatabase, storage) };
}
const deferred = () => { let resolve!: () => void; const promise = new Promise<void>((done) => { resolve = done; }); return { promise, resolve }; };

describe('ObjectDeletionProcessor', () => {
  it('marks successful and NotFound deletes complete', async () => {
    for (const remove of [async () => {}, async () => { throw Object.assign(new Error('gone'), { name: 'NotFound' }); }]) {
      const { attachment, pool, processor } = await setup(remove);
      expect(await processor.process(1)).toMatchObject({ completed: 1, lostLease: 0 });
      expect((await pool.query('SELECT upload_status FROM attachments WHERE id=$1', [attachment])).rows[0].upload_status).toBe('deleted');
    }
  });
  it('records retry state and clears lease fields', async () => {
    const { pool, processor } = await setup(async () => { throw new Error('temporary'); });
    expect(await processor.process(1)).toMatchObject({ failed: 1, lostLease: 0 });
    expect((await pool.query('SELECT status,attempt_count,last_error,lease_token,lease_expires_at FROM object_deletion_jobs')).rows[0]).toMatchObject({ status: 'failed', attempt_count: 1, last_error: 'temporary', lease_token: null, lease_expires_at: null });
  });
  it('does not finalize success after losing its lease', async () => {
    const gate = deferred(); let started!: () => void; const begun = new Promise<void>((resolve) => { started = resolve; });
    const { attachment, pool, processor } = await setup(async () => { started(); await gate.promise; });
    const processing = processor.process(1); await begun;
    const replacement = randomUUID();
    await pool.query(`UPDATE object_deletion_jobs SET lease_token=$1,lease_version=lease_version+1,lease_expires_at=now()+interval '5 minutes'`, [replacement]);
    gate.resolve();
    expect(await processing).toMatchObject({ completed: 0, failed: 0, lostLease: 1 });
    expect((await pool.query('SELECT status,lease_token FROM object_deletion_jobs')).rows[0]).toMatchObject({ status: 'leased', lease_token: replacement });
    expect((await pool.query('SELECT upload_status FROM attachments WHERE id=$1', [attachment])).rows[0].upload_status).toBe('deleting');
  });
  it('does not record failure after losing its lease', async () => {
    const gate = deferred(); let started!: () => void; const begun = new Promise<void>((resolve) => { started = resolve; });
    const { pool, processor } = await setup(async () => { started(); await gate.promise; throw new Error('stale failure'); });
    const processing = processor.process(1); await begun;
    const replacement = randomUUID();
    await pool.query(`UPDATE object_deletion_jobs SET lease_token=$1,lease_version=lease_version+1,lease_expires_at=now()+interval '5 minutes'`, [replacement]);
    gate.resolve();
    expect(await processing).toMatchObject({ completed: 0, failed: 0, lostLease: 1 });
    expect((await pool.query('SELECT status,attempt_count,last_error,lease_token FROM object_deletion_jobs')).rows[0]).toMatchObject({ status: 'leased', attempt_count: 0, last_error: null, lease_token: replacement });
  });
});
