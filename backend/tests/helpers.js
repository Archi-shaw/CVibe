// Test utilities: a real Express app against a real MongoDB (MONGODB_TEST_URL), a supertest agent
// that carries cookies + CSRF like the browser does, and fixture file generators.
process.env.NODE_ENV = 'test';
process.env.JWT_SECRET = process.env.JWT_SECRET_TEST || 'test-secret-test-secret-test-secret-123';
process.env.ANTHROPIC_API_KEY = '';

const mongoose = require('mongoose');
const request = require('supertest');
const { createApp } = require('../app');
const { makePdf, makeDocx, SAMPLE_RESUME_LINES } = require('./fixtures');

const BASE = process.env.MONGODB_TEST_URL || 'mongodb://127.0.0.1:27017';

async function setup(name) {
  const url = `${BASE.replace(/\/$/, '')}/cvibe_test_${name}_${process.pid}`;
  await mongoose.connect(url, { serverSelectionTimeoutMS: 5000 });
  await mongoose.connection.db.dropDatabase();
  await Promise.all(Object.values(mongoose.models).map((m) => m.syncIndexes()));
  return createApp();
}

async function teardown() {
  await mongoose.connection.db.dropDatabase();
  await mongoose.disconnect();
}

// Agent wrapper that fetches a CSRF token and sends it on mutating requests.
async function client(app) {
  const agent = request.agent(app);
  const res = await agent.get('/api/auth/csrf').expect(200);
  const token = res.body.data.csrfToken;
  const wrap = (method) => (url) => agent[method](url).set('X-CSRF-Token', token);
  return { agent, token, get: (u) => agent.get(u), post: wrap('post'), put: wrap('put'), patch: wrap('patch'), delete: wrap('delete') };
}

let counter = 0;
async function registeredClient(app, overrides = {}) {
  const c = await client(app);
  counter += 1;
  const body = { name: `User ${counter}`, email: `user${counter}_${Date.now()}@example.com`, password: 'Passw0rd!x', ...overrides };
  const res = await c.post('/api/auth/register').send(body);
  if (res.status !== 201) throw new Error(`register failed: ${res.status} ${JSON.stringify(res.body)}`);
  c.user = res.body.data.user;
  c.password = body.password;
  return c;
}

module.exports = { setup, teardown, client, registeredClient, makePdf, makeDocx, SAMPLE_RESUME_LINES };
