const test = require('node:test');
const assert = require('node:assert/strict');
const http = require('node:http');
const bcrypt = require('bcryptjs');
const jwt = require('jsonwebtoken');

process.env.JWT_SECRET = 'test-secret-key';
process.env.JWT_EXPIRES_IN = '1h';

const User = require('../src/models/user.model');
const app = require('../src/app');

function request(server, method, path, { headers = {}, body } = {}) {
  return new Promise((resolve, reject) => {
    const payload = body !== undefined ? JSON.stringify(body) : null;
    const req = http.request(
      {
        hostname: '127.0.0.1',
        port: server.address().port,
        path,
        method,
        headers: {
          ...headers,
          ...(payload ? { 'Content-Type': 'application/json', 'Content-Length': Buffer.byteLength(payload) } : {}),
        },
      },
      (res) => {
        let raw = '';
        res.on('data', (chunk) => (raw += chunk));
        res.on('end', () => resolve({ status: res.statusCode, body: JSON.parse(raw) }));
      }
    );
    req.on('error', reject);
    if (payload) req.write(payload);
    req.end();
  });
}

test('auth and protected profile flow', async (t) => {
  const server = http.createServer(app);
  await new Promise((resolve) => server.listen(0, '127.0.0.1', resolve));

  const origFindOne = User.findOne;
  const origCreate = User.create;
  const origFindById = User.findById;

  t.after(async () => {
    User.findOne = origFindOne;
    User.create = origCreate;
    User.findById = origFindById;
    await new Promise((resolve) => server.close(resolve));
  });

  // Unauthenticated / invalid / expired tokens must be rejected
  const noToken = await request(server, 'GET', '/api/users/profile');
  assert.equal(noToken.status, 401);

  const badToken = await request(server, 'GET', '/api/users/profile', {
    headers: { Authorization: 'Bearer not-a-jwt' },
  });
  assert.equal(badToken.status, 401);

  const expired = jwt.sign({ id: '507f1f77bcf86cd799439011' }, process.env.JWT_SECRET, { expiresIn: -10 });
  const expRes = await request(server, 'GET', '/api/users/profile', {
    headers: { Authorization: `Bearer ${expired}` },
  });
  assert.equal(expRes.status, 401);

  const nonObjectIdToken = jwt.sign({ id: 'not-an-object-id' }, process.env.JWT_SECRET, { expiresIn: '1h' });
  const nonObjRes = await request(server, 'GET', '/api/users/profile', {
    headers: { Authorization: `Bearer ${nonObjectIdToken}` },
  });
  assert.equal(nonObjRes.status, 401);

  // Non-string input (NoSQL injection attempt) must be rejected cleanly
  const injection = await request(server, 'POST', '/api/auth/login', {
    body: { email: { $ne: null }, password: 'secret123' },
  });
  assert.equal(injection.status, 400);

  // Mocked user persistence for register -> login -> profile
  const fakeId = '507f1f77bcf86cd799439011';
  const passwordHash = await bcrypt.hash('secret123', 10);
  const storedUser = {
    _id: fakeId,
    name: 'Alice',
    email: 'alice@example.com',
    password: passwordHash,
    comparePassword: (pw) => bcrypt.compare(pw, passwordHash),
    toJSON: () => ({ _id: fakeId, name: 'Alice', email: 'alice@example.com' }),
  };

  let created = false;
  User.findOne = (q) => {
    const match = created && q?.email === 'alice@example.com' ? storedUser : null;
    return { select: async () => match, then: (res) => res(match) };
  };
  User.create = async () => {
    created = true;
    return storedUser;
  };
  User.findById = async (id) => (id === fakeId ? storedUser.toJSON() : null);

  const reg = await request(server, 'POST', '/api/auth/register', {
    body: { name: 'Alice', email: 'alice@example.com', password: 'secret123' },
  });
  assert.equal(reg.status, 201);
  assert.ok(reg.body.token);
  assert.equal(reg.body.user.password, undefined);

  const dup = await request(server, 'POST', '/api/auth/register', {
    body: { name: 'Alice', email: 'alice@example.com', password: 'secret123' },
  });
  assert.equal(dup.status, 409);

  const badLogin = await request(server, 'POST', '/api/auth/login', {
    body: { email: 'alice@example.com', password: 'wrong' },
  });
  assert.equal(badLogin.status, 401);

  const login = await request(server, 'POST', '/api/auth/login', {
    body: { email: 'alice@example.com', password: 'secret123' },
  });
  assert.equal(login.status, 200);

  const profile = await request(server, 'GET', '/api/users/profile', {
    headers: { Authorization: `Bearer ${login.body.token}` },
  });
  assert.equal(profile.status, 200);
  assert.equal(profile.body.user.email, 'alice@example.com');
  assert.equal(profile.body.user.password, undefined);
});
