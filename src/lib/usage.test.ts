import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';

const directories: string[] = [];

const loadUsage = async () => {
  const directory = mkdtempSync(path.join(tmpdir(), 'melody-usage-'));
  directories.push(directory);
  vi.resetModules();
  vi.stubEnv('MELODY_USAGE_DB_PATH', path.join(directory, 'usage.sqlite'));
  return import('./usage');
};

describe('server usage limits and promos', () => {
  beforeEach(() => vi.useFakeTimers({ now: new Date('2026-07-16T12:00:00Z') }));
  afterEach(() => {
    vi.useRealTimers();
    vi.unstubAllEnvs();
    for (const directory of directories.splice(0)) rmSync(directory, { force: true, recursive: true });
  });

  it('limits a free account to ten accepted questions per UTC day', async () => {
    const usage = await loadUsage();
    const identity = { accountKey: 'google:user-1', isAdmin: false };
    for (let index = 0; index < 10; index += 1) expect(usage.reserveQuestion(identity).allowed).toBe(true);
    const blocked = usage.reserveQuestion(identity);
    expect(blocked).toMatchObject({ allowed: false, reason: 'user-limit' });
    expect(usage.getUsageStatus(identity).userUsed).toBe(10);
  });

  it('lets administrators bypass quota accounting', async () => {
    const usage = await loadUsage();
    const identity = { accountKey: 'credentials:admin:owner', isAdmin: true };
    for (let index = 0; index < 12; index += 1) expect(usage.reserveQuestion(identity).allowed).toBe(true);
    expect(usage.getUsageStatus(identity).userUsed).toBe(0);
  });

  it('accepts each pipeline stage once and keeps direct mode isolated', async () => {
    const usage = await loadUsage();
    const identity = { accountKey: 'github:42', isAdmin: false };
    const reservation = usage.reserveQuestion(identity);
    if (!reservation.allowed) throw new Error('Expected reservation');
    expect(usage.authorizeQuestionStage(identity.accountKey, reservation.requestToken, 'source')).toBe(true);
    expect(usage.authorizeQuestionStage(identity.accountKey, reservation.requestToken, 'source')).toBe(false);
    expect(usage.authorizeQuestionStage(identity.accountKey, reservation.requestToken, 'preamble')).toBe(true);
    expect(usage.authorizeQuestionStage(identity.accountKey, reservation.requestToken, 'html')).toBe(true);
    expect(usage.authorizeQuestionStage(identity.accountKey, reservation.requestToken, 'direct')).toBe(false);
  });
});
