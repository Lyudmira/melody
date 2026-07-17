import NextAuth from 'next-auth';
import Authentik from 'next-auth/providers/authentik';
import GitHub from 'next-auth/providers/github';
import Google from 'next-auth/providers/google';
import Credentials from 'next-auth/providers/credentials';
import { z } from 'zod';

const providers = [];
const adminUsername = process.env.MELODY_ADMIN_USERNAME?.trim();
const adminPassword = process.env.MELODY_ADMIN_PASSWORD;
const githubClientId = process.env.AUTH_GITHUB_ID || process.env.GITHUB_CLIENT_ID;
const githubClientSecret = process.env.AUTH_GITHUB_SECRET || process.env.GITHUB_CLIENT_SECRET;
const googleClientId = process.env.AUTH_GOOGLE_ID || process.env.GOOGLE_CLIENT_ID;
const googleClientSecret = process.env.AUTH_GOOGLE_SECRET || process.env.GOOGLE_CLIENT_SECRET;

const safeEqual = async (left: string, right: string) => {
  const encoder = new TextEncoder();
  const [leftHash, rightHash] = await Promise.all([
    crypto.subtle.digest('SHA-256', encoder.encode(left)),
    crypto.subtle.digest('SHA-256', encoder.encode(right)),
  ]);
  const leftBytes = new Uint8Array(leftHash);
  const rightBytes = new Uint8Array(rightHash);
  let difference = leftBytes.length ^ rightBytes.length;
  for (let index = 0; index < Math.min(leftBytes.length, rightBytes.length); index += 1) {
    difference |= leftBytes[index] ^ rightBytes[index];
  }
  return difference === 0;
};

if (adminUsername && adminPassword) {
  providers.push(Credentials({
    authorize: async (credentials) => {
      const parsed = z.object({ password: z.string(), username: z.string() }).safeParse(credentials);
      if (!parsed.success) return null;
      const [usernameMatches, passwordMatches] = await Promise.all([
        safeEqual(parsed.data.username, adminUsername),
        safeEqual(parsed.data.password, adminPassword),
      ]);
      if (!usernameMatches || !passwordMatches) return null;
      return { id: `admin:${adminUsername}`, isAdmin: true, name: adminUsername };
    },
    credentials: {
      password: { label: 'Password', type: 'password' },
      username: { label: 'Username', type: 'text' },
    },
    name: 'Melody Admin',
  }));
}
if (githubClientId && githubClientSecret) {
  providers.push(GitHub({ clientId: githubClientId, clientSecret: githubClientSecret }));
}
if (googleClientId && googleClientSecret) {
  providers.push(Google({ clientId: googleClientId, clientSecret: googleClientSecret }));
}
if (process.env.AUTHENTIK_CLIENT_ID && process.env.AUTHENTIK_CLIENT_SECRET && process.env.AUTHENTIK_ISSUER) {
  providers.push(Authentik({
    clientId: process.env.AUTHENTIK_CLIENT_ID,
    clientSecret: process.env.AUTHENTIK_CLIENT_SECRET,
    issuer: process.env.AUTHENTIK_ISSUER,
  }));
}

export const configuredAuthProviders = {
  admin: !!(adminUsername && adminPassword),
  authentik: !!(process.env.AUTHENTIK_CLIENT_ID && process.env.AUTHENTIK_CLIENT_SECRET && process.env.AUTHENTIK_ISSUER),
  github: !!(githubClientId && githubClientSecret),
  google: !!(googleClientId && googleClientSecret),
};

export const { auth, handlers, signIn, signOut } = NextAuth({
  callbacks: {
    jwt({ account, token, user }) {
      if (account) {
        token.authProvider = account.provider;
        token.providerAccountId = account.providerAccountId;
        token.isAdmin = account.provider === 'credentials' && user?.isAdmin === true;
        token.storageKey = `${account.provider}:${account.providerAccountId}`;
      } else if (user?.id && !token.storageKey) {
        token.authProvider = 'credentials';
        token.providerAccountId = user.id;
        token.isAdmin = user.isAdmin === true;
        token.storageKey = `credentials:${user.id}`;
      }
      return token;
    },
    session({ session, token }) {
      if (session.user) {
        session.user.authProvider = token.authProvider as string;
        session.user.providerAccountId = token.providerAccountId as string;
        session.user.isAdmin = token.isAdmin === true;
        session.user.storageKey = token.storageKey as string;
      }
      return session;
    },
  },
  pages: { signIn: '/login' },
  providers,
  secret: process.env.NEXT_AUTH_SECRET,
  trustHost: true,
});
