const { test, before, after } = require('node:test');
const assert = require('node:assert/strict');
const h = require('./helpers');
const { eventService } = require('../src/container');
const EventSubject = require('../src/patterns/observer/EventSubject');
const UserObserver = require('../src/patterns/observer/UserObserver');
const Observer = require('../src/patterns/observer/Observer');
const { toDateString } = require('../src/utils/validators');

const inDays = (n) => { const d = new Date(); d.setDate(d.getDate() + n); return toDateString(d); };
let admin; let u1; let u2; let u3; let ramadan; let sale;

before(async () => {
  await h.start();
  admin = await h.login('admin', 'Admin@123');
  [u1, u2, u3] = [await h.registerUser('usr1'), await h.registerUser('usr2'), await h.registerUser('usr3')];
});
after(h.stop);

const notifs = async (u) => (await h.call('GET', '/notifications', { token: u.token })).data;

test('Observer classes: UserObserver is an Observer, subject keeps its own list', () => {
  const stub = { create: () => true };
  const o = new UserObserver(1, stub);
  assert.ok(o instanceof Observer);
  const s = new EventSubject({ id: 1, name: 'X', start_date: '2030-01-01' });
  s.attach(o); s.attach(o);
  assert.equal(s.getObservers().length, 1);
  assert.equal(s.detach(1), true);
  assert.equal(s.getObservers().length, 0);
});

test('Admin creates events (validation included); users cannot', async () => {
  assert.equal((await h.call('POST', '/events', { token: u1.token, body: { name: 'Hack', start_date: inDays(10) } })).status, 403);
  assert.equal((await h.call('POST', '/events', { token: admin, body: { name: '', start_date: inDays(10) } })).status, 400);
  assert.equal((await h.call('POST', '/events', { token: admin, body: { name: 'Bad', start_date: '2026-13-40' } })).status, 400);
  const r = await h.call('POST', '/events', { token: admin, body: { name: 'Ramadan', description: 'Holy month', start_date: inDays(7), notify_days: '7,3' } });
  assert.equal(r.status, 201);
  ramadan = r.data.event;
  sale = (await h.call('POST', '/events', { token: admin, body: { name: 'Summer Sale', start_date: inDays(30), notify_days: [7] } })).data.event;
  assert.equal(ramadan.notify_days, '7,3');
});

test('Users browse, subscribe, cannot subscribe twice, and unsubscribe', async () => {
  const list = (await h.call('GET', '/events', { token: u1.token })).data.events;
  assert.equal(list.length, 2);
  assert.equal((await h.call('POST', `/events/${ramadan.id}/subscribe`, { token: u1.token })).status, 201);
  assert.equal((await h.call('POST', `/events/${ramadan.id}/subscribe`, { token: u1.token })).status, 409);
  assert.equal((await h.call('POST', `/events/${ramadan.id}/subscribe`, { token: u2.token })).status, 201);
  assert.equal((await h.call('POST', `/events/${sale.id}/subscribe`, { token: u3.token })).status, 201);

  // u2 changes mind
  const un = await h.call('DELETE', `/events/${ramadan.id}/subscribe`, { token: u2.token });
  assert.equal(un.status, 200);
  assert.equal(un.data.event.is_subscribed, false);
  assert.equal((await h.call('DELETE', `/events/${ramadan.id}/subscribe`, { token: u2.token })).status, 404);

  const subs = (await h.call('GET', `/events/${ramadan.id}/subscribers`, { token: admin })).data.subscribers;
  assert.deepEqual(subs.map((s) => s.username), ['usr1']);
  assert.equal((await h.call('GET', '/events/my/subscriptions', { token: u1.token })).data.subscriptions.length, 1);
});

test('7-day threshold: ONLY subscribers of Ramadan are notified; nobody else', async () => {
  const run = (await h.call('POST', '/events/check', { token: admin, body: {} })).data;
  const r = run.report.find((x) => x.event_id === ramadan.id);
  assert.equal(r.days_until, 7);
  assert.equal(r.notified, 1);
  assert.equal(run.report.find((x) => x.event_id === sale.id).action, 'none', 'sale is 30 days away');

  const n1 = await notifs(u1);
  assert.equal(n1.notifications.length, 1);
  assert.equal(n1.notifications[0].type, 'reminder');
  assert.match(n1.notifications[0].title, /Ramadan starts in 7 days/);
  assert.equal(n1.notifications[0].event_id, ramadan.id);
  assert.equal((await notifs(u2)).notifications.length, 0, 'unsubscribed user gets nothing');
  assert.equal((await notifs(u3)).notifications.length, 0, 'subscriber of another event gets nothing');
});

