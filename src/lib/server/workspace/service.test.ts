/** @vitest-environment node */
import { randomUUID } from 'node:crypto';
import { afterEach, describe, expect, it, vi } from 'vitest';

vi.mock('server-only', () => ({}));

import { createTestPostgres } from '@/lib/test-postgres';
import { defaultSettingsValue } from '@/lib/workspace-contract';
import { WorkspaceRepository, type WorkspaceDatabase } from './repository';
import { WorkspaceService } from './service';

const pools: Array<{ end(): Promise<void> }> = [];
afterEach(async () => { while (pools.length) await pools.pop()!.end(); });

describe('WorkspaceService bootstrap', () => {
  it('creates default settings and returns an empty active generation summary', async () => {
    const test = await createTestPostgres(); pools.push(test.pool);
    const userId = randomUUID();
    await test.pool.query('INSERT INTO users (id, name, email) VALUES ($1, $2, $3)', [userId, 'Melody User', 'user@example.test']);
    const usage = { day: '2026-07-20', globalLimit: 500, globalRemaining: 500, globalUsed: 0, isAdmin: false, isMember: false, membershipExpiresAt: null, userLimit: 100, userRemaining: 100, userUsed: 0, freePointsLimit: 100, freePointsRemaining: 100, freePointsUsed: 0 };
    const service = new WorkspaceService(new WorkspaceRepository(test.pool as WorkspaceDatabase), async () => usage);
    const bootstrap = await service.bootstrap({ accountKey: userId, isAdmin: false });
    expect(bootstrap.apiVersion).toBe('1.0.0');
    expect(bootstrap.settings.settings).toEqual(defaultSettingsValue());
    expect(bootstrap.activeGenerations).toEqual([]);
    expect(bootstrap.user.email).toBe('user@example.test');
    expect(bootstrap.usage).toEqual(usage);
  });
});
