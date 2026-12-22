import { useState } from 'react';
import { useApi } from '../hooks/useApi.js';
import { useToast } from '../hooks/useToast.jsx';
import { del, get, post, put } from '../services/api';
import { Badge, Confirm, Empty, Field, Loading, Modal, PageHead } from '../components/ui.jsx';
import { money } from '../components/format.js';

const blank = { full_name: '', email: '', phone: '', address: '', username: '', password: '' };

export default function Customers() {
  const { data, error, reload } = useApi('/customers');
  const toast = useToast();
  const [form, setForm] = useState(null);   // null | {…, id?}
  const [toDelete, setToDelete] = useState(null);
  const [detail, setDetail] = useState(null);
  const [busy, setBusy] = useState(false);
  const [search, setSearch] = useState('');

  if (!data) return <Loading error={error} />;
  const rows = data.customers.filter((c) => `${c.full_name} ${c.email} ${c.phone || ''}`.toLowerCase().includes(search.toLowerCase()));
  const set = (k) => (e) => setForm({ ...form, [k]: e.target.value });

  async function save(e) {
    e.preventDefault();
    setBusy(true);
    try {
      if (form.id) await put(`/customers/${form.id}`, form);
      else await post('/customers', form);
      toast.success(form.id ? 'Customer updated.' : 'Customer added.');
      setForm(null);
      reload();
    } catch (err) { toast.error(err.message); } finally { setBusy(false); }
  }

  async function remove() {
    setBusy(true);
    try {
      await del(`/customers/${toDelete.id}`);
      toast.success('Customer deleted.');
      setToDelete(null);
      reload();
    } catch (err) { toast.error(err.message); setToDelete(null); } finally { setBusy(false); }
  }

  async function view(id) {
    try { setDetail((await get(`/customers/${id}`)).customer); } catch (err) { toast.error(err.message); }
  }

  return (
    <>
      <PageHead title="Customers" subtitle={`${data.customers.length} registered`}>
        <button className="btn-primary" onClick={() => setForm({ ...blank })}>Add customer</button>
      </PageHead>
      <div className="card">
        <div className="toolbar"><input placeholder="Search name, email or phone" value={search} onChange={(e) => setSearch(e.target.value)} /></div>
        {rows.length === 0 ? <Empty>No customer matches your search.</Empty> : (
          <div className="table-wrap">
            <table>
              <thead><tr><th>ID</th><th>Name</th><th>Email</th><th>Phone</th><th>Login</th><th>Accounts</th><th /></tr></thead>
              <tbody>
                {rows.map((c) => (
                  <tr key={c.id}>
                    <td className="num">{c.id}</td>
                    <td><strong>{c.full_name}</strong><div className="small muted">{c.address}</div></td>
                    <td>{c.email}</td>
                    <td>{c.phone}</td>
                    <td>{c.username ? <Badge tone="ok">@{c.username}</Badge> : <Badge>none</Badge>}</td>
                    <td className="num">{c.account_count}</td>
                    <td><div className="actions">
                      <button className="btn-sm" onClick={() => view(c.id)}>Details</button>
                      <button className="btn-sm" onClick={() => setForm({ ...blank, ...c })}>Edit</button>
                      <button className="btn-sm btn-danger" onClick={() => setToDelete(c)}>Delete</button>
                    </div></td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>

      {form && (
        <Modal title={form.id ? 'Edit customer' : 'Add customer'} onClose={() => setForm(null)}>
          <form onSubmit={save}>
            <Field label="Full name"><input value={form.full_name} onChange={set('full_name')} required /></Field>
            <Field label="Email"><input type="email" value={form.email} onChange={set('email')} required /></Field>
            <div className="form-row">
              <Field label="Phone"><input value={form.phone || ''} onChange={set('phone')} /></Field>
              <Field label="Address"><input value={form.address || ''} onChange={set('address')} /></Field>
            </div>
            {!form.id && (
              <div className="form-row">
                <Field label="Username (optional)" hint="Fill both to give the customer a login."><input value={form.username} onChange={set('username')} /></Field>
                <Field label="Password"><input type="password" value={form.password} onChange={set('password')} /></Field>
              </div>
            )}
            <div className="modal-foot">
              <button type="button" onClick={() => setForm(null)}>Cancel</button>
              <button className="btn-primary" disabled={busy}>{form.id ? 'Save changes' : 'Add customer'}</button>
            </div>
          </form>
        </Modal>
      )}

      {toDelete && (
        <Confirm title="Delete customer" message={`Delete ${toDelete.full_name}? Customers that own bank accounts cannot be deleted.`}
          busy={busy} onConfirm={remove} onClose={() => setToDelete(null)} />
      )}

      {detail && (
        <Modal title={detail.full_name} onClose={() => setDetail(null)}>
          <p>{detail.email}{detail.phone && ` · ${detail.phone}`}</p>
          <p className="muted small">{detail.address || 'No address'}</p>
          <h3 style={{ margin: '16px 0 8px' }}>Accounts</h3>
          {detail.accounts.length === 0 ? <p className="muted">No accounts yet.</p> : detail.accounts.map((a) => (
            <div key={a.id} className="acct" style={{ marginBottom: 8 }}>
              <div><div className="no">{a.account_number}</div><div className="small muted" style={{ textTransform: 'capitalize' }}>{a.type} · {a.is_active ? 'active' : 'deactivated'}</div></div>
              <div className="bal num">{money(a.balance)}</div>
            </div>
          ))}
          <div className="modal-foot"><button onClick={() => setDetail(null)}>Close</button></div>
        </Modal>
      )}
    </>
  );
}
