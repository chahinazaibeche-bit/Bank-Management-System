const { test, before, after } = require('node:test');
const assert = require('node:assert/strict');
const h = require('./helpers');

let admin; let alice; let bob; let accA; let accB;
before(async () => {
  await h.start();
  admin = await h.login('admin', 'Admin@123');
  alice = await h.registerUser('alice');
  bob = await h.registerUser('bob');
});
after(h.stop);

test('Customers: admin creates, lists, updates, views and deletes', async () => {
  const c = await h.call('POST', '/customers', { token: admin, body: { full_name: 'Zed Zed', email: 'zed@t.io', phone: '123', address: 'Somewhere' } });
  assert.equal(c.status, 201);
  const id = c.data.customer.id;
  assert.equal((await h.call('POST', '/customers', { token: admin, body: { full_name: 'Dup', email: 'zed@t.io' } })).status, 409);
  assert.equal((await h.call('PUT', `/customers/${id}`, { token: admin, body: { phone: '999' } })).data.customer.phone, '999');
  assert.equal((await h.call('GET', `/customers/${id}`, { token: admin })).data.customer.full_name, 'Zed Zed');
  assert.ok((await h.call('GET', '/customers', { token: admin })).data.customers.length >= 3);
  assert.equal((await h.call('DELETE', `/customers/${id}`, { token: admin })).status, 200);
  assert.equal((await h.call('GET', `/customers/${id}`, { token: admin })).status, 404);
});

test('Accounts: admin creates for a customer, user opens own, owner isolation', async () => {
  const cust = (await h.call('GET', '/auth/me', { token: alice.token })).data.user.customer;
  const r = await h.call('POST', '/accounts', { token: admin, body: { customer_id: cust.id, type: 'savings' } });
  assert.equal(r.status, 201);
  accA = r.data.account;
  accB = (await h.call('POST', '/accounts', { token: bob.token, body: { type: 'current' } })).data.account;
  assert.equal((await h.call('POST', '/accounts', { token: admin, body: { customer_id: cust.id, type: 'gold' } })).status, 400);
  // alice cannot see bob's account
  assert.equal((await h.call('GET', `/accounts/${accB.id}`, { token: alice.token })).status, 403);
  assert.equal((await h.call('GET', '/accounts', { token: alice.token })).data.accounts.length, 1);
});

test('Deposit: positive amounts only, owner only', async () => {
  assert.equal((await h.call('POST', '/transactions/deposit', { token: alice.token, body: { account_id: accA.id, amount: -5 } })).status, 400);
  assert.equal((await h.call('POST', '/transactions/deposit', { token: alice.token, body: { account_id: accA.id, amount: 0 } })).status, 400);
  assert.equal((await h.call('POST', '/transactions/deposit', { token: alice.token, body: { account_id: accA.id, amount: 'abc' } })).status, 400);
  assert.equal((await h.call('POST', '/transactions/deposit', { token: bob.token, body: { account_id: accA.id, amount: 10 } })).status, 403);
  const r = await h.call('POST', '/transactions/deposit', { token: alice.token, body: { account_id: accA.id, amount: 1000 } });
  assert.equal(r.status, 201);
  assert.equal((await h.call('GET', `/accounts/${accA.id}`, { token: alice.token })).data.account.balance, 1000);
});

test('Withdrawal: cannot exceed the balance', async () => {
  const bad = await h.call('POST', '/transactions/withdraw', { token: alice.token, body: { account_id: accA.id, amount: 1000.01 } });
  assert.equal(bad.status, 422);
  assert.match(bad.data.error, /Insufficient/);
  const ok = await h.call('POST', '/transactions/withdraw', { token: alice.token, body: { account_id: accA.id, amount: 250.5 } });
  assert.equal(ok.status, 201);
  assert.equal((await h.call('GET', `/accounts/${accA.id}`, { token: alice.token })).data.account.balance, 749.5);
});

