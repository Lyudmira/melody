'use client';

import { FormEvent, useState } from 'react';
import { signIn } from 'next-auth/react';

interface LoginButtonsProps {
  admin: boolean;
  authentik: boolean;
  github: boolean;
  google: boolean;
}

export default function LoginButtons({ admin, authentik, github, google }: LoginButtonsProps) {
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(false);

  const loginAdmin = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    setError('');
    setLoading(true);
    const form = new FormData(event.currentTarget);
    const result = await signIn('credentials', {
      password: String(form.get('password') || ''),
      redirect: false,
      username: String(form.get('username') || ''),
    });
    setLoading(false);
    if (result?.error) {
      setError('Invalid administrator username or password.');
      return;
    }
    window.location.href = '/chat';
  };

  if (!admin && !authentik && !github && !google) {
    return <p className="error">No sign-in provider is configured for this page.</p>;
  }

  return (
    <div style={{ display: 'grid', gap: 16 }}>
      {admin && (
        <form onSubmit={loginAdmin} style={{ display: 'grid', gap: 10 }}>
          <input autoComplete="username" name="username" placeholder="Administrator username" required />
          <input autoComplete="current-password" name="password" placeholder="Password" required type="password" />
          {error && <p className="error" style={{ margin: 0 }}>{error}</p>}
          <button className="button primary" disabled={loading} type="submit">
            {loading ? 'Signing in…' : 'Sign in as administrator'}
          </button>
        </form>
      )}
      {(google || github || authentik) && admin && <div style={{ borderTop: '1px solid var(--border)' }} />}
      {google && <button className="button" onClick={() => signIn('google', { callbackUrl: '/chat' })}>Continue with Google</button>}
      {github && <button className="button" onClick={() => signIn('github', { callbackUrl: '/chat' })}>Continue with GitHub</button>}
      {authentik && <button className="button" onClick={() => signIn('authentik', { callbackUrl: '/chat' })}>Continue with Authentik</button>}
    </div>
  );
}
