import { useState } from 'react';
import { useAuth } from '../hooks/useAuth.jsx';
import { Field } from '../components/ui.jsx';

export default function Login() {
  const { login, register } = useAuth();
  const [mode, setMode] = useState('login');
  const [form, setForm] = useState({ username: '', password: '', full_name: '', email: '', phone: '', address: '' });
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  const set = (k) => (e) => setForm({ ...form, [k]: e.target.value });

  async function submit(e) {
    e.preventDefault();
    setBusy(true);
    setError('');
    try {
      if (mode === 'login') await login(form.username, form.password);
      else await register(form);
    } catch (err) {
      setError(err.message);
    } finally {
      setBusy(false);
    }
  }

  const fill = (username, password) => setForm({ ...form, username, password });

  return (
    <div className="auth">
      <section className="auth-side">
        <h1>Your money, your events, one place.</h1>
        <p>Check balances, move money between accounts and get a heads-up before the bank events you care about begin.</p>
        <ul>
          <li>Deposits, withdrawals and transfers with a full history</li>
          <li>Subscribe to events such as Ramadan and be reminded in time</li>
          <li>Separate access for customers and administrators</li>
        </ul>
      </section>
      <section className="auth-form">
        <form className="card auth-card" onSubmit={submit}>
          <h2 style={{ marginBottom: 16 }}>{mode === 'login' ? 'Sign in' : 'Create your account'}</h2>
          {error && <div className="alert alert-error" role="alert">{error}</div>}
          <Field label="Username"><input value={form.username} onChange={set('username')} autoComplete="username" required /></Field>
          <Field label="Password" hint={mode === 'register' ? 'At least 6 characters.' : undefined}>
            <input type="password" value={form.password} onChange={set('password')} autoComplete={mode === 'login' ? 'current-password' : 'new-password'} required />
          </Field>
          {mode === 'register' && (
            <>
              <Field label="Full name"><input value={form.full_name} onChange={set('full_name')} required /></Field>
              <Field label="Email"><input type="email" value={form.email} onChange={set('email')} required /></Field>
              <div className="form-row">
                <Field label="Phone"><input value={form.phone} onChange={set('phone')} /></Field>
                <Field label="Address"><input value={form.address} onChange={set('address')} /></Field>
              </div>
            </>
          )}
          <button className="btn-primary" style={{ width: '100%' }} disabled={busy}>
            {busy ? 'Please wait…' : mode === 'login' ? 'Sign in' : 'Create account'}
          </button>
          <p className="small muted" style={{ marginTop: 14, textAlign: 'center' }}>
            {mode === 'login' ? 'New customer? ' : 'Already registered? '}
            <a href="#switch" onClick={(e) => { e.preventDefault(); setError(''); setMode(mode === 'login' ? 'register' : 'login'); }}>
              {mode === 'login' ? 'Create an account' : 'Sign in'}
            </a>
          </p>
          {mode === 'login' && (
            <div className="demo">
              Demo logins:{' '}
              <button type="button" onClick={() => fill('admin', 'Admin@123')}>admin</button>
              <button type="button" onClick={() => fill('alice', 'User@123')}>alice</button>
              <button type="button" onClick={() => fill('bob', 'User@123')}>bob</button>
            </div>
          )}
        </form>
      </section>
    </div>
  );
}
