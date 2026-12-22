import { useState } from 'react';
import { Link } from 'react-router-dom';
import { useApi } from '../hooks/useApi.js';
import { useToast } from '../hooks/useToast.jsx';
import { del } from '../services/api';
import { Badge, Empty, Loading, PageHead } from '../components/ui.jsx';
import { dateOnly, daysLabel } from '../components/format.js';

export default function Subscriptions() {
  const { data, error, reload } = useApi('/events/my/subscriptions');
  const toast = useToast();
  const [busy, setBusy] = useState(false);
  if (!data) return <Loading error={error} />;

  async function unsubscribe(e) {
    setBusy(true);
    try { await del(`/events/${e.id}/subscribe`); toast.success(`You unsubscribed from ${e.name}.`); reload(); } catch (err) { toast.error(err.message); } finally { setBusy(false); }
  }

  return (
    <>
      <PageHead title="My subscriptions" subtitle="You only receive notifications for these events." />
      <div className="card">
        {data.subscriptions.length === 0 ? (
          <Empty>You have not subscribed to any event. <Link to="/events">Browse available events</Link></Empty>
        ) : (
          <div className="table-wrap">
            <table>
              <thead><tr><th>Event</th><th>Starts</th><th>Reminders</th><th>Status</th><th /></tr></thead>
              <tbody>
                {data.subscriptions.map((e) => (
                  <tr key={e.id}>
                    <td><strong>{e.name}</strong><div className="small muted">Subscribed {e.subscribed_at.slice(0, 10)}</div></td>
                    <td>{dateOnly(e.start_date)}<div className="small muted">{daysLabel(e.start_date, e.status)}</div></td>
                    <td className="num">{e.notify_days.split(',').join(', ')} days before</td>
                    <td><Badge tone={e.status === 'upcoming' ? 'ok' : ''}>{e.status}</Badge></td>
                    <td><div className="actions"><button className="btn-sm" disabled={busy} onClick={() => unsubscribe(e)}>Unsubscribe</button></div></td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>
    </>
  );
}
