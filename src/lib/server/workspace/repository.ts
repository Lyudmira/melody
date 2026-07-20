import 'server-only';

import { randomUUID } from 'node:crypto';

import {
  DEFAULT_SESSION_AVATAR, defaultSettingsValue, type AttachmentMetadataDto, type FolderDto, type MessageDto, settingsValueSchema,
  type SessionDto, type SettingsDto, type SettingsValue,
} from '@/lib/workspace-contract';

export type QueryResult<Row> = { rowCount: number | null; rows: Row[] };
export interface WorkspaceQueryable { query<Row extends Record<string, unknown> = Record<string, unknown>>(text: string, values?: unknown[]): Promise<QueryResult<Row>> }
export interface WorkspaceDatabase extends WorkspaceQueryable { connect(): Promise<WorkspaceClient> }
export interface WorkspaceClient extends WorkspaceQueryable { release(): void }

export class WorkspaceNotFoundError extends Error {}
export class WorkspaceConflictError extends Error { constructor(public readonly current: unknown) { super('The resource changed since it was read'); } }

const defaultDatabase = async (): Promise<WorkspaceDatabase> => (await import('@/lib/server/db')).postgresPool;
const iso = (value: Date | string | null): string | null => value === null ? null : new Date(value).toISOString();
const encodeCursor = (value: unknown) => Buffer.from(JSON.stringify(value)).toString('base64url');
const decodeCursor = <T>(value?: string): T | undefined => {
  if (!value) return undefined;
  try { return JSON.parse(Buffer.from(value, 'base64url').toString('utf8')) as T; } catch { throw new Error('Invalid cursor'); }
};
const dateTitle = (now = new Date()) => {
  const pad = (value: number) => String(value).padStart(2, '0');
  return `${now.getFullYear()}/${pad(now.getMonth() + 1)}/${pad(now.getDate())} ${pad(now.getHours())}:${pad(now.getMinutes())}:${pad(now.getSeconds())}`;
};
async function transaction<T>(database: WorkspaceDatabase, operation: (client: WorkspaceClient) => Promise<T>): Promise<T> {
  const client = await database.connect();
  try { await client.query('BEGIN'); const result = await operation(client); await client.query('COMMIT'); return result; }
  catch (error) { await client.query('ROLLBACK'); throw error; }
  finally { client.release(); }
}

type SettingsRow = { settings: Record<string, unknown>; updated_at: Date | string; version: number };
type FolderRow = { created_at: Date | string; id: string; name: string; sort_order: number; updated_at: Date | string };
type SessionRow = {
  archived_at: Date | string | null; avatar: string | null; created_at: Date | string; favorite: boolean; folder_id: string | null;
  forked_from_message_id: string | null; id: string; last_message_at: Date | string | null; message_count: number;
  parent_session_id: string | null; pinned: boolean; revision: number; title: string; updated_at: Date | string;
};
type MessageRow = {
  completed_at: Date | string | null; content: string; created_at: Date | string; from_model: string | null; id: string;
  import_source: string | null; metadata: Record<string, unknown>; ordinal: number; parent_id: string | null; preamble: string | null;
  revision: number; role: MessageDto['role']; session_id: string; source_content: string | null; status: MessageDto['status']; updated_at: Date | string;
};
const settingsDto = (row: SettingsRow): SettingsDto => ({ settings: settingsValueSchema.parse({ ...defaultSettingsValue(), ...row.settings }), updatedAt: iso(row.updated_at)!, version: row.version });
const folderDto = (row: FolderRow): FolderDto => ({ createdAt: iso(row.created_at)!, id: row.id, name: row.name, sort: row.sort_order, updatedAt: iso(row.updated_at)! });
const sessionDto = (row: SessionRow): SessionDto => ({ archivedAt: iso(row.archived_at), avatar: row.avatar, createdAt: iso(row.created_at)!, favorite: row.favorite, folderId: row.folder_id, forkedFromMessageId: row.forked_from_message_id, id: row.id, lastMessageAt: iso(row.last_message_at), messageCount: row.message_count, parentSessionId: row.parent_session_id, pinned: row.pinned, revision: row.revision, title: row.title, updatedAt: iso(row.updated_at)! });
const messageDto = (row: MessageRow, attachments: AttachmentMetadataDto[] = []): MessageDto => ({ attachments, completedAt: iso(row.completed_at), content: row.content, createdAt: iso(row.created_at)!, fromModel: row.from_model, id: row.id, importSource: row.import_source, metadata: row.metadata, ordinal: row.ordinal, parentId: row.parent_id, preamble: row.preamble, revision: row.revision, role: row.role, sessionId: row.session_id, sourceContent: row.source_content, status: row.status, updatedAt: iso(row.updated_at)! });
const SESSION_COLUMNS = 'id, folder_id, parent_session_id, forked_from_message_id, title, avatar, pinned, favorite, message_count, last_message_at, revision, archived_at, created_at, updated_at';
const MESSAGE_COLUMNS = 'id, session_id, parent_id, ordinal, role, status, content, source_content, preamble, from_model, metadata, completed_at, revision, import_source, created_at, updated_at';


