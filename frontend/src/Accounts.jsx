import { useState } from 'react';
import { useApi } from '../hooks/useApi.js';
import { useAuth } from '../hooks/useAuth.jsx';
import { useToast } from '../hooks/useToast.jsx';
import { patch, post } from '../services/api';
import { Badge, Empty, Field, Loading, Modal, PageHead } from '../components/ui.jsx';
import { money } from '../components/format.js';

export default function Accounts() {
  const { isAdmin } = useAuth();
  const toast = useToast();
  const { data, error, reload } = useApi('/accounts');
  const customers = useApi(isAdmin ? '/customers' : '/dashboard');
  const [form, setForm] = useState(null);
  const [busy, setBusy] = useState(false);
  if (!data) return <Loading error={error} />;

  async function create(e) {
    e.preventDefault();
    setBusy(true);
    try {
      await post('/accounts', form);
      toast.success('Account opened.');
      setForm(null);
      reload();
    } catch (err) { toast.error(err.message); } finally { setBusy(false); }
  }

  async function toggle(a) {
    try {
      await patch(`/accounts/${a.id}/status`, { is_active: !a.is_active });
      toast.success(a.is_active ? 'Account deactivated.' : 'Account activated.');
      reload();
    } catch (err) { toast.error(err.message); }
  }

  const open = () => setForm({ type: 'current', customer_id: '' });

  return (
    <>
      <PageHead title="Accounts" subtitle={isAdmin ? `${data.accounts.length} accounts in the bank` : 'Your savings and current accounts'}>
        <button className="btn-primary" onClick={open}>{isAdmin ? 'Create account' : 'Open an account'}</button>
      </PageHead>

      {data.accounts.length === 0 ? <div className="card"><Empty>No account yet. Use “{isAdmin ? 'Create account' : 'Open an account'}” to add the first one.</Empty></div> : isAdmin ? (
        <div className="card table-wrap">
          <table>
            <thead><tr><th>Account</th><th>Owner</th><th>Type</th><th className="right">Balance</th><th>Status</th><th /></tr></thead>
            <tbody>
              {data.accounts.map((a) => (
                <tr key={a.id}>
                  <td><strong>{a.account_number}</strong></td>
                  <td>{a.owner_name}</td>
                  <td style={{ textTransform: 'capitalize' }}>{a.type}</td>
                  <td className="right num">{money(a.balance)}</td>
                  <td><Badge tone={a.is_active ? 'ok' : 'bad'}>{a.is_active ? 'active' : 'deactivated'}</Badge></td>
                  <td><div className="actions"><button className="btn-sm" onClick={() => toggle(a)}>{a.is_active ? 'Deactivate' : 'Activate'}</button></div></td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      ) : (
        <div className="stack">
          {data.accounts.map((a) => (
            <div key={a.id} className={`acct ${a.is_active ? '' : 'off'}`}>
              <div>
                <div className="no">{a.account_number}</div>
                <div className="small muted" style={{ textTransform: 'capitalize' }}>{a.type} account{a.is_active ? '' : ' · deactivated'}</div>
              </div>
              <div className="bal num">{money(a.balance)}</div>
            </div>
          ))}
        </div>
      )}

      {form && (
        <Modal title={isAdmin ? 'Create account' : 'Open an account'} onClose={() => setForm(null)}>
          <form onSubmit={create}>
            {isAdmin && (
              <Field label="Customer">
                <select value={form.customer_id} onChange={(e) => setForm({ ...form, customer_id: e.target.value })} required>
                  <option value="">Select a customer…</option>
                  {(customers.data?.customers || []).map((c) => <option key={c.id} value={c.id}>{c.full_name} ({c.email})</option>)}
                </select>
              </Field>
            )}
            <Field label="Account type">
              <select value={form.type} onChange={(e) => setForm({ ...form, type: e.target.value })}>
                <option value="current">Current account</option>
                <option value="savings">Savings account</option>
              </select>
            </Field>
            <div className="modal-foot">
              <button type="button" onClick={() => setForm(null)}>Cancel</button>
              <button className="btn-primary" disabled={busy}>{isAdmin ? 'Create account' : 'Open account'}</button>
            </div>
          </form>
        </Modal>
      )}
    </>
  );
}
