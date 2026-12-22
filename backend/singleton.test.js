const { test, before, after } = require('node:test');
const assert = require('node:assert/strict');
const h = require('./helpers');
const DCM = require('../src/patterns/singleton/DatabaseConnectionManager');

before(h.start);
after(h.stop);

test('Singleton: constructor cannot be called directly', () => {
  assert.throws(() => new DCM(), /Singleton/);
  assert.throws(() => new DCM(Symbol('fake'), ':memory:'), /Singleton/);
});

test('Singleton: first initialization creates the instance, later calls reuse it', () => {
  const a = DCM.getInstance();
  const b = DCM.getInstance();
  assert.equal(a, b);
  assert.equal(a.getInfo().constructorCalls, 1);
});

test('Singleton: many users/requests share the same instance and database', async () => {
  const alice = await h.registerUser('alice');
  const bob = await h.registerUser('bob');
  const admin = await h.login('admin', 'Admin@123');

  const before = (await h.call('GET', '/system/singleton', { token: admin })).data;
  await h.call('GET', '/dashboard', { token: alice.token });
  await h.call('GET', '/dashboard', { token: bob.token });
  const after = (await h.call('GET', '/system/singleton', { token: admin })).data;

  assert.equal(after.instanceId, before.instanceId, 'same instance id');
  assert.equal(after.constructorCalls, 1, 'constructed exactly once');
  assert.ok(after.accessCount > before.accessCount, 'every request goes through the manager');

  // one central database: admin sees the users that two different clients created
  const users = (await h.call('GET', '/users', { token: admin })).data.users.map((u) => u.username);
  assert.ok(users.includes('alice') && users.includes('bob'));
});

test('Access control: unauthenticated and regular users cannot run admin operations', async () => {
  const carl = await h.registerUser('carl');
  assert.equal((await h.call('GET', '/users')).status, 401);
  for (const [m, p] of [['GET', '/users'], ['GET', '/customers'], ['POST', '/events'], ['POST', '/events/check'],
    ['GET', '/system/singleton'], ['DELETE', '/users/1'], ['PATCH', '/accounts/1/status']]) {
    const r = await h.call(m, p, { token: carl.token, body: {} });
    assert.equal(r.status, 403, `${m} ${p} must be forbidden for a regular user`);
  }
});

test('Auth: wrong password rejected, logout revokes the token, passwords are hashed', async () => {
  assert.equal((await h.call('POST', '/auth/login', { body: { username: 'admin', password: 'nope' } })).status, 401);
  const t = await h.login('admin', 'Admin@123');
  assert.equal((await h.call('GET', '/auth/me', { token: t })).status, 200);
  assert.equal((await h.call('POST', '/auth/logout', { token: t })).status, 200);
  assert.equal((await h.call('GET', '/auth/me', { token: t })).status, 401);
  const row = DCM.getInstance().prepare("SELECT password_hash FROM users WHERE username='admin'").get();
  assert.match(row.password_hash, /^\$2[aby]\$/);
});

test('Security: SQL injection strings are treated as plain data', async () => {
  const r = await h.call('POST', '/auth/login', { body: { username: "admin' OR '1'='1", password: "x' OR '1'='1" } });
  assert.equal(r.status, 401);
});
