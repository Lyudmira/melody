import type { Session } from 'next-auth';
import type { AccessIdentity } from './usage';

export const accessIdentity = (session: Session): AccessIdentity => ({
  accountKey: session.user.storageKey,
  isAdmin: session.user.isAdmin || session.user.storageKey.startsWith('credentials:admin:'),
});
