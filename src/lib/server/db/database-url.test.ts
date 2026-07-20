import { describe, expect, it } from 'vitest';

import { requirePostgresDatabaseUrl } from './database-url';

describe('requirePostgresDatabaseUrl', () => {
  it('accepts PostgreSQL connection URLs', () => {
    expect(requirePostgresDatabaseUrl('postgresql://user:pass@localhost:5432/melody')).toBe('postgresql://user:pass@localhost:5432/melody');
    expect(requirePostgresDatabaseUrl('postgres://user:pass@db/melody')).toBe('postgres://user:pass@db/melody');
  });

  it.each([undefined, '', 'https://localhost/melody', 'postgresql:///melody', 'postgresql://localhost'])('rejects invalid values', (value) => {
    expect(() => requirePostgresDatabaseUrl(value)).toThrow(/DATABASE_URL/);
  });
});
