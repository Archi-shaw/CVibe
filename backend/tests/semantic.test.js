// Embedding layer: the Voyage HTTP client (fetch stubbed, checked against the documented request and
// response shape), the alignment scoring, and the match endpoint with a fake provider. No real
// embedding API is called here.
const { test, before, after, afterEach } = require('node:test');
const assert = require('node:assert/strict');
const { setup, teardown, registeredClient } = require('./helpers');
const { env } = require('../config/env');
const embeddings = require('../services/embeddings');
const { scoreAlignment } = require('../services/semantic');

// Deterministic fake: texts sharing a "topic" word get identical vectors.
const TOPICS = ['mentor', 'pipeline', 'oncall', 'frontend'];
const vec = (t) => TOPICS.map((w) => (new RegExp(w, 'i').test(t.replace(/coach|mentor/gi, 'mentor').replace(/on-call|incident/gi, 'oncall')) ? 1 : 0)).concat(0.01);
const fakeProvider = (calls = []) => ({ name: 'fake', model: 'fake-1', async embed(texts, type) { calls.push({ n: texts.length, type }); return texts.map(vec); } });

let app; let c; let resumeId;
const JD = `Platform Engineer
Responsibilities:
- Mentor junior engineers on the team
- Own the on-call rotation for core services
- Design data pipeline jobs for analytics
Requirements:
- Python and Airflow`;

before(async () => {
  app = await setup('semantic');
  c = await registeredClient(app);
  resumeId = (await c.post('/api/resumes').send({
    title: 'Platform', summary: '',
    sections: [{ id: 's1', type: 'experience', title: 'Experience', items: [{ id: 'e1', title: 'Engineer', subtitle: 'Acme', startDate: '2020-01', endDate: '2024-01', bullets: ['Coached three new hires through their first quarter', 'Handled incident response for payments', 'Wrote Python and Airflow jobs'] }] }],
  }).expect(201)).body.data.id;
});
after(teardown);
afterEach(() => embeddings.setEmbeddingProvider(null));

test('alignment scoring uses thresholds and reports the closest bullet', () => {
  const out = scoreAlignment(['A', 'B', 'C'], [[1, 0], [0, 1], [0.7, 0.7]], [{ text: 'x', where: 'Job' }], [[1, 0]], { strong: 0.8, partial: 0.5 });
  assert.deepEqual(out.items.map((i) => i.status), ['strong', 'weak', 'partial']);
  assert.equal(out.items[0].evidence.text, 'x');
  assert.equal(out.items[1].evidence, null);
  assert.equal(out.ratio, 0.5);
});

test('match without embeddings configured: no semantic component, status says so', async () => {
  const status = (await c.get('/api/ai/status').expect(200)).body.data;
  assert.equal(status.embeddings.configured, false);
  const r = (await c.post('/api/analysis/match').send({ resumeId, jobText: JD, save: false }).expect(201)).body.data.report;
  assert.equal(r.semantic, null);
  assert.equal(r.breakdown.find((b) => b.key === 'responsibilities').applied, false);
});

test('match with an embedding provider adds an explainable responsibility component', async () => {
  const base = (await c.post('/api/analysis/match').send({ resumeId, jobText: JD, save: false }).expect(201)).body.data.report;
  const calls = [];
  embeddings.setEmbeddingProvider(fakeProvider(calls));
  const r = (await c.post('/api/analysis/match').send({ resumeId, jobText: JD, save: false }).expect(201)).body.data.report;
  assert.equal(r.semantic.applied, true);
  assert.equal(r.semantic.model, 'fake-1');
  const byResp = Object.fromEntries(r.semantic.items.map((i) => [i.responsibility, i]));
  assert.equal(byResp['Mentor junior engineers on the team'].status, 'strong');
  assert.match(byResp['Mentor junior engineers on the team'].evidence.text, /Coached three new hires/);
  assert.equal(byResp['Own the on-call rotation for core services'].status, 'strong');
  assert.equal(byResp['Design data pipeline jobs for analytics'].status, 'weak');
  const comp = r.breakdown.find((b) => b.key === 'responsibilities');
  assert.equal(comp.applied, true);
  assert.equal(comp.percent, 67);
  assert.notEqual(r.score, base.score);
  assert.deepEqual(calls.map((x) => x.type).sort(), ['document', 'query']);
  // Second run is served from the vector cache.
  await c.post('/api/analysis/match').send({ resumeId, jobText: JD, save: false }).expect(201);
  assert.equal(calls.length, 2);
});

test('embedding provider failure leaves the deterministic score intact', async () => {
  const base = (await c.post('/api/analysis/match').send({ resumeId, jobText: JD, save: false }).expect(201)).body.data.report;
  embeddings.setEmbeddingProvider({ name: 'fake', model: 'broken', async embed() { throw new embeddings.EmbeddingError('EMBEDDINGS_UNAVAILABLE', 'down'); } });
  const r = (await c.post('/api/analysis/match').send({ resumeId, jobText: JD, save: false }).expect(201)).body.data.report;
  assert.equal(r.score, base.score);
  assert.equal(r.semantic.applied, false);
  assert.match(r.semantic.error, /temporarily unavailable/);
});

test('Voyage client sends the documented request and maps errors', async () => {
  const realFetch = globalThis.fetch;
  const saved = { key: env.VOYAGE_API_KEY, model: env.EMBEDDINGS_MODEL };
  const seen = [];
  try {
    env.VOYAGE_API_KEY = 'test-key';
    env.EMBEDDINGS_MODEL = 'voyage-4-lite';
    embeddings.setEmbeddingProvider(null);
    globalThis.fetch = async (url, opts) => {
      seen.push({ url, opts, body: JSON.parse(opts.body) });
      const input = JSON.parse(opts.body).input;
      // Out-of-order data: the client must place vectors by `index`.
      return new Response(JSON.stringify({ object: 'list', data: input.map((_, i) => ({ object: 'embedding', embedding: [i, 1], index: i })).reverse(), model: 'voyage-4-lite', usage: { total_tokens: 3 } }), { status: 200 });
    };
    assert.equal(embeddings.embeddingStatus().provider, 'voyage');
    const out = await embeddings.embedTexts(['first text', 'second text'], 'query');
    assert.deepEqual(out, [[0, 1], [1, 1]]);
    assert.equal(seen[0].url, 'https://api.voyageai.com/v1/embeddings');
    assert.equal(seen[0].opts.headers.Authorization, 'Bearer test-key');
    assert.deepEqual(seen[0].body, { input: ['first text', 'second text'], model: 'voyage-4-lite', input_type: 'query', truncation: true });

    let attempts = 0;
    globalThis.fetch = async () => { attempts += 1; return new Response('{"detail":"bad key"}', { status: 401 }); };
    await assert.rejects(embeddings.embedTexts(['third text'], 'document'), { code: 'EMBEDDINGS_REJECTED' });
    assert.equal(attempts, 1, '4xx is not retried');

    attempts = 0;
    globalThis.fetch = async () => { attempts += 1; return new Response('oops', { status: 503 }); };
    await assert.rejects(embeddings.embedTexts(['fourth text'], 'document'), { code: 'EMBEDDINGS_UNAVAILABLE' });
    assert.equal(attempts, 2, '5xx is retried once');
  } finally {
    globalThis.fetch = realFetch;
    env.VOYAGE_API_KEY = saved.key;
    env.EMBEDDINGS_MODEL = saved.model;
  }
});
