import { describe, expect, it } from 'vitest';
import { authSessionCookie, configuredProviders } from './auth-config';

describe('Auth configuration', () => {
  it('uses the isolated Melody v1 database-session cookie names', () => {
    expect(authSessionCookie(false)).toEqual({ name: 'melody-v1.session-token', options: { httpOnly: true, sameSite: 'lax', path: '/', secure: false } });
    expect(authSessionCookie(true)).toEqual({ name: '__Secure-melody-v1.session-token', options: { httpOnly: true, sameSite: 'lax', path: '/', secure: true } });
  });

  it('allows startup with no OAuth providers and requires complete provider configuration', () => {
    expect(configuredProviders({})).toEqual({ authentik: false, github: false, google: false });
    expect(configuredProviders({ AUTH_GITHUB_ID: 'id' })).toMatchObject({ github: false });
    expect(configuredProviders({ AUTH_GITHUB_ID: 'id', AUTH_GITHUB_SECRET: 'secret' })).toMatchObject({ github: true });
  });
});
