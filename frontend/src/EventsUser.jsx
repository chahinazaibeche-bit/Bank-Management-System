import { useState } from 'react';
import { useApi } from '../hooks/useApi.js';
import { useToast } from '../hooks/useToast.jsx';
import { del, post } from '../services/api';
import { Badge, Empty, Loading, PageHead } from '../components/ui.jsx';
import { dateOnly, daysLabel } from '../components/format.js';

export function EventCard({ e, onToggle, busy }) {
  const days = e.notify_days.split(',');
  return (
    <article className={`event-card ${e.is_subscribed ? 'sub' : ''}`}>
      <div className="when">
        <h3>{e.name}</h3>
        <Badge tone={e.status === 'upcoming' ? 'ok' : ''}>{daysLabel(e.start_date, e.status)}</Badge>
      </div>
      <p className="muted">{e.description || 'No description.'}</p>
      <p className="small">Starts <strong>{dateOnly(e.start_date)}</strong>. You are reminded {days.map((d) => `${d} day${d === '1' ? '' : 's'}`).join(' and ')} before.</p>
      <div className="foot">
        <span className="small muted">{e.subscriber_count} subscriber{e.subscriber_count === 1 ? '' : 's'}</span>
        {e.is_subscribed
          ? <button onClick={() => onToggle(e)} disabled={busy}>Unsubscribe</button>
          : <button className="btn-primary" onClick={() => onToggle(e)} disabled={busy || e.status !== 'upcoming'}>{e.status === 'upcoming' ? 'Subscribe' : 'Started'}</button>}
      </div>
    </article>
  );
}

export default function EventsUser() {
  const { data, error, reload } = useApi('/events');
  const toast = useToast();
  const [busy, setBusy] = useState(false);
  const [filter, setFilter] = useState('all');
  if (!data) return <Loading error={error} />;

  async function toggle(e) {
    setBusy(true);
    try {
      if (e.is_subscribed) { await del(`/events/${e.id}/subscribe`); toast.success(`You unsubscribed from ${e.name}.`); }
      else { await post(`/events/${e.id}/subscribe`); toast.success(`Subscribed. You will be notified before ${e.name} starts.`); }
      reload();
    } catch (err) { toast.error(err.message); } finally { setBusy(false); }
  }

  const list = data.events.filter((e) => (filter === 'all' ? true : filter === 'mine' ? e.is_subscribed : e.status === 'upcoming'));
  return (
    <>
      <PageHead title="Available events" subtitle="Subscribe to the events you care about. Only subscribers are notified.">
        <select value={filter} onChange={(e) => setFilter(e.target.value)} aria-label="Filter events" style={{ width: 'auto' }}>
          <option value="all">All events</option><option value="upcoming">Upcoming</option><option value="mine">Subscribed</option>
        </select>
      </PageHead>
      {list.length === 0 ? <div className="card"><Empty>No event to show here.</Empty></div> : (
        <div className="grid" style={{ gridTemplateColumns: 'repeat(auto-fill, minmax(280px, 1fr))' }}>
          {list.map((e) => <EventCard key={e.id} e={e} onToggle={toggle} busy={busy} />)}
        </div>
      )}
    </>
  );
}
