import type { Session } from 'next-auth';
import { describe, expect, it } from 'vitest';
import { accessIdentity } from './access';

describe('accessIdentity', () => {
  it('uses the PostgreSQL user ID and database administrator role', () => {
    const session = { user: { id: '282a737e-5064-4a90-a3f1-b7613b5d9f14', isAdmin: true } } as Session;
    expect(accessIdentity(session)).toEqual({ accountKey: session.user.id, isAdmin: true });
  });
});
