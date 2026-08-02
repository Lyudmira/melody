/** @vitest-environment node */
import { randomUUID } from 'node:crypto';
import { afterEach, describe, expect, it, vi } from 'vitest';
vi.mock('server-only', () => ({}));
import { createTestPostgres } from '@/lib/test-postgres';
import { defaultSettingsValue } from '@/lib/workspace-contract';
import { GenerationConflictError, GenerationService } from './service';
import type { GenerationDatabase } from './repository';
import { resolveCatalogModel } from '@/lib/server/model-catalog';

const pools: Array<{ end(): Promise<void> }> = [];
afterEach(async () => { while (pools.length) await pools.pop()!.end(); });
const config = () => ({ geminiSourceModel: 'gemini-source', htmlModel: 'gemini-html', preambleModel: 'preamble' });

async function setup() {
  const test = await createTestPostgres();
  pools.push(test.pool);
  const userId = randomUUID();
  const sessionId = randomUUID();
  await test.pool.query('INSERT INTO users(id) VALUES($1)', [userId]);
  await test.pool.query("INSERT INTO chat_sessions(id,user_id,title) VALUES($1,$2,'session')", [sessionId, userId]);
  await test.pool.query('INSERT INTO user_settings(user_id,settings) VALUES($1,$2::jsonb)', [userId, JSON.stringify(defaultSettingsValue())]);
  return { pool: test.pool, userId, sessionId, service: new GenerationService(test.pool as GenerationDatabase, config, resolveCatalogModel) };
}

const input = (sessionId: string, clientRequestId = 'request-1') => ({ sessionId, clientRequestId, content: 'Explain durable queues', options: {} });

