import { useState } from 'react';
import { useApi } from '../hooks/useApi.js';
import { useAuth } from '../hooks/useAuth.jsx';
import { useToast } from '../hooks/useToast.jsx';
import { post } from '../services/api';
import { Empty, Field, Loading, PageHead } from '../components/ui.jsx';
import { money } from '../components/format.js';

const KINDS = { deposit: 'Deposit', withdraw: 'Withdrawal', transfer: 'Transfer' };

export default function Transactions() {
  const { isAdmin } = useAuth();
  const toast = useToast();
  const { data, error, reload } = useApi('/accounts');
  const [kind, setKind] = useState('deposit');
  const [form, setForm] = useState({ account_id: '', to_account_number: '', amount: '', description: '' });
  const [receipt, setReceipt] = useState(null);
  const [busy, setBusy] = useState(false);

  if (!data) return <Loading error={error} />;
  const accounts = data.accounts.filter((a) => a.is_active);
  const set = (k) => (e) => setForm({ ...form, [k]: e.target.value });

  async function submit(e) {
    e.preventDefault();
    setBusy(true);
    setReceipt(null);
    const body = kind === 'transfer'
      ? { from_account_id: Number(form.account_id), to_account_number: form.to_account_number.trim(), amount: form.amount, description: form.description }
      : { account_id: Number(form.account_id), amount: form.amount, description: form.description };
    try {
      const r = await post(`/transactions/${kind}`, { ...body, amount: Number(form.amount) });
      setReceipt(r.transaction);
      toast.success(`${KINDS[kind]} completed.`);
      setForm({ ...form, amount: '', description: '', to_account_number: '' });
      reload();
    } catch (err) {
      if (err.data?.transaction) setReceipt(err.data.transaction);
      toast.error(err.message);
    } finally { setBusy(false); }
  }

  if (accounts.length === 0) {
    return (
      <>
        <PageHead title="New transaction" />
        <div className="card"><Empty>You need an active account first. Open one from the Accounts page.</Empty></div>
      </>
    );
  }

  const label = kind === 'transfer' ? 'From account' : kind === 'deposit' ? 'Deposit into' : 'Withdraw from';
  return (
    <>
      <PageHead title="New transaction" subtitle="Payments are processed through the payment service adapter." />
      <div className="card" style={{ maxWidth: 640 }}>
        <div className="tabs" role="tablist">
          {Object.entries(KINDS).map(([k, v]) => (
            <button key={k} role="tab" aria-selected={kind === k} className={kind === k ? 'on' : ''} onClick={() => { setKind(k); setReceipt(null); }}>{v}</button>
          ))}
        </div>
        <form onSubmit={submit}>
          <Field label={label}>
            <select value={form.account_id} onChange={set('account_id')} required>
              <option value="">Select an account…</option>
              {accounts.map((a) => (
                <option key={a.id} value={a.id}>
                  {a.account_number} · {isAdmin ? `${a.owner_name} · ` : ''}{a.type} · {money(a.balance)}
                </option>
              ))}
            </select>
          </Field>
          {kind === 'transfer' && (
            <Field label="Destination account number" hint="Any active account in the bank, e.g. ACC0123456789.">
              <input value={form.to_account_number} onChange={set('to_account_number')} placeholder="ACC…" required list={isAdmin ? 'all-accounts' : undefined} />
              {isAdmin && <datalist id="all-accounts">{accounts.map((a) => <option key={a.id} value={a.account_number}>{a.owner_name}</option>)}</datalist>}
            </Field>
          )}
          <div className="form-row">
            <Field label="Amount (USD)"><input type="number" step="0.01" min="0.01" value={form.amount} onChange={set('amount')} required /></Field>
            <Field label="Note (optional)"><input value={form.description} onChange={set('description')} maxLength={200} /></Field>
          </div>
          <button className="btn-primary" disabled={busy}>{busy ? 'Processing…' : `Confirm ${KINDS[kind].toLowerCase()}`}</button>
        </form>

        {receipt && (
          <div className={`receipt ${receipt.status === 'failed' ? 'failed' : ''}`} role="status">
            <strong>{receipt.status === 'completed' ? 'Transaction completed' : 'Transaction refused'}</strong>
            <dl>
              <dt>Reference</dt><dd>{receipt.reference}</dd>
              <dt>Type</dt><dd style={{ textTransform: 'capitalize' }}>{receipt.type}</dd>
              <dt>Amount</dt><dd className="num">{money(receipt.amount)}</dd>
              {receipt.gateway_ref && <><dt>Payment service ref.</dt><dd>{receipt.gateway_ref}</dd></>}
              {receipt.failure_reason && <><dt>Reason</dt><dd>{receipt.failure_reason}</dd></>}
            </dl>
          </div>
        )}
      </div>
    </>
  );
}
