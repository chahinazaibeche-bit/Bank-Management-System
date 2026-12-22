import { Link } from 'react-router-dom';
import { useApi } from '../hooks/useApi.js';
import { useAuth } from '../hooks/useAuth.jsx';
import { Badge, Empty, Loading, PageHead, Stat } from '../components/ui.jsx';
import { dateTime, dateOnly, daysLabel, money } from '../components/format.js';

export function TxTable({ rows, mine }) {
  if (!rows.length) return <Empty>No transactions yet.</Empty>;
  return (
    <div className="table-wrap">
      <table>
        <thead><tr><th>Date</th><th>Type</th><th>Details</th><th className="right">Amount</th><th>Status</th></tr></thead>
        <tbody>
          {rows.map((t) => {
            let sign = '';
            if (mine) {
              const inbound = t.type === 'deposit' || (t.type === 'transfer' && mine.has(t.to_account_id) && !mine.has(t.from_account_id));
              sign = inbound ? '+' : '-';
              if (t.type === 'transfer' && mine.has(t.to_account_id) && mine.has(t.from_account_id)) sign = '';
            }
            const tone = sign === '+' ? 'credit-text' : sign === '-' ? 'debit-text' : '';
            return (
              <tr key={t.id}>
                <td className="small">{dateTime(t.created_at)}</td>
                <td style={{ textTransform: 'capitalize' }}>{t.type}</td>
                <td className="small">
                  {t.type === 'transfer' ? `${t.from_account_number} → ${t.to_account_number}` : t.from_account_number || t.to_account_number}
                  {t.description && <div className="muted">{t.description}</div>}
                </td>
                <td className={`right num ${t.status === 'failed' ? '' : tone}`}>{t.status === 'failed' ? <s>{money(t.amount)}</s> : `${sign}${money(t.amount)}`}</td>
                <td><Badge tone={t.status === 'completed' ? 'ok' : 'bad'}>{t.status}</Badge></td>
              </tr>
            );
          })}
        </tbody>
      </table>
    </div>
  );
}

function Singleton() {
  const { data } = useApi('/system/singleton');
  if (!data) return null;
  return (
    <div className="singleton">
      <h2>Database connection manager <span className="tag">Singleton</span></h2>
      <dl className="small">
        <dt>Instance id</dt><dd>{data.instanceId}</dd>
        <dt>Created at</dt><dd>{new Date(data.createdAt).toLocaleString()}</dd>
        <dt>Constructor calls</dt><dd>{data.constructorCalls} (always 1 per process)</dd>
        <dt>Accesses so far</dt><dd className="num">{data.accessCount}</dd>
        <dt>Process id</dt><dd>{data.pid}</dd>
      </dl>
      <p className="small" style={{ marginTop: 10, color: '#8DA2BC' }}>Every user and request reuses this one instance.</p>
    </div>
  );
}

function Upcoming({ events }) {
  if (!events.length) return <Empty>No upcoming events.</Empty>;
  return (
    <div className="stack">
      {events.map((e) => (
        <div key={e.id} style={{ display: 'flex', justifyContent: 'space-between', gap: 10, alignItems: 'center' }}>
          <div>
            <strong>{e.name}</strong>
            <div className="small muted">{dateOnly(e.start_date)} · {e.subscriber_count} subscriber{e.subscriber_count === 1 ? '' : 's'}</div>
          </div>
          <Badge tone={e.is_subscribed ? 'ok' : ''}>{e.is_subscribed ? 'Subscribed · ' : ''}{daysLabel(e.start_date, e.status)}</Badge>
        </div>
      ))}
    </div>
  );
}

export default function Dashboard() {
  const { user, isAdmin } = useAuth();
  const { data, error } = useApi('/dashboard');
  if (!data) return <Loading error={error} />;
  const { totals: t, notification_stats: n } = data;

  if (isAdmin) {
    return (
      <>
        <PageHead title="Dashboard" subtitle="Bank-wide overview" />
        <div className="stats six">
          <Stat label="Customers" value={t.customers} />
          <Stat label="Bank accounts" value={t.accounts} />
          <Stat label="Transactions" value={t.transactions} tone="amber" />
          <Stat label="Total deposited" value={money(t.deposited)} tone="credit" />
          <Stat label="Total withdrawn" value={money(t.withdrawn)} tone="debit" />
          <Stat label="Refused by payment service" value={t.failed_transactions} tone="debit" />
        </div>
        <div className="grid grid-2">
          <div className="card">
            <div className="card-head"><h2>Upcoming events</h2><Link to="/events">Manage</Link></div>
            <Upcoming events={data.upcoming_events} />
          </div>
          <div className="card">
            <h2 style={{ marginBottom: 12 }}>Notification statistics</h2>
            <div className="grid grid-3 small">
              <div><div className="muted">Sent</div><strong className="num" style={{ fontSize: '1.3rem' }}>{n.total}</strong></div>
              <div><div className="muted">Unread</div><strong className="num" style={{ fontSize: '1.3rem' }}>{n.unread}</strong></div>
              <div><div className="muted">Read</div><strong className="num" style={{ fontSize: '1.3rem' }}>{n.read}</strong></div>
            </div>
            <p className="small muted" style={{ marginTop: 10 }}>
              {n.reminders} reminders · {n.updates} updates · {n.started} start notices · {n.cancelled} cancellations
            </p>
          </div>
        </div>
        <div className="card" style={{ marginTop: 18 }}>
          <div className="card-head"><h2>Recent transactions</h2><Link to="/history">View all</Link></div>
          <TxTable rows={data.recent_transactions} />
        </div>
        <div style={{ marginTop: 18 }}><Singleton /></div>
      </>
    );
  }

  const mine = new Set(data.accounts.map((a) => a.id));
  return (
    <>
      <PageHead title={`Hello, ${user.full_name.split(' ')[0]}`} subtitle="Here is where your money stands today." />
      <div className="balance-hero">
        <div>
          <div className="sub">Total balance</div>
          <div className="big num">{money(t.balance)}</div>
        </div>
        <div className="sub">{t.accounts} account{t.accounts === 1 ? '' : 's'} · {t.transactions} transactions</div>
      </div>
      <div className="stats">
        <Stat label="Money in" value={money(t.deposited)} tone="credit" />
        <Stat label="Money out" value={money(t.withdrawn)} tone="debit" />
        <Stat label="Unread notifications" value={n.unread} tone="amber" />
        <Stat label="All notifications" value={n.total} />
      </div>
      <div className="grid grid-2">
        <div className="card">
          <div className="card-head"><h2>Your accounts</h2><Link to="/accounts">Open or manage</Link></div>
          {data.accounts.length === 0 && <Empty>You have no account yet. Open one from the Accounts page.</Empty>}
          <div className="stack">
            {data.accounts.map((a) => (
              <div key={a.id} className={`acct ${a.is_active ? '' : 'off'}`}>
                <div><div className="no">{a.account_number}</div><div className="small muted" style={{ textTransform: 'capitalize' }}>{a.type}{a.is_active ? '' : ' · deactivated'}</div></div>
                <div className="bal num">{money(a.balance)}</div>
              </div>
            ))}
          </div>
        </div>
        <div className="card">
          <div className="card-head"><h2>Upcoming events</h2><Link to="/events">Browse</Link></div>
          <Upcoming events={data.upcoming_events} />
        </div>
      </div>
      <div className="card" style={{ marginTop: 18 }}>
        <div className="card-head"><h2>Recent transactions</h2><Link to="/history">View all</Link></div>
        <TxTable rows={data.recent_transactions} mine={mine} />
      </div>
    </>
  );
}
