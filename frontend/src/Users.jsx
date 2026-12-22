import { useState } from 'react';
import { useApi } from '../hooks/useApi.js';
import { useAuth } from '../hooks/useAuth.jsx';
import { useToast } from '../hooks/useToast.jsx';
import { del, patch, post, put } from '../services/api';
import { Badge, Confirm, Field, Loading, Modal, PageHead } from '../components/ui.jsx';
import { dateOnly } from '../components/format.js';

const blank = { username: '', password: '', full_name: '', email: '', role: 'user' };

export default function Users() {
  const { data, error, reload } = useApi('/users');
  const { user: me } = useAuth();
  const toast = useToast();
  const [form, setForm] = useState(null);
  const [toDelete, setToDelete] = useState(null);
  const [reset, setReset] = useState(null);
  const [busy, setBusy] = useState(false);
  if (!data) return <Loading error={error} />;
  const set = (k) => (e) => setForm({ ...form, [k]: e.target.value });

  async function run(fn, okMsg) {
    setBusy(true);
    try { await fn(); toast.success(okMsg); reload(); } catch (e) { toast.error(e.message); } finally { setBusy(false); }
  }

  return (
    <>
      <PageHead title="Users" subtitle="Logins and roles">
        <button className="btn-primary" onClick={() => setForm({ ...blank })}>Add user</button>
      </PageHead>
      <div className="card table-wrap">
        <table>
          <thead><tr><th>Username</th><th>Name</th><th>Role</th><th>Status</th><th>Subscriptions</th><th>Created</th><th /></tr></thead>
          <tbody>
            {data.users.map((u) => (
              <tr key={u.id}>
                <td><strong>@{u.username}</strong>{u.id === me.id && <span className="muted small"> (you)</span>}</td>
                <td>{u.full_name}<div className="small muted">{u.email}</div></td>
                <td>
                  <select value={u.role} disabled={u.id === me.id} style={{ width: 'auto' }}
                    onChange={(e) => run(() => put(`/users/${u.id}`, { role: e.target.value }), 'Role updated.')}>
                    <option value="user">user</option><option value="admin">admin</option>
                  </select>
                </td>
                <td><Badge tone={u.is_active ? 'ok' : 'bad'}>{u.is_active ? 'active' : 'deactivated'}</Badge></td>
                <td className="num">{u.subscriptions}</td>
                <td className="small">{dateOnly(u.created_at.slice(0, 10))}</td>
                <td><div className="actions">
                  <button className="btn-sm" disabled={u.id === me.id || busy}
                    onClick={() => run(() => put(`/users/${u.id}`, { is_active: !u.is_active }), u.is_active ? 'User deactivated.' : 'User activated.')}>
                    {u.is_active ? 'Deactivate' : 'Activate'}
                  </button>
                  <button className="btn-sm" onClick={() => setReset({ id: u.id, username: u.username, password: '' })}>Reset password</button>
                  <button className="btn-sm btn-danger" disabled={u.id === me.id} onClick={() => setToDelete(u)}>Delete</button>
                </div></td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>

      {form && (
        <Modal title="Add user" onClose={() => setForm(null)}>
          <form onSubmit={async (e) => { e.preventDefault(); await run(() => post('/users', form), 'User created.'); setForm(null); }}>
            <div className="form-row">
              <Field label="Username"><input value={form.username} onChange={set('username')} required /></Field>
              <Field label="Password"><input type="password" value={form.password} onChange={set('password')} required /></Field>
            </div>
            <Field label="Full name"><input value={form.full_name} onChange={set('full_name')} required /></Field>
            <Field label="Email"><input type="email" value={form.email} onChange={set('email')} required /></Field>
            <Field label="Role"><select value={form.role} onChange={set('role')}><option value="user">Customer (user)</option><option value="admin">Administrator</option></select></Field>
            <div className="modal-foot"><button type="button" onClick={() => setForm(null)}>Cancel</button><button className="btn-primary" disabled={busy}>Create user</button></div>
          </form>
        </Modal>
      )}

      {reset && (
        <Modal title={`Reset password for @${reset.username}`} onClose={() => setReset(null)}>
          <form onSubmit={async (e) => { e.preventDefault(); await run(() => put(`/users/${reset.id}`, { password: reset.password }), 'Password reset.'); setReset(null); }}>
            <Field label="New password" hint="At least 6 characters."><input type="password" value={reset.password} onChange={(e) => setReset({ ...reset, password: e.target.value })} required /></Field>
            <div className="modal-foot"><button type="button" onClick={() => setReset(null)}>Cancel</button><button className="btn-primary" disabled={busy}>Save password</button></div>
          </form>
        </Modal>
      )}

      {toDelete && (
        <Confirm title="Delete user" message={`Delete @${toDelete.username}? Their subscriptions and notifications are deleted too.`} busy={busy}
          onClose={() => setToDelete(null)} onConfirm={async () => { await run(() => del(`/users/${toDelete.id}`), 'User deleted.'); setToDelete(null); }} />
      )}
    </>
  );
}
