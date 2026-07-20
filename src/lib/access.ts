import type { Session } from 'next-auth';
import type { AccessIdentity } from './usage';

export const accessIdentity = (session: Session): AccessIdentity => ({
  accountKey: session.user.id,
  isAdmin: session.user.isAdmin,
});