test('Duplicate scheduled notifications are prevented', async () => {
  await h.call('POST', '/events/check', { token: admin, body: {} });
  await h.call('POST', '/events/check', { token: admin, body: {} });
  assert.equal((await notifs(u1)).notifications.length, 1);
});

test('Second threshold (3 days) fires once when the date approaches; simulated date', async () => {
  const run = (await h.call('POST', '/events/check', { token: admin, body: { as_of: inDays(4) } })).data;
  assert.equal(run.report.find((x) => x.event_id === ramadan.id).days_until, 3);
  const types = (await notifs(u1)).notifications.map((n) => n.title);
  assert.equal(types.length, 2);
  assert.ok(types.some((t) => /in 3 days/.test(t)));
  await h.call('POST', '/events/check', { token: admin, body: { as_of: inDays(4) } });
  assert.equal((await notifs(u1)).notifications.length, 2);
});

test('Start date reached: status becomes started and subscribers are told once', async () => {
  const run = (await h.call('POST', '/events/check', { token: admin, body: { as_of: inDays(7) } })).data;
  assert.equal(run.report.find((x) => x.event_id === ramadan.id).action, 'started');
  assert.equal((await h.call('GET', `/events/${ramadan.id}`, { token: u1.token })).data.event.status, 'started');
  assert.equal((await notifs(u1)).notifications.filter((n) => n.type === 'started').length, 1);
  await h.call('POST', '/events/check', { token: admin, body: { as_of: inDays(8) } });
  assert.equal((await notifs(u1)).notifications.filter((n) => n.type === 'started').length, 1);
  assert.equal((await h.call('POST', `/events/${ramadan.id}/subscribe`, { token: u2.token })).status, 409, 'cannot subscribe to a started event');
});

test('Event update notifies only that event subscribers', async () => {
  const before3 = (await notifs(u3)).notifications.length;
  const r = await h.call('PUT', `/events/${sale.id}`, { token: admin, body: { start_date: inDays(40) } });
  assert.equal(r.status, 200);
  const n3 = (await notifs(u3)).notifications;
  assert.equal(n3.length, before3 + 1);
  assert.equal(n3[0].type, 'update');
  assert.match(n3[0].message, /moved from/);
  assert.equal((await notifs(u2)).notifications.length, 0);
});

test('Notifications are persisted, owned by the user, and can be marked as read', async () => {
  const { notifications, unread } = await notifs(u1);
  assert.equal(unread, notifications.length);
  const id = notifications[0].id;
  assert.equal((await h.call('PATCH', `/notifications/${id}/read`, { token: u2.token })).status, 404, "cannot touch someone else's notification");
  const r = await h.call('PATCH', `/notifications/${id}/read`, { token: u1.token });
  assert.equal(r.data.unread, unread - 1);
  await h.call('POST', '/notifications/read-all', { token: u1.token });
  assert.equal((await notifs(u1)).unread, 0);
  // persisted in the database, linked to the event
  const row = require('../src/patterns/singleton/DatabaseConnectionManager').getInstance()
    .prepare('SELECT COUNT(*) n FROM notifications WHERE event_id = ?').get(ramadan.id).n;
  assert.ok(row >= 3);
});

test('Subscriptions survive a restart: subjects are rebuilt from the database', async () => {
  eventService.subjects.clear(); // simulates a fresh process
  const subject = eventService.getSubject(sale.id);
  assert.deepEqual(subject.getObservers().map((o) => o.userId), [u3.user.id]);
});

test('Deleting an event notifies its subscribers and keeps their notification', async () => {
  assert.equal((await h.call('DELETE', `/events/${sale.id}`, { token: admin })).status, 200);
  const n3 = (await notifs(u3)).notifications;
  assert.equal(n3[0].type, 'cancelled');
  assert.equal(n3[0].event_id, null);
});
