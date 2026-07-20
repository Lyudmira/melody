import 'server-only';

import { randomUUID } from 'node:crypto';
import type { WorkspaceDatabase } from '@/lib/server/workspace/repository';
import { createObjectStorage, type ObjectStorage } from '@/lib/server/object-storage/client';

type Job = {
  id: string;
  attachment_id: string | null;
  storage_bucket: string | null;
  storage_key: string;
  attempt_count: number;
  lease_token: string;
  lease_version: number;
};
const defaultDatabase = async (): Promise<WorkspaceDatabase> => (await import('@/lib/server/db')).postgresPool;
const errorText = (error: unknown) => error instanceof Error ? error.message.slice(0, 2000) : String(error).slice(0, 2000);
export const isObjectNotFound = (error: unknown) => {
  const value = error as { name?: string; $metadata?: { httpStatusCode?: number } };
  return value?.name === 'NotFound' || value?.name === 'NoSuchKey' || value?.$metadata?.httpStatusCode === 404;
};

export class ObjectDeletionProcessor {
  constructor(private readonly database?: WorkspaceDatabase, private readonly storage?: ObjectStorage) {}
  private db() { return this.database ? Promise.resolve(this.database) : defaultDatabase(); }
  async process(limit = 20) {
    const db = await this.db(), client = await db.connect();
    let jobs: Job[] = [];
    try {
      await client.query('BEGIN');
      const result = await client.query<Omit<Job, 'lease_token' | 'lease_version'>>(`SELECT id,attachment_id,storage_bucket,storage_key,attempt_count FROM object_deletion_jobs WHERE storage_bucket IS NOT NULL AND ((status IN ('pending','failed') AND available_at <= now()) OR (status='leased' AND lease_expires_at <= now())) ORDER BY available_at,id LIMIT $1 FOR UPDATE SKIP LOCKED`, [limit]);
      for (const job of result.rows) {
        const leaseToken = randomUUID();
        const claimed = await client.query<{ lease_token: string; lease_version: number }>(`UPDATE object_deletion_jobs SET status='leased',lease_token=$2,lease_version=lease_version+1,lease_expires_at=now()+interval '5 minutes',updated_at=now() WHERE id=$1 RETURNING lease_token,lease_version`, [job.id, leaseToken]);
        jobs.push({ ...job, lease_token: claimed.rows[0].lease_token, lease_version: claimed.rows[0].lease_version });
      }
      await client.query('COMMIT');
    } catch (error) { await client.query('ROLLBACK'); throw error; }
    finally { client.release(); }

    let completed = 0, failed = 0, lostLease = 0;
    for (const job of jobs) {
      try {
        if (!job.storage_bucket) throw new Error('Deletion job has no storage bucket');
        try { await (this.storage ?? createObjectStorage()).delete({ bucket: job.storage_bucket, key: job.storage_key }); }
        catch (error) { if (!isObjectNotFound(error)) throw error; }
        const worker = await db.connect();
        try {
          await worker.query('BEGIN');
          const finalized = await worker.query(`UPDATE object_deletion_jobs SET status='completed',completed_at=now(),lease_token=NULL,lease_expires_at=NULL,last_error=NULL,updated_at=now() WHERE id=$1 AND status='leased' AND lease_token=$2 AND lease_version=$3`, [job.id, job.lease_token, job.lease_version]);
          if (!finalized.rowCount) {
            await worker.query('ROLLBACK');
            lostLease++;
          } else {
            if (job.attachment_id) await worker.query(`UPDATE attachments SET upload_status='deleted',deleted_at=now(),updated_at=now() WHERE id=$1 AND upload_status='deleting'`, [job.attachment_id]);
            await worker.query('COMMIT');
            completed++;
          }
        } catch (error) { await worker.query('ROLLBACK'); throw error; }
        finally { worker.release(); }
      } catch (error) {
        const attempts = job.attempt_count + 1;
        const delay = Math.min(3600, 30 * (2 ** Math.min(attempts - 1, 7)));
        const retried = await db.query(`UPDATE object_deletion_jobs SET status='failed',attempt_count=$4,available_at=now()+($5::text||' seconds')::interval,lease_token=NULL,lease_expires_at=NULL,last_error=$6,updated_at=now() WHERE id=$1 AND status='leased' AND lease_token=$2 AND lease_version=$3`, [job.id, job.lease_token, job.lease_version, attempts, delay, errorText(error)]);
        if (retried.rowCount) failed++; else lostLease++;
      }
    }
    return { claimed: jobs.length, completed, failed, lostLease };
  }
}
