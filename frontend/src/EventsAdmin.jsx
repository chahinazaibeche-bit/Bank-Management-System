import { useState } from 'react';
import { useApi } from '../hooks/useApi.js';
import { useToast } from '../hooks/useToast.jsx';
import { del, get, post, put } from '../services/api';
import { Badge, Confirm, Empty, Field, Loading, Modal, PageHead } from '../components/ui.jsx';
import { dateOnly, daysLabel } from '../components/format.js';

const blank = { name: '', description: '', start_date: '', notify_days: '7' };

export default function EventsAdmin() {
  const { data, error, reload } = useApi('/events');
  const toast = useToast();
  const [form, setForm] = useState(null);
  const [toDelete, setToDelete] = useState(null);
  const [subs, setSubs] = useState(null);
  const [asOf, setAsOf] = useState('');
  const [report, setReport] = useState(null);
  const [busy, setBusy] = useState(false);
  if (!data) return <Loading error={error} />;
  const set = (k) => (e) => setForm({ ...form, [k]: e.target.value });

  async function save(e) {
    e.preventDefault();
    setBusy(true);
    try {
      const body = { ...form, notify_days: String(form.notify_days).split(',').map((x) => x.trim()).filter(Boolean) };
      if (form.id) await put(`/events/${form.id}`, body); else await post('/events', body);
      toast.success(form.id ? 'Event updated. Subscribers were notified of the change.' : 'Event created.');
      setForm(null);
      reload();
    } catch (err) { toast.error(err.message); } finally { setBusy(false); }
  }

  async function remove() {
    setBusy(true);
    try { await del(`/events/${toDelete.id}`); toast.success('Event deleted. Subscribers were notified.'); reload(); } catch (err) { toast.error(err.message); } finally { setBusy(false); setToDelete(null); }
  }

  async function showSubs(ev) {
    try { setSubs({ event: ev, list: (await get(`/events/${ev.id}/subscribers`)).subscribers }); } catch (err) { toast.error(err.message); }
  }

  async function runCheck() {
    setBusy(true);
    try {
      const r = await post('/events/check', asOf ? { as_of: asOf } : {});
      setReport(r);
      const sent = r.report.reduce((s, x) => s + x.notified, 0);
      toast.success(`Check done: ${sent} notification${sent === 1 ? '' : 's'} sent.`);
      reload();
    } catch (err) { toast.error(err.message); } finally { setBusy(false); }
  }

  return (
    <>
      <PageHead title="Events" subtitle="Subscribers are notified automatically before an event starts.">
        <button className="btn-primary" onClick={() => setForm({ ...blank })}>Create event</button>
      </PageHead>

      <div className="card">
        {data.events.length === 0 ? <Empty>No event yet. Create one so customers can subscribe.</Empty> : (
          <div className="table-wrap">
            <table>
              <thead><tr><th>Event</th><th>Starts</th><th>Notify (days before)</th><th>Status</th><th className="right">Subscribers</th><th /></tr></thead>
              <tbody>
                {data.events.map((e) => (
                  <tr key={e.id}>
                    <td><strong>{e.name}</strong><div className="small muted" style={{ maxWidth: 340 }}>{e.description}</div></td>
                    <td>{dateOnly(e.start_date)}<div className="small muted">{daysLabel(e.start_date, e.status)}</div></td>
                    <td className="num">{e.notify_days.split(',').join(', ')}</td>
                    <td><Badge tone={e.status === 'upcoming' ? 'ok' : ''}>{e.status}</Badge></td>
                    <td className="right num">{e.subscriber_count}</td>
                    <td><div className="actions">
                      <button className="btn-sm" onClick={() => showSubs(e)}>Subscribers</button>
                      <button className="btn-sm" onClick={() => setForm({ ...e })}>Edit</button>
                      <button className="btn-sm btn-danger" onClick={() => setToDelete(e)}>Delete</button>
                    </div></td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>

      <div className="card" style={{ marginTop: 18 }}>
        <div className="card-head"><h2>Automatic notification check</h2></div>
        <p className="muted small" style={{ marginBottom: 12 }}>
          The server runs this check every hour. Run it now to see which subscribers would be notified; a date in the future simulates that day (useful for a demo).
        </p>
        <div className="toolbar">
          <input type="date" value={asOf} onChange={(e) => setAsOf(e.target.value)} aria-label="Simulate date" />
          <button onClick={runCheck} disabled={busy}>Run check now</button>
          {asOf && <button onClick={() => setAsOf('')}>Use today</button>}
        </div>
        {report && (
          <div className="table-wrap">
            <p className="small muted" style={{ marginBottom: 6 }}>Checked on {dateOnly(report.checked_on)} · {report.events_checked} upcoming event(s)</p>
            {report.report.length === 0 ? <Empty>No upcoming events to check.</Empty> : (
              <table>
                <thead><tr><th>Event</th><th>Days until</th><th>Action</th><th className="right">Subscribers</th><th className="right">Notified</th><th className="right">Already sent</th></tr></thead>
                <tbody>{report.report.map((r) => (
                  <tr key={r.event_id}><td>{r.name}</td><td className="num">{r.days_until}</td><td>{r.action === 'none' ? 'Nothing due' : r.action}</td><td className="right num">{r.subscribers}</td><td className="right num">{r.notified}</td><td className="right num">{r.duplicates_skipped}</td></tr>
                ))}</tbody>
              </table>
            )}
          </div>
        )}
      </div>

      {form && (
        <Modal title={form.id ? 'Edit event' : 'Create event'} onClose={() => setForm(null)}>
          <form onSubmit={save}>
            <Field label="Event name"><input value={form.name} onChange={set('name')} maxLength={100} required /></Field>
            <Field label="Description"><textarea rows={3} value={form.description || ''} onChange={set('description')} maxLength={500} /></Field>
            <div className="form-row">
              <Field label="Start date"><input type="date" value={form.start_date} onChange={set('start_date')} required /></Field>
              <Field label="Notify days before" hint="Comma separated, e.g. 7,3"><input value={form.notify_days} onChange={set('notify_days')} required /></Field>
            </div>
            {form.id && <p className="small muted">Changing the name, description or date notifies the current subscribers.</p>}
            <div className="modal-foot"><button type="button" onClick={() => setForm(null)}>Cancel</button><button className="btn-primary" disabled={busy}>{form.id ? 'Save changes' : 'Create event'}</button></div>
          </form>
        </Modal>
      )}

      {toDelete && <Confirm title="Delete event" message={`Delete “${toDelete.name}”? Its ${toDelete.subscriber_count} subscriber(s) will be notified.`} busy={busy} onConfirm={remove} onClose={() => setToDelete(null)} />}

      {subs && (
        <Modal title={`Subscribers · ${subs.event.name}`} onClose={() => setSubs(null)}>
          {subs.list.length === 0 ? <Empty>Nobody has subscribed yet.</Empty> : (
            <table><thead><tr><th>User</th><th>Email</th><th>Since</th></tr></thead>
              <tbody>{subs.list.map((s) => <tr key={s.id}><td><strong>{s.full_name}</strong><div className="small muted">@{s.username}</div></td><td>{s.email}</td><td className="small">{s.subscribed_at.slice(0, 10)}</td></tr>)}</tbody></table>
          )}
          <div className="modal-foot"><button onClick={() => setSubs(null)}>Close</button></div>
        </Modal>
      )}
    </>
  );
}
