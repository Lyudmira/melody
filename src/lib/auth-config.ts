export const authSessionCookie = (production = process.env.NODE_ENV === 'production') => ({
  name: production ? '__Secure-melody-v1.session-token' : 'melody-v1.session-token',
  options: { httpOnly: true, sameSite: 'lax' as const, path: '/', secure: production },
});

export interface AuthProviderEnvironment {
  [key: string]: string | undefined;
  AUTHENTIK_CLIENT_ID?: string;
  AUTHENTIK_CLIENT_SECRET?: string;
  AUTHENTIK_ISSUER?: string;
  AUTH_GITHUB_ID?: string;
  AUTH_GITHUB_SECRET?: string;
  AUTH_GOOGLE_ID?: string;
  AUTH_GOOGLE_SECRET?: string;
  GITHUB_CLIENT_ID?: string;
  GITHUB_CLIENT_SECRET?: string;
  GOOGLE_CLIENT_ID?: string;
  GOOGLE_CLIENT_SECRET?: string;
}

export const configuredProviders = (environment: AuthProviderEnvironment = process.env) => ({
  authentik: !!(environment.AUTHENTIK_CLIENT_ID && environment.AUTHENTIK_CLIENT_SECRET && environment.AUTHENTIK_ISSUER),
  github: !!((environment.AUTH_GITHUB_ID || environment.GITHUB_CLIENT_ID) && (environment.AUTH_GITHUB_SECRET || environment.GITHUB_CLIENT_SECRET)),
  google: !!((environment.AUTH_GOOGLE_ID || environment.GOOGLE_CLIENT_ID) && (environment.AUTH_GOOGLE_SECRET || environment.GOOGLE_CLIENT_SECRET)),
});
