import 'next-auth';
import '@auth/core/jwt';

declare module 'next-auth' {
  interface Session {
    user: {
      authProvider: string;
      providerAccountId: string;
      storageKey: string;
    } & DefaultSession['user'];
  }
}
declare module '@auth/core/jwt' {
  interface JWT {
    authProvider?: string;
    providerAccountId?: string;
    storageKey?: string;
  }
}
