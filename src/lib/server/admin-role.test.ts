import { describe, expect, it, vi } from 'vitest';
import { normalizeAdminEmail, setAdminRole } from './admin-role';

describe('administrator role service', () => {
  it('normalizes and validates email addresses', () => {
    expect(normalizeAdminEmail(' User@Example.COM ')).toBe('user@example.com');
    expect(() => normalizeAdminEmail('invalid')).toThrow('A valid email address is required.');
  });

  it('updates the role and records an audit event in one transaction', async () => {
    const limit = vi.fn().mockResolvedValue([{ id: '282a737e-5064-4a90-a3f1-b7613b5d9f14', isAdmin: false }]);
    const where = vi.fn().mockReturnValue({ limit });
    const from = vi.fn().mockReturnValue({ where });
    const select = vi.fn().mockReturnValue({ from });
    const updateWhere = vi.fn().mockResolvedValue(undefined);
    const set = vi.fn().mockReturnValue({ where: updateWhere });
    const update = vi.fn().mockReturnValue({ set });
    const values = vi.fn().mockResolvedValue(undefined);
    const insert = vi.fn().mockReturnValue({ values });
    const transaction = { insert, select, update };
    const database = { transaction: vi.fn((callback) => callback(transaction)) };

    const result = await setAdminRole(database as never, 'User@Example.COM', true);

    expect(result).toMatchObject({ changed: true, email: 'user@example.com' });
    expect(set).toHaveBeenCalledWith(expect.objectContaining({ isAdmin: true }));
    expect(values).toHaveBeenCalledWith(expect.objectContaining({ eventType: 'admin.granted', subjectType: 'user' }));
  });

  it('rejects an email without an existing user', async () => {
    const transaction = { select: () => ({ from: () => ({ where: () => ({ limit: async () => [] }) }) }) };
    const database = { transaction: vi.fn((callback) => callback(transaction)) };
    await expect(setAdminRole(database as never, 'missing@example.com', true)).rejects.toThrow('No Melody user exists');
  });
});