export async function bindMessageAttachments(client: WorkspaceQueryable, userId: string, messageId: string, attachmentIds: string[]): Promise<AttachmentMetadataDto[]> {
  if (attachmentIds.length > 20) throw new Error('A message may have at most 20 attachments');
  if (new Set(attachmentIds).size !== attachmentIds.length) throw new Error('Attachment IDs must be unique');
  if (!attachmentIds.length) return [];
  const rows = new Map<string, { byte_size: number; file_name: string; id: string; mime_type: string; sha256: string | null }>();
  for (const id of attachmentIds) {
    const result = await client.query<{ byte_size: number; file_name: string; id: string; mime_type: string; sha256: string | null }>(`SELECT id,file_name,mime_type,byte_size,sha256 FROM attachments WHERE user_id=$1 AND id=$2 AND upload_status='verified' AND deleted_at IS NULL FOR UPDATE`, [userId, id]);
    if (!result.rows[0]) throw new WorkspaceNotFoundError();
    rows.set(id, result.rows[0]);
  }
  const metadata: AttachmentMetadataDto[] = [];
  for (const [ordinal, id] of attachmentIds.entries()) { const row = rows.get(id)!; await client.query(`INSERT INTO message_attachments (user_id,message_id,attachment_id,ordinal) VALUES ($1,$2,$3,$4)`, [userId, messageId, id, ordinal]); metadata.push({ id, name: row.file_name, mimeType: row.mime_type, sizeBytes: row.byte_size, sha256: row.sha256 }); }
  return metadata;
}

export class WorkspaceRepository {
  constructor(private readonly database?: WorkspaceDatabase) {}
  private async db() { return this.database ?? defaultDatabase(); }

  async getOrCreateSettings(userId: string): Promise<SettingsDto> {
    const db = await this.db();
    const defaults = defaultSettingsValue();
    await db.query('INSERT INTO user_settings (user_id, settings) VALUES ($1, $2::jsonb) ON CONFLICT (user_id) DO NOTHING', [userId, JSON.stringify(defaults)]);
    const result = await db.query<SettingsRow>('SELECT settings, version, updated_at FROM user_settings WHERE user_id = $1', [userId]);
    return settingsDto(result.rows[0]);
  }

  async patchSettings(userId: string, expectedVersion: number, patch: Partial<SettingsValue>): Promise<SettingsDto> {
    await this.getOrCreateSettings(userId);
    const db = await this.db();
    const current = await this.getOrCreateSettings(userId);
    const merged = settingsValueSchema.parse({ ...current.settings, ...patch });
    const result = await db.query<SettingsRow>(`UPDATE user_settings SET settings = $3::jsonb, version = version + 1, updated_at = now() WHERE user_id = $1 AND version = $2 RETURNING settings, version, updated_at`, [userId, expectedVersion, JSON.stringify(merged)]);
    if (result.rows[0]) return settingsDto(result.rows[0]);
    throw new WorkspaceConflictError(await this.getOrCreateSettings(userId));
  }

