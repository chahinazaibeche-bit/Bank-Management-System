import { useState } from 'react';
import { useAuth } from '../hooks/useAuth.jsx';
import { useToast } from '../hooks/useToast.jsx';
import { put } from '../services/api';
import { Field, PageHead } from '../components/ui.jsx';

export default function Profile() {
  const { user, refresh } = useAuth();
  const toast = useToast();
  const c = user.customer;
  const [p, setP] = useState({ full_name: user.full_name, email: user.email || '', phone: c?.phone || '', address: c?.address || '' });
  const [pw, setPw] = useState({ current_password: '', new_password: '' });
  const [busy, setBusy] = useState(false);

  async function saveProfile(e) {
    e.preventDefault();
    setBusy(true);
    try { await put('/auth/profile', p); await refresh(); toast.success('Profile updated.'); } catch (err) { toast.error(err.message); } finally { setBusy(false); }
  }
  async function savePassword(e) {
    e.preventDefault();
    setBusy(true);
    try { await put('/auth/password', pw); setPw({ current_password: '', new_password: '' }); toast.success('Password changed.'); } catch (err) { toast.error(err.message); } finally { setBusy(false); }
  }

  return (
    <>
      <PageHead title="Profile" subtitle={`Signed in as @${user.username} · ${user.role === 'admin' ? 'Administrator' : 'Customer'}`} />
      <div className="grid grid-2">
        <form className="card" onSubmit={saveProfile}>
          <h2 style={{ marginBottom: 14 }}>Personal details</h2>
          <Field label="Full name"><input value={p.full_name} onChange={(e) => setP({ ...p, full_name: e.target.value })} required /></Field>
          <Field label="Email"><input type="email" value={p.email} onChange={(e) => setP({ ...p, email: e.target.value })} required /></Field>
          {c && <>
            <Field label="Phone"><input value={p.phone} onChange={(e) => setP({ ...p, phone: e.target.value })} /></Field>
            <Field label="Address"><input value={p.address} onChange={(e) => setP({ ...p, address: e.target.value })} /></Field>
          </>}
          <button className="btn-primary" disabled={busy}>Save changes</button>
        </form>
        <form className="card" onSubmit={savePassword}>
          <h2 style={{ marginBottom: 14 }}>Change password</h2>
          <Field label="Current password"><input type="password" value={pw.current_password} onChange={(e) => setPw({ ...pw, current_password: e.target.value })} autoComplete="current-password" required /></Field>
          <Field label="New password" hint="At least 6 characters."><input type="password" value={pw.new_password} onChange={(e) => setPw({ ...pw, new_password: e.target.value })} autoComplete="new-password" required /></Field>
          <button className="btn-primary" disabled={busy}>Update password</button>
        </form>
      </div>
    </>
  );
}
