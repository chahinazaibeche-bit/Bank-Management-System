import { useState } from 'react';
import { useApi } from '../hooks/useApi.js';
import { useToast } from '../hooks/useToast.jsx';
import { patch, post } from '../services/api';
import { notifyChanged } from '../components/Layout.jsx';
import { Badge, Empty, Loading, PageHead } from '../components/ui.jsx';
import { dateTime } from '../components/format.js';

const TONES = { reminder: 'warn', update: '', started: 'ok', cancelled: 'bad' };

export default function Notifications() {
  const { data, error, reload } = useApi('/notifications');
  const toast = useToast();
  const [filter, setFilter] = useState('all');
  if (!data) return <Loading error={error} />;

  async function read(n) {
    try { await patch(`/notifications/${n.id}/read`); reload(); notifyChanged(); } catch (err) { toast.error(err.message); }
  }
  async function readAll() {
    try { await post('/notifications/read-all'); toast.success('All notifications marked as read.'); reload(); notifyChanged(); } catch (err) { toast.error(err.message); }
  }

  const list = data.notifications.filter((n) => filter === 'all' || !n.is_read);
  return (
    <>
      <PageHead title="Notifications" subtitle={data.unread ? `${data.unread} unread` : 'You are all caught up.'}>
        <select value={filter} onChange={(e) => setFilter(e.target.value)} aria-label="Filter" style={{ width: 'auto' }}>
          <option value="all">All</option><option value="unread">Unread only</option>
        </select>
        <button onClick={readAll} disabled={!data.unread}>Mark all as read</button>
      </PageHead>
      {list.length === 0 ? <div className="card"><Empty>{filter === 'unread' ? 'No unread notification.' : 'No notification yet. Subscribe to an event to be reminded before it starts.'}</Empty></div> : (
        <div className="stack">
          {list.map((n) => (
            <div key={n.id} className={`notif ${n.is_read ? '' : 'unread'}`}>
              <div className="body">
                <div className="title">{n.title}</div>
                <p>{n.message}</p>
                <div className="small muted" style={{ marginTop: 4 }}>{dateTime(n.created_at)}</div>
              </div>
              <div style={{ display: 'grid', gap: 8, justifyItems: 'end' }}>
                <Badge tone={TONES[n.type]}>{n.type}</Badge>
                {!n.is_read && <button className="btn-sm" onClick={() => read(n)}>Mark as read</button>}
              </div>
            </div>
          ))}
        </div>
      )}
    </>
  );
}