  async listFolders(userId: string): Promise<FolderDto[]> {
    const result = await (await this.db()).query<FolderRow>('SELECT id, name, sort_order, created_at, updated_at FROM folders WHERE user_id = $1 ORDER BY sort_order, created_at, id', [userId]);
    return result.rows.map(folderDto);
  }
  async createFolder(userId: string, input: { name: string; sort?: number }): Promise<FolderDto> {
    const result = await (await this.db()).query<FolderRow>(`INSERT INTO folders (user_id, name, sort_order) VALUES ($1, $2, COALESCE($3, (SELECT COALESCE(max(sort_order), -1) + 1 FROM folders WHERE user_id = $1))) RETURNING id, name, sort_order, created_at, updated_at`, [userId, input.name, input.sort ?? null]);
    return folderDto(result.rows[0]);
  }
  async patchFolder(userId: string, folderId: string, input: { name?: string; sort?: number }): Promise<FolderDto> {
    const result = await (await this.db()).query<FolderRow>(`UPDATE folders SET name = COALESCE($3, name), sort_order = COALESCE($4, sort_order), updated_at = now() WHERE user_id = $1 AND id = $2 RETURNING id, name, sort_order, created_at, updated_at`, [userId, folderId, input.name ?? null, input.sort ?? null]);
    if (!result.rows[0]) throw new WorkspaceNotFoundError();
    return folderDto(result.rows[0]);
  }
  async deleteFolder(userId: string, folderId: string, mode: 'detach' | 'cascade'): Promise<void> {
    const db = await this.db();
    await transaction(db, async (client) => {
      const folder = await client.query('SELECT id FROM folders WHERE user_id = $1 AND id = $2 FOR UPDATE', [userId, folderId]);
      if (!folder.rows[0]) throw new WorkspaceNotFoundError();
      if (mode === 'cascade') {
        await client.query('SELECT id FROM chat_sessions WHERE user_id = $1 AND folder_id = $2 FOR UPDATE', [userId, folderId]);
        await client.query(`UPDATE chat_sessions SET parent_session_id = NULL, revision = revision + 1, updated_at = now() WHERE user_id = $1 AND parent_session_id IN (SELECT id FROM chat_sessions WHERE user_id = $1 AND folder_id = $2)`, [userId, folderId]);
        await client.query(`UPDATE chat_sessions SET forked_from_message_id = NULL, revision = revision + 1, updated_at = now() WHERE user_id = $1 AND forked_from_message_id IN (SELECT messages.id FROM messages JOIN chat_sessions ON chat_sessions.user_id = messages.user_id AND chat_sessions.id = messages.session_id WHERE messages.user_id = $1 AND chat_sessions.folder_id = $2)`, [userId, folderId]);
        await client.query(`UPDATE messages SET parent_id = NULL, revision = revision + 1, updated_at = now() WHERE user_id = $1 AND parent_id IN (SELECT messages.id FROM messages JOIN chat_sessions ON chat_sessions.user_id = messages.user_id AND chat_sessions.id = messages.session_id WHERE messages.user_id = $1 AND chat_sessions.folder_id = $2)`, [userId, folderId]);
        await client.query('DELETE FROM chat_sessions WHERE user_id = $1 AND folder_id = $2', [userId, folderId]);
      } else {
        await client.query('UPDATE chat_sessions SET folder_id = NULL, revision = revision + 1, updated_at = now() WHERE user_id = $1 AND folder_id = $2', [userId, folderId]);
      }
      await client.query('DELETE FROM folders WHERE user_id = $1 AND id = $2', [userId, folderId]);
    });
  }

