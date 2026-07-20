import { describe, expect, it } from 'vitest';

import { resolveAdminDatabaseUrl } from './admin-cli-config';

describe('resolveAdminDatabaseUrl', () => {
  it('prefers an explicit process environment URL over the loaded env files', () => {
    expect(resolveAdminDatabaseUrl(
      { DATABASE_URL: 'postgresql://ci@db.example/ci' },
      { DATABASE_URL: 'postgresql://local@localhost/melody' },
    )).toBe('postgresql://ci@db.example/ci');
  });

  it('uses the URL loaded from Next env files when the process environment omits it', () => {
    expect(resolveAdminDatabaseUrl(
      {},
      { DATABASE_URL: 'postgresql://local@localhost/melody' },
    )).toBe('postgresql://local@localhost/melody');
  });

  it('validates the resolved URL', () => {
    expect(() => resolveAdminDatabaseUrl({}, { DATABASE_URL: 'https://localhost/melody' })).toThrow(/DATABASE_URL/);
    expect(() => resolveAdminDatabaseUrl({}, {})).toThrow('DATABASE_URL is required');
  });
});