describe('GenerationService', () => {
  it('deduplicates identical creates and rejects changed payloads without double quota', async () => {
    const { pool, service, sessionId, userId } = await setup();
    const first = await service.create({ id: userId, isAdmin: false }, input(sessionId));
    const duplicate = await service.create({ id: userId, isAdmin: false }, input(sessionId));
    expect(duplicate.created).toBe(false);
    expect(duplicate.snapshot.id).toBe(first.snapshot.id);
    expect(Number((await pool.query('SELECT count(*) AS count FROM messages')).rows[0].count)).toBe(2);
    expect(Number((await pool.query('SELECT count(*) AS count FROM generation_jobs')).rows[0].count)).toBe(1);
    expect((await pool.query('SELECT accepted_count FROM quota_daily WHERE user_id=$1', [userId])).rows[0].accepted_count).toBe(1);
    await expect(service.create({ id: userId, isAdmin: false }, { ...input(sessionId), content: 'Changed' })).rejects.toBeInstanceOf(GenerationConflictError);
  });

  it('deduplicates fork creates using the source request fingerprint', async () => {
    const { pool, service, sessionId, userId } = await setup();
    const messageId = randomUUID();
    await pool.query("INSERT INTO messages(id,user_id,session_id,ordinal,role,status,content,completed_at) VALUES($1,$2,$3,0,'user','completed','seed',now())", [messageId, userId, sessionId]);
    await pool.query('UPDATE chat_sessions SET message_count=1 WHERE id=$1', [sessionId]);
    const forkInput = { ...input(sessionId, 'fork-request'), forkFromMessageId: messageId };
    const first = await service.create({ id: userId, isAdmin: false }, forkInput);
    const duplicate = await service.create({ id: userId, isAdmin: false }, forkInput);
    expect(duplicate.snapshot.id).toBe(first.snapshot.id);
    expect(Number((await pool.query('SELECT count(*) AS count FROM chat_sessions')).rows[0].count)).toBe(2);
  });

  it('binds verified attachments and rolls back unverified attachment creates', async () => {
    const { pool, service, sessionId, userId } = await setup();
    const verified = randomUUID();
    const pending = randomUUID();
    await pool.query("INSERT INTO attachments(id,user_id,storage_bucket,storage_key,upload_status,file_name,mime_type,byte_size,verified_at) VALUES($1,$3,'b','verified','verified','v.txt','text/plain',1,now()),($2,$3,'b','pending','pending','p.txt','text/plain',1,null)", [verified, pending, userId]);
    await service.create({ id: userId, isAdmin: false }, { ...input(sessionId), attachmentIds: [verified] });
    expect(Number((await pool.query('SELECT count(*) AS count FROM message_attachments')).rows[0].count)).toBe(1);
    const before = Number((await pool.query('SELECT count(*) AS count FROM messages')).rows[0].count);
    await expect(service.create({ id: userId, isAdmin: false }, { ...input(sessionId, 'pending-request'), attachmentIds: [pending] })).rejects.toThrow();
    expect(Number((await pool.query('SELECT count(*) AS count FROM messages')).rows[0].count)).toBe(before);
    expect(Number((await pool.query('SELECT count(*) AS count FROM generation_jobs')).rows[0].count)).toBe(1);
  });

  it('stores configured provider models for gemini and better-answer source modes', async () => {
    const { pool, service, sessionId, userId } = await setup();
    const first = await service.create({ id: userId, isAdmin: false }, input(sessionId));
    expect((await pool.query('SELECT source_provider,source_model,html_model FROM generation_runs WHERE id=$1', [first.snapshot.id])).rows[0]).toEqual({ source_provider: 'gemini', source_model: 'gemini-source', html_model: 'gemini-html' });
    await pool.query('UPDATE user_settings SET settings=$1::jsonb', [JSON.stringify({ ...defaultSettingsValue(), betterAnswer: true })]);
    const second = await service.create({ id: userId, isAdmin: false }, input(sessionId, 'request-2'));
    expect((await pool.query('SELECT source_provider,source_model FROM generation_runs WHERE id=$1', [second.snapshot.id])).rows[0]).toEqual({ source_provider: 'chat', source_model: 'gpt-5.5' });
    await pool.query('UPDATE user_settings SET settings=$1::jsonb', [JSON.stringify({ ...defaultSettingsValue(), veryComplexAnswer: true })]);
    const third = await service.create({ id: userId, isAdmin: false }, input(sessionId, 'request-3'));
    expect((await pool.query('SELECT source_provider,source_model FROM generation_runs WHERE id=$1', [third.snapshot.id])).rows[0]).toEqual({ source_provider: 'chat', source_model: 'gpt-5.6-xhigh' });
  });
  it('persists selected stage providers and includes selections in idempotency', async () => {
    const { pool, service, sessionId, userId } = await setup();
    const selected = { ...input(sessionId), options: { sourceModel: 'gpt-5.5', htmlModel: 'gemini-3.5-flash-extra-low' } };
    const first = await service.create({ id: userId, isAdmin: false }, selected);
    expect((await pool.query('SELECT source_provider,source_model,html_provider,html_model FROM generation_runs WHERE id=$1', [first.snapshot.id])).rows[0]).toEqual({
      source_provider: 'chat',
      source_model: 'gpt-5.5',
      html_provider: 'gemini',
      html_model: 'gemini-3.5-flash-extra-low',
    });
    await expect(service.create({ id: userId, isAdmin: false }, { ...selected, options: { ...selected.options, htmlModel: 'gpt-5.5' } })).rejects.toBeInstanceOf(GenerationConflictError);
  });

  it('uses htmlModel as the direct HTML model', async () => {
    const { pool, service, sessionId, userId } = await setup();
    await pool.query('UPDATE user_settings SET settings=$1::jsonb', [JSON.stringify({ ...defaultSettingsValue(), directHtmlTestMode: true })]);
    const created = await service.create({ id: userId, isAdmin: false }, { ...input(sessionId), options: { htmlModel: 'gpt-5.5' } });
    expect((await pool.query('SELECT mode,html_provider,html_model FROM generation_runs WHERE id=$1', [created.snapshot.id])).rows[0]).toEqual({ mode: 'direct_html', html_provider: 'chat', html_model: 'gpt-5.5' });
  });

});
