import { useState } from 'react';
import { useApi } from '../hooks/useApi.js';
import { useAuth } from '../hooks/useAuth.jsx';
import { Loading, PageHead } from '../components/ui.jsx';
import { TxTable } from './Dashboard.jsx';

export default function History() {
  const { isAdmin } = useAuth();
  const [f, setF] = useState({ type: '', status: '', account_id: '' });
  const qs = new URLSearchParams(Object.entries(f).filter(([, v]) => v)).toString();
  const tx = useApi(`/transactions${qs ? `?${qs}` : ''}`);
  const accounts = useApi('/accounts');
  const set = (k) => (e) => setF({ ...f, [k]: e.target.value });

  return (
    <>
      <PageHead title="Transaction history" subtitle={isAdmin ? 'All transactions in the bank' : 'Everything that moved in or out of your accounts'} />
      <div className="card">
        <div className="toolbar">
          <select value={f.type} onChange={set('type')} aria-label="Type"><option value="">All types</option><option value="deposit">Deposits</option><option value="withdrawal">Withdrawals</option><option value="transfer">Transfers</option></select>
          <select value={f.status} onChange={set('status')} aria-label="Status"><option value="">All statuses</option><option value="completed">Completed</option><option value="failed">Refused</option></select>
          <select value={f.account_id} onChange={set('account_id')} aria-label="Account">
            <option value="">All accounts</option>
            {(accounts.data?.accounts || []).map((a) => <option key={a.id} value={a.id}>{a.account_number}</option>)}
          </select>
        </div>
        {!tx.data ? <Loading error={tx.error} /> : <TxTable rows={tx.data.transactions} mine={isAdmin ? null : new Set((accounts.data?.accounts || []).map((a) => a.id))} />}
      </div>
    </>
  );
}
