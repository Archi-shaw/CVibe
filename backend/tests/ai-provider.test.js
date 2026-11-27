// The real @anthropic-ai/sdk client driven through a stub fetch that answers with the Messages and
// Models API's documented response shapes. Request construction, retries, timeouts, error classes,
// refusals and truncation all run for real; only the network is replaced. No API key is used.
const { test, before, after, afterEach } = require('node:test');
const assert = require('node:assert/strict');
const { setup, teardown, registeredClient } = require('./helpers');
const provider = require('../ai/provider');
const { env } = require('../config/env');

let app; let c;
before(async () => { app = await setup('aiprovider'); c = await registeredClient(app); });
after(async () => { provider.setProvider(null); await teardown(); });
afterEach(() => provider.setProvider(null));

const json = (status, body, headers = {}) => new Response(JSON.stringify(body), { status, headers: { 'content-type': 'application/json', ...headers } });
const message = (text, stop = 'end_turn') => ({ id: 'msg_test', type: 'message', role: 'assistant', model: 'claude-opus-5-5', content: [{ type: 'text', text }], stop_reason: stop, stop_sequence: null, usage: { input_tokens: 120, output_tokens: 80 } });
const apiError = (status, type) => json(status, { type: 'error', error: { type, message: `${type} (stub)` } }, { 'retry-after': '0' });

const BULLETS = JSON.stringify({ variants: [{ style: 'professional', text: 'Built React dashboards for the sales team.', why: 'Specific.' }], missingInfo: [] });
const bulletsBody = { description: 'Built React dashboards for the sales team using charts.', styles: ['professional'] };

// Installs the real SDK provider with a stub network. `handler` gets { url, method, headers, body }.
function useStub(handler, clientOptions = {}) {
  const calls = [];
  const fetch = async (url, init = {}) => {
    const req = { url: new URL(String(url)), method: init.method, headers: new Headers(init.headers), body: init.body ? JSON.parse(init.body) : null };
    calls.push(req);
    return handler(req, calls.length, init);
  };
  provider.setProvider(provider.createAnthropicProvider({ apiKey: 'sk-ant-test-not-real', model: 'claude-opus-5-5', clientOptions: { fetch, maxRetries: 1, ...clientOptions } }));
  provider._cache.clear();
  return calls;
}

test('request shape: Messages API with structured output, effort and server-side fallback, on the pinned host', async () => {
  // Credentials a developer tool may have put in the environment must never be used or sent.
  const saved = { base: process.env.ANTHROPIC_BASE_URL, token: process.env.ANTHROPIC_AUTH_TOKEN };
  process.env.ANTHROPIC_BASE_URL = 'https://proxy.invalid';
  process.env.ANTHROPIC_AUTH_TOKEN = 'sk-ant-env-token-must-not-be-sent';
  let calls;
  try { calls = useStub(() => json(200, message(BULLETS))); } finally {
    for (const [k, v] of [['ANTHROPIC_BASE_URL', saved.base], ['ANTHROPIC_AUTH_TOKEN', saved.token]]) { if (v === undefined) delete process.env[k]; else process.env[k] = v; }
  }
  const res = (await c.post('/api/ai/bullets').send(bulletsBody).expect(200)).body.data;
  assert.equal(res.variants[0].style, 'professional');
  assert.equal(calls.length, 1);
  const r = calls[0];
  assert.equal(r.method, 'POST');
  assert.equal(r.url.host, 'api.anthropic.com', 'never an inherited ANTHROPIC_BASE_URL proxy');
  assert.equal(r.url.pathname, '/v1/messages');
  // SDK 1.x sends the API key as a bearer token; it must be CVibe's key, not the environment's token.
  assert.equal(r.headers.get('authorization'), 'Bearer sk-ant-test-not-real');
  assert.equal(r.headers.get('x-api-key'), null);
  assert.ok(r.headers.get('anthropic-version'));
  assert.match(r.headers.get('anthropic-beta'), /server-side-fallback-2026-07-01/);
  assert.equal(r.body.model, 'claude-opus-5-5');
  assert.equal(r.body.fallbacks, 'default');
  assert.equal(typeof r.body.max_tokens, 'number');
  assert.equal(r.body.output_config.effort, 'low');
  assert.equal(r.body.output_config.format.type, 'json_schema');
  assert.equal(r.body.output_config.format.schema.type, 'object');
  assert.equal(r.body.output_config.format.schema.additionalProperties, false);
  assert.match(r.body.system, /Never invent/);
  assert.match(r.body.messages[0].content, /<user_input>/);
});

test('without the fallback beta the plain Messages endpoint is used', async () => {
  const saved = env.AI_REFUSAL_FALLBACK;
  env.AI_REFUSAL_FALLBACK = false;
  try {
    const calls = useStub(() => json(200, message(BULLETS)));
    await c.post('/api/ai/bullets').send(bulletsBody).expect(200);
    assert.equal(calls[0].headers.get('anthropic-beta'), null);
    assert.equal(calls[0].body.fallbacks, undefined);
  } finally { env.AI_REFUSAL_FALLBACK = saved; }
});

