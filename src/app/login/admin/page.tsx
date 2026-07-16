import type { Viewport } from 'next';
import { configuredAuthProviders } from '@/lib/auth';
import LoginButtons from '../LoginButtons';

export const viewport: Viewport = { colorScheme: 'dark', themeColor: '#3a2e26' };

export default function AdminLogin() {
  return (
    <main className="adminLogin dark">
      <section className="loginCard adminLoginCard">
        <a className="loginBrand" href="/"><img alt="" className="loginMark melodyClefImage" src="/icons/melody-bass-clef.png"/><span>Melody</span></a>
        <div className="loginCardHeader"><span>Administrator sign in</span><small>Restricted access for the built-in Melody administrator</small></div>
        <LoginButtons admin={configuredAuthProviders.admin} authentik={false} github={false} google={false}/>
      </section>
    </main>
  );
}
