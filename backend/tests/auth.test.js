const { test, before, after } = require('node:test');
const assert = require('node:assert/strict');
const mongoose = require('mongoose');
const crypto = require('crypto');
const { setup, teardown, client, registeredClient } = require('./helpers');

let app;
before(async () => { app = await setup('auth'); });
after(teardown);

test('register sets an HttpOnly session cookie and never returns the password', async () => {
  const c = await client(app);
  const res = await c.post('/api/auth/register').send({ name: 'Ada', email: 'ADA@Example.com', password: 'Passw0rd!' }).expect(201);
  assert.equal(res.body.data.user.email, 'ada@example.com');
  assert.equal(res.body.data.user.password, undefined);
  assert.equal(res.body.data.token, undefined);
  const cookie = res.headers['set-cookie'].find((h) => h.startsWith('cvibe_session='));
  assert.match(cookie, /HttpOnly/);
  assert.match(cookie, /SameSite=Lax/);
  const stored = await mongoose.connection.db.collection('users').findOne({ email: 'ada@example.com' });
  assert.ok(stored.password.startsWith('$2'), 'password is bcrypt-hashed');
  const me = await c.get('/api/auth/me').expect(200);
  assert.equal(me.body.data.user.name, 'Ada');
});

test('rejects duplicate emails, weak passwords and invalid input', async () => {
  const c = await client(app);
  await c.post('/api/auth/register').send({ name: 'A', email: 'dup@example.com', password: 'Passw0rd!' }).expect(201);
  const dup = await c.post('/api/auth/register').send({ name: 'A', email: 'dup@example.com', password: 'Passw0rd!' }).expect(409);
  assert.equal(dup.body.error.code, 'CONFLICT');
  const weak = await c.post('/api/auth/register').send({ name: 'A', email: 'weak@example.com', password: 'short' }).expect(400);
  assert.equal(weak.body.error.code, 'BAD_REQUEST');
  await c.post('/api/auth/register').send({ email: 'x@example.com', password: 'Passw0rd!' }).expect(400);
});

test('login with wrong password gives a generic 401; correct password works', async () => {
  const u = await registeredClient(app, { email: 'login@example.com' });
  const c = await client(app);
  const bad = await c.post('/api/auth/login').send({ email: 'login@example.com', password: 'wrong-pass1' }).expect(401);
  assert.equal(bad.body.error.message, 'Invalid email or password');
  const unknown = await c.post('/api/auth/login').send({ email: 'nobody@example.com', password: 'wrong-pass1' }).expect(401);
  assert.equal(unknown.body.error.message, bad.body.error.message);
  await c.post('/api/auth/login').send({ email: 'login@example.com', password: u.password }).expect(200);
  await c.get('/api/auth/me').expect(200);
});

test('logout clears the session; protected routes then return 401', async () => {
  const c = await registeredClient(app);
  await c.get('/api/resumes').expect(200);
  await c.post('/api/auth/logout').expect(200);
  const res = await c.get('/api/resumes').expect(401);
  assert.equal(res.body.error.code, 'UNAUTHORIZED');
});

test('mutating requests without a CSRF token are rejected', async () => {
  const c = await registeredClient(app);
  const res = await c.agent.post('/api/resumes').send({ title: 'x' }).expect(403);
  assert.equal(res.body.error.code, 'CSRF_INVALID');
});

test('forgot/reset password flow invalidates old sessions', async () => {
  const c = await registeredClient(app, { email: 'reset@example.com' });
  const anon = await client(app);
  await anon.post('/api/auth/forgot-password').send({ email: 'reset@example.com' }).expect(200);
  const same = await anon.post('/api/auth/forgot-password').send({ email: 'missing@example.com' }).expect(200);
  assert.match(same.body.data.message, /If an account exists/);
  // Simulate the emailed token: set a known token hash directly.
  const token = crypto.randomBytes(32).toString('hex');
  await mongoose.connection.db.collection('users').updateOne({ email: 'reset@example.com' }, { $set: { resetPasswordTokenHash: crypto.createHash('sha256').update(token).digest('hex'), resetPasswordExpires: new Date(Date.now() + 60000) } });
  await anon.post('/api/auth/reset-password').send({ token, password: 'NewPassw0rd' }).expect(200);
  await anon.post('/api/auth/reset-password').send({ token, password: 'NewPassw0rd' }).expect(400);
  await c.get('/api/auth/me').expect(401);
  await anon.post('/api/auth/login').send({ email: 'reset@example.com', password: 'NewPassw0rd' }).expect(200);
});

test('profile update and account deletion remove user data', async () => {
  const c = await registeredClient(app);
  const upd = await c.patch('/api/users/me').send({ headline: 'Engineer', softSkills: [{ name: 'Communication', level: 4 }] }).expect(200);
  assert.equal(upd.body.data.user.headline, 'Engineer');
  await c.post('/api/resumes').send({ title: 'To delete' }).expect(201);
  await c.delete('/api/users/me').send({ password: 'wrong', confirm: 'DELETE' }).expect(400);
  await c.delete('/api/users/me').send({ password: c.password, confirm: 'DELETE' }).expect(200);
  assert.equal(await mongoose.connection.db.collection('resumes').countDocuments({ userId: new mongoose.Types.ObjectId(c.user.id) }), 0);
  await c.get('/api/auth/me').expect(401);
});

test('session endpoint returns null for anonymous visitors and the user when signed in', async () => {
  const anon = await client(app);
  assert.equal((await anon.get('/api/auth/session').expect(200)).body.data.user, null);
  const c = await registeredClient(app);
  assert.equal((await c.get('/api/auth/session').expect(200)).body.data.user.email, c.user.email);
});
