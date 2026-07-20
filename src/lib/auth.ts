import { DrizzleAdapter } from '@auth/drizzle-adapter';
import NextAuth from 'next-auth';
import Authentik from 'next-auth/providers/authentik';
import GitHub from 'next-auth/providers/github';
import Google from 'next-auth/providers/google';

import { authSessionCookie, configuredProviders } from './auth-config';
import { database } from './server/db/client';
import { authAccounts, authSessions, users, verificationTokens } from './server/db/schema';

const githubClientId = process.env.AUTH_GITHUB_ID || process.env.GITHUB_CLIENT_ID;
const githubClientSecret = process.env.AUTH_GITHUB_SECRET || process.env.GITHUB_CLIENT_SECRET;
const googleClientId = process.env.AUTH_GOOGLE_ID || process.env.GOOGLE_CLIENT_ID;
const googleClientSecret = process.env.AUTH_GOOGLE_SECRET || process.env.GOOGLE_CLIENT_SECRET;
const providers = [];

if (githubClientId && githubClientSecret) providers.push(GitHub({ clientId: githubClientId, clientSecret: githubClientSecret }));
if (googleClientId && googleClientSecret) providers.push(Google({ clientId: googleClientId, clientSecret: googleClientSecret }));
if (process.env.AUTHENTIK_CLIENT_ID && process.env.AUTHENTIK_CLIENT_SECRET && process.env.AUTHENTIK_ISSUER) {
  providers.push(Authentik({ clientId: process.env.AUTHENTIK_CLIENT_ID, clientSecret: process.env.AUTHENTIK_CLIENT_SECRET, issuer: process.env.AUTHENTIK_ISSUER }));
}

export const configuredAuthProviders = configuredProviders();

export const { auth, handlers, signIn, signOut } = NextAuth({
  adapter: DrizzleAdapter(database, { accountsTable: authAccounts, sessionsTable: authSessions, usersTable: users, verificationTokensTable: verificationTokens }),
  callbacks: {
    session({ session, user }) {
      session.user.id = user.id;
      session.user.isAdmin = user.isAdmin === true;
      return session;
    },
  },
  cookies: { sessionToken: authSessionCookie() },
  pages: { signIn: '/login' },
  providers,
  secret: process.env.AUTH_SECRET,
  session: { strategy: 'database' },
  trustHost: true,
});
