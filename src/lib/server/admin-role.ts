import { eq, sql } from 'drizzle-orm';
import type { NodePgDatabase } from 'drizzle-orm/node-postgres';

import { auditEvents, users } from './db/schema';

export type AdminRoleDatabase = NodePgDatabase<Record<string, never>>;

export const normalizeAdminEmail = (value: string) => {
  const email = value.trim().toLowerCase();
  if (!email || email.length > 320 || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) throw new Error('A valid email address is required.');
  return email;
};

export async function setAdminRole(database: AdminRoleDatabase, emailInput: string, isAdmin: boolean) {
  const email = normalizeAdminEmail(emailInput);
  return database.transaction(async (transaction) => {
    const [user] = await transaction.select({ id: users.id, isAdmin: users.isAdmin }).from(users).where(sql`lower(${users.email}) = ${email}`).limit(1);
    if (!user) throw new Error(`No Melody user exists for ${email}.`);
    if (user.isAdmin !== isAdmin) await transaction.update(users).set({ isAdmin, updatedAt: new Date() }).where(eq(users.id, user.id));
    await transaction.insert(auditEvents).values({
      eventType: isAdmin ? 'admin.granted' : 'admin.revoked',
      payload: { email },
      subjectId: user.id,
      subjectType: 'user',
      userId: user.id,
    });
    return { changed: user.isAdmin !== isAdmin, email, userId: user.id };
  });
}
