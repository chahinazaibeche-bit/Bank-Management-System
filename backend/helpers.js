process.env.DB_PATH = ':memory:';
process.env.BCRYPT_ROUNDS = '4';
process.env.JWT_SECRET = 'test-secret';

const DatabaseConnectionManager = require('../src/patterns/singleton/DatabaseConnectionManager');
const { createApp } = require('../src/app');
const AuthService = require('../src/services/AuthService');
const UserModel = require('../src/models/UserModel');
const limiter = require('../src/middleware/loginLimiter');

let server;
let base;

async function start() {
  DatabaseConnectionManager.getInstance();
  UserModel.create({ username: 'admin', passwordHash: AuthService.hash('Admin@123'), role: 'admin', fullName: 'Admin', email: 'admin@t.io' });
  await new Promise((resolve) => { server = createApp().listen(0, resolve); });
  base = `http://127.0.0.1:${server.address().port}/api`;
}

function stop() {
  server.close();
  DatabaseConnectionManager._resetForTests();
}

async function call(method, path, { token, body } = {}) {
  const res = await fetch(base + path, {
    method,
    headers: { 'Content-Type': 'application/json', ...(token ? { Authorization: `Bearer ${token}` } : {}) },
    body: body && method !== 'GET' ? JSON.stringify(body) : undefined,
  });
  let data = null;
  try { data = await res.json(); } catch { /* empty */ }
  return { status: res.status, data };
}

async function login(username, password) {
  const r = await call('POST', '/auth/login', { body: { username, password } });
  if (r.status !== 200) throw new Error(`login failed for ${username}: ${JSON.stringify(r.data)}`);
  return r.data.token;
}

/** Registers a user through the public API and returns { token, user }. */
async function registerUser(username, extra = {}) {
  const r = await call('POST', '/auth/register', {
    body: { username, password: 'Passw0rd!', full_name: `${username} Test`, email: `${username}@t.io`, ...extra },
  });
  if (r.status !== 201) throw new Error(`register failed: ${JSON.stringify(r.data)}`);
  return { token: await login(username, 'Passw0rd!'), user: r.data.user };
}

module.exports = { start, stop, call, login, registerUser, limiter };
