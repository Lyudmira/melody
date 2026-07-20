import 'server-only';

import { randomUUID } from 'node:crypto';
import type { WorkspaceClient, WorkspaceDatabase } from '@/lib/server/workspace/repository';
import { WorkspaceNotFoundError } from '@/lib/server/workspace/repository';

import { objectStorageConfig } from '@/lib/server/object-storage/config';
import { createObjectStorage, type ObjectStorage } from '@/lib/server/object-storage/client';
import type { UploadFileInput } from './contract';

const PRESIGN_SECONDS = 10 * 60;
export class AttachmentError extends Error { constructor(public status: number, public code: string, message: string) { super(message); } }

export const attachmentObjectKey = (userId: string, attachmentId: string) => `users/${userId}/attachments/${attachmentId}`;
export const safeDownloadName = (name: string) => name.replace(/[\u0000-\u001f\u007f"\\/]/g, '_').trim().slice(0, 200) || 'attachment';
export const contentDisposition = (name: string) => {
  const safe = safeDownloadName(name);
  return `attachment; filename="${safe.replace(/[^\x20-\x7e]/g, '_')}"; filename*=UTF-8''${encodeURIComponent(safe)}`;
};

type AttachmentRow = { id: string; storage_bucket: string | null; storage_key: string; file_name: string; mime_type: string; byte_size: number; sha256: string | null; upload_status: string };
const defaultDatabase = async (): Promise<WorkspaceDatabase> => (await import('@/lib/server/db')).postgresPool;
async function transaction<T>(database: WorkspaceDatabase, operation: (client: WorkspaceClient) => Promise<T>) {
  const client = await database.connect();
  try { await client.query('BEGIN'); const result = await operation(client); await client.query('COMMIT'); return result; }
  catch (error) { await client.query('ROLLBACK'); throw error; }
  finally { client.release(); }
}

export class AttachmentService {
  constructor(private readonly database?: WorkspaceDatabase, private readonly storage?: ObjectStorage, private readonly bucket?: string) {}
  private db() { return this.database ? Promise.resolve(this.database) : defaultDatabase(); }
  private objects() { return this.storage ?? createObjectStorage(); }
  private bucketName() { return this.bucket ?? objectStorageConfig().bucket; }

  async createUploads(userId: string, files: UploadFileInput[]) {
    const db = await this.db(), storage = this.objects(), bucket = this.bucketName();
    const created = await transaction(db, async (client) => {
      const rows = [];
      for (const file of files) {
        const id = randomUUID(), key = attachmentObjectKey(userId, id);
        await client.query(`INSERT INTO attachments (id,user_id,storage_provider,storage_bucket,storage_key,upload_status,file_name,mime_type,byte_size,sha256) VALUES ($1,$2,'s3',$3,$4,'pending',$5,$6,$7,$8)`, [id, userId, bucket, key, file.name, file.mimeType, file.sizeBytes, file.sha256 ?? null]);
        rows.push({ id, key, file });
      }
      return rows;
    });
    const expiresAt = new Date(Date.now() + PRESIGN_SECONDS * 1000).toISOString();
    return { uploads: await Promise.all(created.map(async ({ id, key, file }) => ({
      attachmentId: id,
      uploadUrl: await storage.presignPut({ bucket, key, contentType: file.mimeType, sha256: file.sha256 }, PRESIGN_SECONDS),
      requiredHeaders: { 'content-type': file.mimeType, ...(file.sha256 ? { 'x-amz-meta-sha256': file.sha256 } : {}) },
      expiresAt,
    }))) };
  }

  private async owned(userId: string, attachmentId: string, lock = false) {
    const result = await (await this.db()).query<AttachmentRow>(`SELECT id,storage_bucket,storage_key,file_name,mime_type,byte_size,sha256,upload_status FROM attachments WHERE user_id=$1 AND id=$2${lock ? ' FOR UPDATE' : ''}`, [userId, attachmentId]);
    if (!result.rows[0] || !result.rows[0].storage_bucket) throw new WorkspaceNotFoundError();
    return { ...result.rows[0], storage_bucket: result.rows[0].storage_bucket } as AttachmentRow & { storage_bucket: string };
  }

  async complete(userId: string, attachmentId: string) {
    const row = await this.owned(userId, attachmentId);
    if (row.upload_status === 'verified') return { attachmentId, status: 'verified' as const };
    if (!['pending', 'uploaded', 'failed'].includes(row.upload_status)) throw new AttachmentError(409, 'invalid_attachment_status', 'Attachment cannot be completed in its current state');
    let head;
    try { head = await this.objects().head({ bucket: row.storage_bucket, key: row.storage_key }); }
    catch { throw new AttachmentError(409, 'object_not_available', 'Uploaded object is not available'); }
    const metadataSha = head.metadata?.sha256?.toLowerCase();
    const checksumSha = head.checksumSHA256 ? Buffer.from(head.checksumSHA256, 'base64').toString('hex') : undefined;
    const observedSha = metadataSha ?? checksumSha;
    const mismatch = head.contentLength !== row.byte_size || head.contentType !== row.mime_type || (row.sha256 !== null && observedSha !== row.sha256);
    if (mismatch) {
      await (await this.db()).query(`UPDATE attachments SET upload_status='failed',updated_at=now() WHERE user_id=$1 AND id=$2`, [userId, attachmentId]);
      throw new AttachmentError(409, 'object_metadata_mismatch', 'Uploaded object metadata does not match the upload intent');
    }
    await (await this.db()).query(`UPDATE attachments SET upload_status='verified',verified_at=now(),updated_at=now() WHERE user_id=$1 AND id=$2`, [userId, attachmentId]);
    return { attachmentId, status: 'verified' as const };
  }

  async download(userId: string, attachmentId: string) {
    const row = await this.owned(userId, attachmentId);
    if (row.upload_status !== 'verified') throw new WorkspaceNotFoundError();
    return { url: await this.objects().presignGet({ bucket: row.storage_bucket, key: row.storage_key, contentDisposition: contentDisposition(row.file_name) }, PRESIGN_SECONDS), expiresAt: new Date(Date.now() + PRESIGN_SECONDS * 1000).toISOString() };
  }

  async requestDeletion(userId: string, attachmentId: string) {
    await transaction(await this.db(), async (client) => {
      const result = await client.query<AttachmentRow>(`SELECT id,storage_bucket,storage_key,file_name,mime_type,byte_size,sha256,upload_status FROM attachments WHERE user_id=$1 AND id=$2 FOR UPDATE`, [userId, attachmentId]);
      const row = result.rows[0]; if (!row || !row.storage_bucket) throw new WorkspaceNotFoundError();
      const bound = await client.query('SELECT 1 FROM message_attachments WHERE user_id=$1 AND attachment_id=$2 LIMIT 1', [userId, attachmentId]);
      if (bound.rows[0]) throw new AttachmentError(409, 'attachment_in_use', 'Attachment is bound to a message');
      if (row.upload_status === 'deleted' || row.upload_status === 'deleting') return;
      await client.query(`UPDATE attachments SET upload_status='deleting',updated_at=now() WHERE user_id=$1 AND id=$2`, [userId, attachmentId]);
      await client.query(`INSERT INTO object_deletion_jobs (user_id,attachment_id,storage_provider,storage_bucket,storage_key) VALUES ($1,$2,'s3',$3,$4) ON CONFLICT (storage_provider,storage_key) DO NOTHING`, [userId, attachmentId, row.storage_bucket, row.storage_key]);
    });
  }
}
