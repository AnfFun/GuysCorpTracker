import { useState, type FormEvent } from 'react';
import { Navigate, useNavigate } from 'react-router';
import { configured } from '../lib/supabase';
import { Brand } from '../ui/Brand';
import { useAuth } from './AuthProvider';

const explain = (e: unknown): string => {
  const m = e instanceof Error ? e.message : String(e);
  if (/invalid login credentials/i.test(m)) return 'Wrong email or password.';
  if (/failed to fetch|network/i.test(m)) return "Can't reach the server. Check your connection and try again.";
  return m;
};

export function LoginPage() {
  const { session, signIn } = useAuth();
  const nav = useNavigate();
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [err, setErr] = useState('');
  const [busy, setBusy] = useState(false);

  if (session) return <Navigate to="/dashboard" replace />;

  async function submit(e: FormEvent) {
    e.preventDefault();
    setErr('');
    setBusy(true);
    try {
      await signIn(email.trim(), password);
      nav('/dashboard', { replace: true });
    } catch (x) {
      setErr(explain(x));
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="login">
      <form className="lg" onSubmit={submit} noValidate>
        <span className="brand"><Brand /></span>
        <h1>Sign in to WoWForever Farm</h1>
        <p className="sub">Only the three project partners have access.</p>
        {!configured && <p className="err">This build has no Supabase settings (VITE_SUPABASE_URL, VITE_SUPABASE_ANON_KEY).</p>}
        <label>Email<input type="email" autoComplete="username" value={email} onChange={(e) => setEmail(e.target.value)} required /></label>
        <label>Password<input type="password" autoComplete="current-password" value={password} onChange={(e) => setPassword(e.target.value)} required /></label>
        <p className="err" role="alert">{err}</p>
        <div className="acts">
          <button className="btn pri" type="submit" disabled={busy || !email.trim() || !password} aria-busy={busy}>Sign in</button>
        </div>
        <p className="hint">Forgot your password? Ask Max to set a new one.</p>
      </form>
    </div>
  );
}
