const { test, before, after } = require('node:test');
const assert = require('node:assert/strict');
const h = require('./helpers');
const PaymentAdapter = require('../src/patterns/adapter/PaymentAdapter');
const PaymentGateway = require('../src/patterns/adapter/PaymentGateway');
const LegacyBankSwitch = require('../src/patterns/adapter/LegacyBankSwitch');
const BankService = require('../src/services/BankService');

before(h.start);
after(h.stop);

test('Adapter: is a PaymentGateway and translates request to the legacy format', () => {
  const adapter = new PaymentAdapter();
  assert.ok(adapter instanceof PaymentGateway);
  const legacy = adapter.toLegacyMessage({
    type: 'transfer', fromAccountNumber: 'ACC1', toAccountNumber: 'ACC2', amount: 12.5,
    currency: 'USD', reference: 'TX-1', description: 'rent',
  });
  assert.deepEqual(legacy, { OP_CODE: 'TRF', SRC_ACCT: 'ACC1', DST_ACCT: 'ACC2', AMT_MINOR: 1250, CCY: 'USD', REF_NO: 'TX-1', MEMO: 'rent' });
});

test('Adapter: translates legacy responses (approved and declined)', () => {
  const adapter = new PaymentAdapter();
  const ok = adapter.fromLegacyResponse({ RESP_CODE: '00', RESP_TEXT: 'APPROVED', AUTH_ID: 'AUTH-1' });
  assert.deepEqual([ok.success, ok.gatewayReference], [true, 'AUTH-1']);
  const ko = adapter.fromLegacyResponse({ RESP_CODE: '61', RESP_TEXT: 'EXCEEDS SINGLE OPERATION LIMIT', AUTH_ID: null });
  assert.equal(ko.success, false);
  assert.match(ko.message, /61/);
});

test('Adapter: BankService only talks to the injected gateway (spy)', async () => {
  const calls = [];
  const spy = { process: (r) => { calls.push(r); return { success: true, code: '00', message: 'ok', gatewayReference: 'SPY-1' }; } };
  const bank = new BankService(spy);

  const u = await h.registerUser('spy');
  const AccountModel = require('../src/models/AccountModel');
  const CustomerModel = require('../src/models/CustomerModel');
  const c = CustomerModel.findByUserId(u.user.id);
  const accId = AccountModel.create({ customerId: c.id, type: 'current', balance: 0 });
  const tx = bank.deposit({ id: u.user.id, role: 'user' }, { account_id: accId, amount: 40 });

  assert.equal(calls.length, 1, 'the gateway was used');
  assert.equal(calls[0].type, 'deposit');
  assert.equal(tx.gateway_ref, 'SPY-1');
});

test('Adapter in the real workflow: transfer succeeds through the adapter', async () => {
  const a = await h.registerUser('sender');
  const b = await h.registerUser('receiver');
  const admin = await h.login('admin', 'Admin@123');
  const accA = (await h.call('POST', '/accounts', { token: a.token, body: { type: 'current' } })).data.account;
  const accB = (await h.call('POST', '/accounts', { token: b.token, body: { type: 'savings' } })).data.account;
  await h.call('POST', '/transactions/deposit', { token: a.token, body: { account_id: accA.id, amount: 500 } });

  const r = await h.call('POST', '/transactions/transfer', {
    token: a.token, body: { from_account_id: accA.id, to_account_number: accB.account_number, amount: 120.25 },
  });
  assert.equal(r.status, 201);
  assert.equal(r.data.transaction.status, 'completed');
  assert.match(r.data.transaction.gateway_ref, /^AUTH-/, 'reference comes from the legacy switch via the adapter');

  const after = (await h.call('GET', '/accounts', { token: admin })).data.accounts;
  assert.equal(after.find((x) => x.id === accA.id).balance, 379.75);
  assert.equal(after.find((x) => x.id === accB.id).balance, 120.25);
});

test('Adapter: a refused operation is stored as failed and does not move money', async () => {
  const u = await h.registerUser('rich');
  const acc = (await h.call('POST', '/accounts', { token: u.token, body: { type: 'current' } })).data.account;
  const dep = await h.call('POST', '/transactions/deposit', { token: u.token, body: { account_id: acc.id, amount: 20000 } });
  assert.equal(dep.status, 422);
  assert.equal(dep.data.transaction.status, 'failed');
  assert.match(dep.data.error, /limit/i);

  const accounts = (await h.call('GET', '/accounts', { token: u.token })).data.accounts;
  assert.equal(accounts[0].balance, 0);
  const history = (await h.call('GET', '/transactions', { token: u.token })).data.transactions;
  assert.equal(history[0].status, 'failed');
});

test('Adapter: legacy switch is never imported by the banking service', () => {
  const src = require('fs').readFileSync(require.resolve('../src/services/BankService'), 'utf8');
  assert.ok(!/LegacyBankSwitch/.test(src));
  assert.ok(LegacyBankSwitch);
});
