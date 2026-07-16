import type { Viewport } from 'next';
import { configuredAuthProviders } from '@/lib/auth';
import LoginButtons from './LoginButtons';

export const viewport: Viewport = { colorScheme: 'dark', themeColor: '#3a2e26' };

export default function Login() {
  return (
    <main className="login dark publicLoginTheme">
      <section className="loginIntro">
        <a className="loginBrand" href="/"><img alt="" className="loginMark melodyClefImage" src="/icons/melody-bass-clef.png"/><span>Melody</span></a>
        <h1>Follow an idea.<br/>Find the next one.</h1>
        <p>Read, ask, and keep moving through knowledge and new languages in one continuous flow.</p>
        <div className="loginNotes"><span>Connected explanations</span><span>Language-rich reading</span><span>Your learning history</span></div>
      </section>
      <section className="loginCard loginCardPrimary">
        <div className="loginCardHeader"><span>Welcome back</span></div>
        <LoginButtons admin={false} authentik={configuredAuthProviders.authentik} github={configuredAuthProviders.github} google={configuredAuthProviders.google}/>
      </section>
    </main>
  );
}
