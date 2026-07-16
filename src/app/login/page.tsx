import { configuredAuthProviders } from '@/lib/auth';
import LoginButtons from './LoginButtons';

export default function Login() {
  return (
    <main className="login">
      <section className="loginIntro">
        <div className="loginBrand"><img alt="" className="loginMark melodyClefImage" src="/melody-bass-clef.png"/><span>Melody</span></div>
        <h1>Your quiet place<br/>to think out loud.</h1>
        <p>A private AI companion with local conversation history, thoughtful organization, and a focused writing experience.</p>
        <div className="loginNotes"><span>Local-first history</span><span>Private model gateway</span><span>Installable PWA</span></div>
      </section>
      <section className="loginCard">
        <div className="loginCardHeader"><span>Welcome back</span><small>Sign in to continue to your workspace</small></div>
        <LoginButtons {...configuredAuthProviders}/>
      </section>
    </main>
  );
}
