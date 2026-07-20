'use client';

import { signIn } from 'next-auth/react';

interface LoginButtonsProps { authentik: boolean; github: boolean; google: boolean }

export default function LoginButtons({ authentik, github, google }: LoginButtonsProps) {
  if (!authentik && !github && !google) return <p className="error">No sign-in provider is configured for this page.</p>;
  return <div style={{ display: 'grid', gap: 16 }}>
    {google && <button className="button" onClick={() => signIn('google', { callbackUrl: '/chat' })}>Continue with Google</button>}
    {github && <button className="button" onClick={() => signIn('github', { callbackUrl: '/chat' })}>Continue with GitHub</button>}
    {authentik && <button className="button" onClick={() => signIn('authentik', { callbackUrl: '/chat' })}>Continue with Authentik</button>}
  </div>;
}
