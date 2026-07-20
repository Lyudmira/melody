/** @vitest-environment node */
import { randomUUID } from 'node:crypto';
import { vi } from 'vitest';

vi.mock('server-only', () => ({}));
import { afterEach, describe, expect, it } from 'vitest';

import { createTestPostgres } from '@/lib/test-postgres';
import { DEFAULT_SESSION_AVATAR, defaultSettingsValue } from '@/lib/workspace-contract';
import { WorkspaceConflictError, WorkspaceNotFoundError, WorkspaceRepository, type WorkspaceDatabase } from './repository';

const pools: Array<{ end(): Promise<void> }> = [];
async function setup() {
  const test = await createTestPostgres(); pools.push(test.pool);
  const userA = randomUUID(), userB = randomUUID();
  await test.pool.query('INSERT INTO users (id) VALUES ($1), ($2)', [userA, userB]);
  return { pool: test.pool, repository: new WorkspaceRepository(test.pool as WorkspaceDatabase), userA, userB };
}
afterEach(async () => { while (pools.length) await pools.pop()!.end(); });

describe('WorkspaceRepository', () => {
  it('creates defaults and enforces settings versions', async () => {
    const { repository, userA } = await setup();
    const initial = await repository.getOrCreateSettings(userA);
    expect(initial.settings).toEqual(defaultSettingsValue());
    const updated = await repository.patchSettings(userA, initial.version, { language: 'ja-JP' });
    expect(updated.settings.language).toBe('ja-JP');
    await expect(repository.patchSettings(userA, initial.version, { language: 'en-US' })).rejects.toBeInstanceOf(WorkspaceConflictError);
  });

  it('returns cross-user resources as not found', async () => {
    const { repository, userA, userB } = await setup();
    const session = await repository.createSession(userA, {});
    await expect(repository.getSession(userB, session.id)).rejects.toBeInstanceOf(WorkspaceNotFoundError);
    await expect(repository.patchSession(userB, session.id, { title: 'No access' })).rejects.toBeInstanceOf(WorkspaceNotFoundError);
  });

  it('supports folder detach and cascade semantics', async () => {
    const { repository, userA } = await setup();
    const detached = await repository.createFolder(userA, { name: 'Detached' });
    const detachedSession = await repository.createSession(userA, { folderId: detached.id });
    await repository.deleteFolder(userA, detached.id, 'detach');
    expect((await repository.getSession(userA, detachedSession.id)).folderId).toBeNull();
    const cascaded = await repository.createFolder(userA, { name: 'Cascaded' });
    const cascadedSession = await repository.createSession(userA, { folderId: cascaded.id });
    await repository.appendMessage(userA, cascadedSession.id, { content: 'hello', role: 'user' });
    await repository.deleteFolder(userA, cascaded.id, 'cascade');
    await expect(repository.getSession(userA, cascadedSession.id)).rejects.toBeInstanceOf(WorkspaceNotFoundError);
  });

  it('clears same-user parent and fork references before deleting a session', async () => {
    const { pool, repository, userA, userB } = await setup();
    const source = await repository.createSession(userA, { title: 'Delete target' });
    const sourceMessage = await repository.appendMessage(userA, source.id, { content: 'source', role: 'user' });
    const fork = await repository.forkSession(userA, source.id, sourceMessage.id, 'Fork');
    const external = await repository.createSession(userA, { title: 'External message child' });
    const externalMessage = await repository.appendMessage(userA, external.id, { content: 'child', role: 'assistant' });
    await pool.query('UPDATE messages SET parent_id = $1 WHERE user_id = $2 AND id = $3', [sourceMessage.id, userA, externalMessage.id]);
    const otherUserSession = await repository.createSession(userB, { title: 'Other tenant' });

    await repository.deleteSession(userA, source.id);

    const forkAfter = await repository.getSession(userA, fork.id);
    expect(forkAfter.parentSessionId).toBeNull();
    expect(forkAfter.forkedFromMessageId).toBeNull();
    expect((await repository.listMessages(userA, external.id, { limit: 10 })).items[0].parentId).toBeNull();
    expect((await repository.getSession(userB, otherUserSession.id)).title).toBe('Other tenant');
  });

  it('cleans external references before cascading a folder', async () => {
    const { pool, repository, userA, userB } = await setup();
    const folder = await repository.createFolder(userA, { name: 'Delete tree' });
    const source = await repository.createSession(userA, { folderId: folder.id, title: 'Folder source' });
    const sourceMessage = await repository.appendMessage(userA, source.id, { content: 'source', role: 'user' });
    const fork = await repository.forkSession(userA, source.id, sourceMessage.id, 'External fork');
    await repository.patchSession(userA, fork.id, { folderId: null });
    const external = await repository.createSession(userA, { title: 'External child' });
    const externalMessage = await repository.appendMessage(userA, external.id, { content: 'child', role: 'assistant' });
    await pool.query('UPDATE messages SET parent_id = $1 WHERE user_id = $2 AND id = $3', [sourceMessage.id, userA, externalMessage.id]);
    const otherUserSession = await repository.createSession(userB, { title: 'Other tenant' });

    await repository.deleteFolder(userA, folder.id, 'cascade');

    const forkAfter = await repository.getSession(userA, fork.id);
    expect(forkAfter.parentSessionId).toBeNull();
    expect(forkAfter.forkedFromMessageId).toBeNull();
    expect((await repository.listMessages(userA, external.id, { limit: 10 })).items[0].parentId).toBeNull();
    expect((await repository.getSession(userB, otherUserSession.id)).title).toBe('Other tenant');
    await expect(repository.getSession(userA, source.id)).rejects.toBeInstanceOf(WorkspaceNotFoundError);
  });

  it('lists sessions with search, folder filtering, and cursors', async () => {
    const { repository, userA } = await setup();
    const folder = await repository.createFolder(userA, { name: 'Topics' });
    await repository.createSession(userA, { folderId: folder.id, title: 'Alpha topic' });
    await repository.createSession(userA, { folderId: folder.id, title: 'Beta topic' });
    await repository.createSession(userA, { title: 'Unfiled' });
    const first = await repository.listSessions(userA, { folderId: folder.id, limit: 1, search: 'topic' });
    expect(first.items).toHaveLength(1); expect(first.nextCursor).toBeTruthy();
    const second = await repository.listSessions(userA, { cursor: first.nextCursor!, folderId: folder.id, limit: 1, search: 'topic' });
    expect(second.items).toHaveLength(1); expect(second.items[0].id).not.toBe(first.items[0].id);
    expect((await repository.listSessions(userA, { folderId: 'unfiled', limit: 10 })).items.map((item) => item.title)).toContain('Unfiled');
  });

  it('forks history through the selected message and remaps parents', async () => {
    const { repository, userA } = await setup();
    const source = await repository.createSession(userA, { title: 'Source' });
    expect(source.avatar).toBe(DEFAULT_SESSION_AVATAR);
    const first = await repository.appendMessage(userA, source.id, { content: 'one', role: 'user' });
    const second = await repository.appendMessage(userA, source.id, { content: 'two', parentId: first.id, role: 'assistant' });
    await repository.appendMessage(userA, source.id, { content: 'three', parentId: second.id, role: 'user' });
    const fork = await repository.forkSession(userA, source.id, second.id);
    const copied = (await repository.listMessages(userA, fork.id, { limit: 10 })).items;
    expect(copied).toHaveLength(2); expect(copied.map((item) => item.ordinal)).toEqual([0, 1]);
    expect(copied[0].id).not.toBe(first.id); expect(copied[1].parentId).toBe(copied[0].id);
    expect(copied.every((item) => item.attachments.length === 0)).toBe(true);
  });

  it('serializes concurrent ordinals through the session row', async () => {
    const { repository, userA } = await setup();
    const session = await repository.createSession(userA, {});
    await Promise.all(Array.from({ length: 8 }, (_, index) => repository.appendMessage(userA, session.id, { content: String(index), role: 'user' })));
    const messages = (await repository.listMessages(userA, session.id, { limit: 20 })).items;
    expect(messages.map((item) => item.ordinal)).toEqual([0, 1, 2, 3, 4, 5, 6, 7]);
    expect((await repository.getSession(userA, session.id)).messageCount).toBe(8);
  });
});
