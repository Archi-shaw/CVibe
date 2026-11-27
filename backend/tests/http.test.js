// HTTP-level behavior shared by every route: client errors raised by Express middleware keep their
// 4xx status (never a 500), and unknown API routes answer in JSON.
const { test, before, after } = require('node:test');
const assert = require('node:assert/strict');
const { setup, teardown, client, registeredClient } = require('./helpers');

let app;
before(async () => { app = await setup('http'); });
after(teardown);

test('body-parser client errors keep their status instead of becoming 500s', async () => {
  const c = await client(app);
  const charset = await c.post('/api/auth/login').set('Content-Type', 'application/json; charset=iso-8859-1').send('{"email":"a@b.co","password":"x"}');
  assert.equal(charset.status, 415);
  assert.equal(charset.body.error.code, 'UNSUPPORTED_MEDIA_TYPE');
  const malformed = await c.post('/api/auth/login').set('Content-Type', 'application/json').send('{"email":');
  assert.equal(malformed.status, 400);
  const big = await c.post('/api/auth/login').set('Content-Type', 'application/json').send(JSON.stringify({ email: 'a@b.co', password: 'x'.repeat(1_100_000) }));
  assert.equal(big.status, 413);
});

test('unknown API routes: 401 before sign-in (route names stay private), JSON 404 after', async () => {
  const anon = await client(app);
  assert.equal((await anon.get('/api/nope').expect(401)).body.error.code, 'UNAUTHORIZED');
  const user = await registeredClient(app);
  assert.equal((await user.get('/api/nope').expect(404)).body.error.code, 'NOT_FOUND');
});