test('Transfer: validations, atomicity and balances', async () => {
  const T = (body, token = alice.token) => h.call('POST', '/transactions/transfer', { token, body });
  assert.equal((await T({ from_account_id: accA.id, to_account_number: 'ACC0000000000', amount: 10 })).status, 404);
  assert.equal((await T({ from_account_id: accA.id, to_account_number: accA.account_number, amount: 10 })).status, 400);
  assert.equal((await T({ from_account_id: accA.id, to_account_number: accB.account_number, amount: 5000 })).status, 422);
  assert.equal((await T({ from_account_id: accB.id, to_account_number: accA.account_number, amount: 1 })).status, 403, "cannot spend from someone else's account");

  const ok = await T({ from_account_id: accA.id, to_account_number: accB.account_number, amount: 200, description: 'gift' });
  assert.equal(ok.status, 201);
  const bal = async (id) => (await h.call('GET', `/accounts/${id}`, { token: admin })).data.account.balance;
  assert.equal(await bal(accA.id), 549.5);
  assert.equal(await bal(accB.id), 200);

  // deactivated destination -> refused, nothing moves
  await h.call('PATCH', `/accounts/${accB.id}/status`, { token: admin, body: { is_active: false } });
  assert.equal((await T({ from_account_id: accA.id, to_account_number: accB.account_number, amount: 1 })).status, 409);
  assert.equal(await bal(accA.id), 549.5);
  await h.call('PATCH', `/accounts/${accB.id}/status`, { token: admin, body: { is_active: true } });
});

test('Concurrency: parallel withdrawals never overdraw the account', async () => {
  const before = (await h.call('GET', `/accounts/${accA.id}`, { token: alice.token })).data.account.balance; // 549.5
  const results = await Promise.all(Array.from({ length: 10 }, () =>
    h.call('POST', '/transactions/withdraw', { token: alice.token, body: { account_id: accA.id, amount: 100 } })));
  const ok = results.filter((r) => r.status === 201).length;
  assert.equal(ok, 5);
  const after = (await h.call('GET', `/accounts/${accA.id}`, { token: alice.token })).data.account.balance;
  assert.equal(after, before - 500);
  assert.ok(after >= 0);
});

test('History + balance consistency: ledger sums match balances; users only see their own', async () => {
  const aliceTx = (await h.call('GET', '/transactions', { token: alice.token })).data.transactions;
  const bobTx = (await h.call('GET', '/transactions', { token: bob.token })).data.transactions;
  assert.ok(aliceTx.length > bobTx.length);
  assert.ok(bobTx.every((t) => t.to_account_id === accB.id || t.from_account_id === accB.id));

  const all = (await h.call('GET', '/transactions?limit=1000', { token: admin })).data.transactions.filter((t) => t.status === 'completed');
  const accounts = (await h.call('GET', '/accounts', { token: admin })).data.accounts;
  for (const a of accounts) {
    const ledger = all.reduce((s, t) => s + (t.to_account_id === a.id ? t.amount : 0) - (t.from_account_id === a.id ? t.amount : 0), 0);
    assert.equal(Math.round(ledger * 100) / 100, a.balance, `ledger = balance for ${a.account_number}`);
  }
});

test('Dashboard: admin totals and user view differ by role', async () => {
  const a = (await h.call('GET', '/dashboard', { token: admin })).data;
  const u = (await h.call('GET', '/dashboard', { token: alice.token })).data;
  assert.equal(a.role, 'admin');
  assert.ok(a.totals.customers >= 2 && a.totals.deposited >= 1000);
  assert.equal(u.role, 'user');
  assert.equal(u.totals.accounts, 1);
});

test('Profile: update and change password', async () => {
  const r = await h.call('PUT', '/auth/profile', { token: alice.token, body: { full_name: 'Alice Renamed', phone: '0102' } });
  assert.equal(r.data.user.customer.phone, '0102');
  assert.equal((await h.call('PUT', '/auth/password', { token: alice.token, body: { current_password: 'bad', new_password: 'Newpass1!' } })).status, 400);
  assert.equal((await h.call('PUT', '/auth/password', { token: alice.token, body: { current_password: 'Passw0rd!', new_password: 'Newpass1!' } })).status, 200);
  await h.login('alice', 'Newpass1!');
});