  async listSessions(userId: string, input: { cursor?: string; folderId?: string; limit: number; search?: string }): Promise<{ items: SessionDto[]; nextCursor: string | null }> {
    const cursor = decodeCursor<{ updatedAt: string; id: string }>(input.cursor);
    const values: unknown[] = [userId]; const conditions = ['user_id = $1'];
    if (input.folderId === 'unfiled') conditions.push('folder_id IS NULL');
    else if (input.folderId) { values.push(input.folderId); conditions.push(`folder_id = $${values.length}`); }
    if (input.search) { values.push(`%${input.search}%`); conditions.push(`title ILIKE $${values.length}`); }
    if (cursor) { values.push(cursor.updatedAt, cursor.id); conditions.push(`(updated_at < $${values.length - 1}::timestamptz OR (updated_at = $${values.length - 1}::timestamptz AND id < $${values.length}::uuid))`); }
    values.push(input.limit + 1);
    const result = await (await this.db()).query<SessionRow>(`SELECT ${SESSION_COLUMNS} FROM chat_sessions WHERE ${conditions.join(' AND ')} ORDER BY updated_at DESC, id DESC LIMIT $${values.length}`, values);
    const hasMore = result.rows.length > input.limit; const rows = result.rows.slice(0, input.limit);
    const last = rows.at(-1);
    return { items: rows.map(sessionDto), nextCursor: hasMore && last ? encodeCursor({ updatedAt: iso(last.updated_at), id: last.id }) : null };
  }
  async createSession(userId: string, input: { avatar?: string; favorite?: boolean; folderId?: string | null; pinned?: boolean; title?: string }): Promise<SessionDto> {
    const result = await (await this.db()).query<SessionRow>(`INSERT INTO chat_sessions (user_id, folder_id, title, avatar, pinned, favorite) SELECT $1, $2, $3, $4, $5, $6 WHERE $2::uuid IS NULL OR EXISTS (SELECT 1 FROM folders WHERE user_id = $1 AND id = $2) RETURNING ${SESSION_COLUMNS}`, [userId, input.folderId ?? null, input.title ?? dateTitle(), input.avatar ?? DEFAULT_SESSION_AVATAR, input.pinned ?? false, input.favorite ?? false]);
    if (!result.rows[0]) throw new WorkspaceNotFoundError();
    return sessionDto(result.rows[0]);
  }
  async getSession(userId: string, sessionId: string): Promise<SessionDto> {
    const result = await (await this.db()).query<SessionRow>(`SELECT ${SESSION_COLUMNS} FROM chat_sessions WHERE user_id = $1 AND id = $2`, [userId, sessionId]);
    if (!result.rows[0]) throw new WorkspaceNotFoundError();
    return sessionDto(result.rows[0]);
  }
  async patchSession(userId: string, sessionId: string, input: { archived?: boolean; avatar?: string | null; favorite?: boolean; folderId?: string | null; pinned?: boolean; revision?: number; title?: string }): Promise<SessionDto> {
    const current = await this.getSession(userId, sessionId);
    if (input.revision !== undefined && current.revision !== input.revision) throw new WorkspaceConflictError(current);
    if (input.folderId && !(await (await this.db()).query('SELECT id FROM folders WHERE user_id = $1 AND id = $2', [userId, input.folderId])).rows[0]) throw new WorkspaceNotFoundError();
    const result = await (await this.db()).query<SessionRow>(`UPDATE chat_sessions SET title = $3, avatar = $4, folder_id = $5, pinned = $6, favorite = $7, archived_at = $8, revision = revision + 1, updated_at = now() WHERE user_id = $1 AND id = $2${input.revision === undefined ? '' : ' AND revision = $9'} RETURNING ${SESSION_COLUMNS}`, [userId, sessionId, input.title ?? current.title, input.avatar === undefined ? current.avatar : input.avatar, input.folderId === undefined ? current.folderId : input.folderId, input.pinned ?? current.pinned, input.favorite ?? current.favorite, input.archived === undefined ? current.archivedAt : input.archived ? new Date() : null, ...(input.revision === undefined ? [] : [input.revision])]);
    if (!result.rows[0]) throw new WorkspaceConflictError(await this.getSession(userId, sessionId));
    return sessionDto(result.rows[0]);
  }
  async deleteSession(userId: string, sessionId: string): Promise<void> {
    await transaction(await this.db(), async (client) => {
      const target = await client.query('SELECT id FROM chat_sessions WHERE user_id = $1 AND id = $2 FOR UPDATE', [userId, sessionId]);
      if (!target.rows[0]) throw new WorkspaceNotFoundError();
      await client.query('UPDATE chat_sessions SET parent_session_id = NULL, revision = revision + 1, updated_at = now() WHERE user_id = $1 AND parent_session_id = $2', [userId, sessionId]);
      await client.query(`UPDATE chat_sessions SET forked_from_message_id = NULL, revision = revision + 1, updated_at = now() WHERE user_id = $1 AND forked_from_message_id IN (SELECT id FROM messages WHERE user_id = $1 AND session_id = $2)`, [userId, sessionId]);
      await client.query(`UPDATE messages SET parent_id = NULL, revision = revision + 1, updated_at = now() WHERE user_id = $1 AND parent_id IN (SELECT id FROM messages WHERE user_id = $1 AND session_id = $2)`, [userId, sessionId]);
      await client.query('DELETE FROM chat_sessions WHERE user_id = $1 AND id = $2', [userId, sessionId]);
    });
  }