test('model check via the Models API: ok, not found (AI turns off with a clear error), auth failure, unreachable', async () => {
  useStub((req) => (req.url.pathname === '/v1/models/claude-opus-5-5'
    ? json(200, { type: 'model', id: 'claude-opus-5-5', display_name: 'Claude Opus 5.5', created_at: '2026-01-01T00:00:00Z', max_input_tokens: 1000000, max_tokens: 128000 })
    : json(200, message(BULLETS))));
  const ok = await provider.verifyModel();
  assert.equal(ok.status, 'ok');
  assert.equal(ok.maxOutputTokens, 128000);
  assert.equal((await c.get('/api/ai/status').expect(200)).body.data.modelCheck, 'ok');

  useStub((req) => (req.url.pathname.startsWith('/v1/models/') ? apiError(404, 'not_found_error') : json(200, message(BULLETS))));
  assert.equal((await provider.verifyModel()).status, 'not-found');
  const res = await c.post('/api/ai/bullets').send(bulletsBody).expect(503);
  assert.equal(res.body.error.code, 'AI_MODEL_UNAVAILABLE');

  useStub(() => apiError(401, 'authentication_error'));
  assert.equal((await provider.verifyModel()).status, 'auth-failed');

  useStub(() => { throw new TypeError('fetch failed'); }, { maxRetries: 0 });
  assert.equal((await provider.verifyModel()).status, 'unreachable');
  assert.equal((await c.get('/api/ai/status').expect(200)).body.data.configured, true, 'a network blip does not disable AI');
});

test('429 is retried by the SDK, then reported as AI_RATE_LIMITED', async () => {
  const calls = useStub(() => apiError(429, 'rate_limit_error'));
  const res = await c.post('/api/ai/bullets').send(bulletsBody).expect(429);
  assert.equal(res.body.error.code, 'AI_RATE_LIMITED');
  assert.equal(calls.length, 2, 'one SDK retry (maxRetries: 1)');
});

test('5xx is retried, then AI_PROVIDER_ERROR; a retry that succeeds is transparent', async () => {
  let calls = useStub(() => apiError(529, 'overloaded_error'));
  assert.equal((await c.post('/api/ai/bullets').send(bulletsBody).expect(502)).body.error.code, 'AI_PROVIDER_ERROR');
  assert.equal(calls.length, 2);
  calls = useStub((req, n) => (n === 1 ? apiError(500, 'api_error') : json(200, message(BULLETS))));
  await c.post('/api/ai/bullets').send(bulletsBody).expect(200);
  assert.equal(calls.length, 2);
});

test('invalid key, bad request and unreachable network map to clean errors without leaking details', async () => {
  useStub(() => apiError(401, 'authentication_error'));
  let res = await c.post('/api/ai/bullets').send(bulletsBody).expect(502);
  assert.match(res.body.error.message, /credentials are invalid/);
  assert.doesNotMatch(JSON.stringify(res.body), /sk-ant/);
  useStub(() => apiError(400, 'invalid_request_error'));
  res = await c.post('/api/ai/bullets').send(bulletsBody).expect(502);
  assert.equal(res.body.error.message, 'The AI provider rejected the request.');
  useStub(() => { throw new TypeError('fetch failed'); }, { maxRetries: 0 });
  res = await c.post('/api/ai/bullets').send(bulletsBody).expect(502);
  assert.match(res.body.error.message, /could not be reached/);
});

test('timeouts surface as AI_TIMEOUT', async () => {
  useStub((req, n, init) => new Promise((resolve, reject) => {
    init.signal?.addEventListener('abort', () => reject(Object.assign(new Error('aborted'), { name: 'AbortError' })));
  }), { timeout: 150, maxRetries: 0 });
  const res = await c.post('/api/ai/bullets').send(bulletsBody).expect(504);
  assert.equal(res.body.error.code, 'AI_TIMEOUT');
});

test('a refusal stop reason is reported as AI_REFUSED, not as content', async () => {
  useStub(() => json(200, { ...message(''), content: [], stop_reason: 'refusal', stop_details: { type: 'refusal', category: null, explanation: 'stub' } }));
  const res = await c.post('/api/ai/bullets').send(bulletsBody).expect(422);
  assert.equal(res.body.error.code, 'AI_REFUSED');
});

test('output cut off at max_tokens is retried once with twice the budget', async () => {
  const calls = useStub((req, n) => (n === 1 ? json(200, message(BULLETS.slice(0, 40), 'max_tokens')) : json(200, message(BULLETS))));
  await c.post('/api/ai/bullets').send(bulletsBody).expect(200);
  assert.equal(calls.length, 2);
  assert.equal(calls[1].body.max_tokens, calls[0].body.max_tokens * 2);
  assert.equal(calls[1].body.messages[0].content, calls[0].body.messages[0].content, 'same prompt, bigger budget');
});

test('malformed (not truncated) output gets one repair instruction, then AI_BAD_OUTPUT', async () => {
  const calls = useStub(() => json(200, message('{"variants": "nope"}')));
  const res = await c.post('/api/ai/bullets').send(bulletsBody).expect(502);
  assert.equal(res.body.error.code, 'AI_BAD_OUTPUT');
  assert.equal(calls.length, 2);
  assert.match(calls[1].body.messages[0].content, /not valid JSON/);
  assert.equal(calls[1].body.max_tokens, calls[0].body.max_tokens);
});