  async listMessages(userId: string, sessionId: string, input: { cursor?: string; limit: number }): Promise<{ items: MessageDto[]; nextCursor: string | null }> {
    await this.getSession(userId, sessionId);
    const cursor = decodeCursor<{ ordinal: number }>(input.cursor);
    const db = await this.db();
    const result = await db.query<MessageRow>(`SELECT ${MESSAGE_COLUMNS} FROM messages WHERE user_id = $1 AND session_id = $2 AND ($3::integer IS NULL OR ordinal > $3) ORDER BY ordinal LIMIT $4`, [userId, sessionId, cursor?.ordinal ?? null, input.limit + 1]);
    const hasMore = result.rows.length > input.limit; const rows = result.rows.slice(0, input.limit); const last = rows.at(-1);
    const byMessage = new Map<string, AttachmentMetadataDto[]>();
    if (rows.length) {
      const linked = await db.query<{ attachment_id: string; byte_size: number; file_name: string; message_id: string; mime_type: string; ordinal: number; sha256: string | null }>(`SELECT ma.message_id,ma.attachment_id,ma.ordinal,a.file_name,a.mime_type,a.byte_size,a.sha256 FROM message_attachments ma JOIN attachments a ON a.user_id=ma.user_id AND a.id=ma.attachment_id WHERE ma.user_id=$1 AND ma.message_id=ANY($2::uuid[]) ORDER BY ma.message_id,ma.ordinal`, [userId, rows.map((row) => row.id)]);
      for (const item of linked.rows) { const values = byMessage.get(item.message_id) ?? []; values.push({ id: item.attachment_id, name: item.file_name, mimeType: item.mime_type, sizeBytes: item.byte_size, sha256: item.sha256 }); byMessage.set(item.message_id, values); }
    }
    return { items: rows.map((row) => messageDto(row, byMessage.get(row.id) ?? [])), nextCursor: hasMore && last ? encodeCursor({ ordinal: last.ordinal }) : null };
  }
  async appendMessage(userId: string, sessionId: string, input: { attachmentIds?: string[]; clientRequestId?: string; content: string; fromModel?: string; metadata?: Record<string, unknown>; parentId?: string; preamble?: string; role: MessageDto['role']; sourceContent?: string; status?: MessageDto['status'] }): Promise<MessageDto> {
    return transaction(await this.db(), async (client) => {
      const locked = await client.query<{ message_count: number }>('SELECT message_count FROM chat_sessions WHERE user_id = $1 AND id = $2 FOR UPDATE', [userId, sessionId]);
      if (!locked.rows[0]) throw new WorkspaceNotFoundError();
      if (input.parentId && !(await client.query('SELECT id FROM messages WHERE user_id = $1 AND session_id = $2 AND id = $3', [userId, sessionId, input.parentId])).rows[0]) throw new WorkspaceNotFoundError();
      const ordinal = locked.rows[0].message_count;
      const result = await client.query<MessageRow>(`INSERT INTO messages (user_id, session_id, parent_id, ordinal, role, status, content, source_content, preamble, from_model, client_request_id, metadata, completed_at) VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12::jsonb,CASE WHEN $6 = 'completed' THEN now() ELSE NULL END) RETURNING ${MESSAGE_COLUMNS}`, [userId, sessionId, input.parentId ?? null, ordinal, input.role, input.status ?? 'completed', input.content, input.sourceContent ?? null, input.preamble ?? null, input.fromModel ?? null, input.clientRequestId ?? null, JSON.stringify(input.metadata ?? {})]);
      const linked = await bindMessageAttachments(client, userId, result.rows[0].id, input.attachmentIds ?? []);
      await client.query('UPDATE chat_sessions SET message_count = message_count + 1, last_message_at = $3, revision = revision + 1, updated_at = $3 WHERE user_id = $1 AND id = $2', [userId, sessionId, result.rows[0].created_at]);
      return messageDto(result.rows[0], linked);
    });
  }
  async forkSession(userId: string, sessionId: string, throughMessageId: string, title?: string): Promise<SessionDto> {
    return transaction(await this.db(), async (client) => {
      const source = await client.query<SessionRow>(`SELECT ${SESSION_COLUMNS} FROM chat_sessions WHERE user_id = $1 AND id = $2 FOR UPDATE`, [userId, sessionId]);
      if (!source.rows[0]) throw new WorkspaceNotFoundError();
      const point = await client.query<{ ordinal: number }>('SELECT ordinal FROM messages WHERE user_id = $1 AND session_id = $2 AND id = $3', [userId, sessionId, throughMessageId]);
      if (!point.rows[0]) throw new WorkspaceNotFoundError();
      const newSessionId = randomUUID();
      await client.query(`INSERT INTO chat_sessions (id, user_id, folder_id, parent_session_id, forked_from_message_id, title, avatar, pinned, favorite) VALUES ($1,$2,$3,$4,$5,$6,$7,false,false)`, [newSessionId, userId, source.rows[0].folder_id, sessionId, throughMessageId, title ?? dateTitle(), source.rows[0].avatar ?? DEFAULT_SESSION_AVATAR]);
      const sourceMessages = await client.query<MessageRow>(`SELECT ${MESSAGE_COLUMNS} FROM messages WHERE user_id = $1 AND session_id = $2 AND ordinal <= $3 ORDER BY ordinal`, [userId, sessionId, point.rows[0].ordinal]);
      const idMap = new Map(sourceMessages.rows.map((message) => [message.id, randomUUID()]));
      for (const message of sourceMessages.rows) await client.query(`INSERT INTO messages (id,user_id,session_id,parent_id,ordinal,role,status,content,source_content,preamble,from_model,metadata,completed_at,revision,import_source,created_at,updated_at) VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12::jsonb,$13,$14,$15,$16,$17)`, [idMap.get(message.id), userId, newSessionId, message.parent_id ? idMap.get(message.parent_id) ?? null : null, message.ordinal, message.role, message.status, message.content, message.source_content, message.preamble, message.from_model, JSON.stringify(message.metadata), message.completed_at, message.revision, message.import_source, message.created_at, message.updated_at]);
      for (const message of sourceMessages.rows) await client.query(`INSERT INTO message_attachments (user_id,message_id,attachment_id,ordinal) SELECT user_id,$1,attachment_id,ordinal FROM message_attachments WHERE user_id=$2 AND message_id=$3`, [idMap.get(message.id), userId, message.id]);
      const last = sourceMessages.rows.at(-1);
      const result = await client.query<SessionRow>(`UPDATE chat_sessions SET message_count = $3, last_message_at = $4 WHERE user_id = $1 AND id = $2 RETURNING ${SESSION_COLUMNS}`, [userId, newSessionId, sourceMessages.rows.length, last?.created_at ?? null]);
      return sessionDto(result.rows[0]);
    });
  }

  async getUser(userId: string): Promise<{ email: string | null; id: string; image: string | null; isAdmin: boolean; name: string | null }> {
    const result = await (await this.db()).query<{ email: string | null; id: string; image: string | null; is_admin: boolean; name: string | null }>('SELECT id, name, email, image, is_admin FROM users WHERE id = $1', [userId]);
    if (!result.rows[0]) throw new WorkspaceNotFoundError();
    const row = result.rows[0]; return { email: row.email, id: row.id, image: row.image, isAdmin: row.is_admin, name: row.name };
  }
}
