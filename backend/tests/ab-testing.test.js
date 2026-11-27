// Resume A/B testing: funnel stages from history, Wilson intervals, Fisher's exact test, the
// sample-size gate, and per-user isolation.
const { test, before, after } = require('node:test');
const assert = require('node:assert/strict');
const { setup, teardown, registeredClient } = require('./helpers');
const { outcomeOf, wilson, fisherExact, compare, summarize } = require('../services/abTesting');
const JobApplication = require('../models/JobApplication');

test('funnel stage uses the whole status history', () => {
  assert.deepEqual(outcomeOf({ status: 'rejected', statusHistory: [{ status: 'saved' }, { status: 'applied' }, { status: 'interview' }, { status: 'rejected' }] }), { stage: 3, rejected: true, submitted: true });
  assert.deepEqual(outcomeOf({ status: 'saved', statusHistory: [{ status: 'saved' }] }), { stage: 0, rejected: false, submitted: false });
  assert.equal(outcomeOf({ status: 'withdrawn', statusHistory: [{ status: 'saved' }, { status: 'withdrawn' }] }).submitted, false, 'withdrawn before applying is not a submission');
});

test('Wilson interval and Fisher exact test match reference values', () => {
  const w = wilson(5, 10);
  assert.ok(Math.abs(w.low - 0.2366) < 1e-3 && Math.abs(w.high - 0.7634) < 1e-3);
  assert.deepEqual(wilson(0, 0), { low: null, high: null });
  // Fisher's tea-tasting table [[3,1],[1,3]]: two-sided p = 0.4857.
  assert.ok(Math.abs(fisherExact(3, 1, 1, 3) - 0.4857) < 1e-3);
  // [[10,0],[0,10]]: p = 2 / C(20,10) = 1.0825e-5.
  assert.ok(Math.abs(fisherExact(10, 0, 0, 10) - 1.0825e-5) < 1e-7);
  assert.ok(Math.abs(fisherExact(2, 3, 2, 3) - 1) < 1e-9, 'identical groups → p ≈ 1');
});

const fakeApps = (callbacks, total) => Array.from({ length: total }, (_, i) => ({ status: i < callbacks ? 'interview' : 'rejected', statusHistory: [{ status: 'applied' }] }));

test('verdicts: too little data, no clear difference, and a real difference', () => {
  const few = compare(summarize(fakeApps(2, 2)), summarize(fakeApps(0, 3)));
  assert.equal(few.verdict, 'insufficient-data', 'two out of two is not evidence');
  assert.match(few.message, /2 and B has 3/);
  const close = compare(summarize(fakeApps(4, 12)), summarize(fakeApps(3, 12)));
  assert.equal(close.verdict, 'no-clear-difference');
  assert.ok(close.pValue > 0.5);
  const clear = compare(summarize(fakeApps(14, 20)), summarize(fakeApps(2, 20)), { a: 'Backend v2', b: 'Backend v1' });
  assert.equal(clear.verdict, 'difference');
  assert.equal(clear.better, 'Backend v2');
  assert.ok(clear.pValue < 0.001);
  assert.match(clear.message, /association, not proof/);
});

let app; let c; let v1; let v2;
before(async () => {
  app = await setup('abtesting');
  c = await registeredClient(app);
  const resumeId = (await c.post('/api/resumes').send({ title: 'Main' }).expect(201)).body.data.id;
  v1 = (await c.post(`/api/resumes/${resumeId}/versions`).send({ name: 'Version A' }).expect(201)).body.data.id;
  v2 = (await c.post(`/api/resumes/${resumeId}/versions`).send({ name: 'Version B' }).expect(201)).body.data.id;
  const mk = async (versionId, statuses) => {
    const a = (await c.post('/api/applications').send({ company: 'Co', title: 'Dev', status: 'saved', ...(versionId ? { resumeVersionId: versionId } : {}) }).expect(201)).body.data;
    for (const s of statuses) await c.patch(`/api/applications/${a.id}`).send({ status: s }).expect(200);
    return a.id;
  };
  await mk(v1, ['applied', 'interview', 'rejected']);
  await mk(v1, ['applied', 'offer']);
  await mk(v1, ['applied']);
  await mk(v2, ['applied', 'rejected']);
  await mk(v2, []);
  await mk(null, ['applied']);
});
after(teardown);

test('compare API: counts from recorded statuses, rates with intervals, honest verdict, unlinked list', async () => {
  const res = (await c.get(`/api/ab/compare?a=${v1}&b=${v2}`).expect(200)).body.data;
  assert.deepEqual(res.a.counts, { linked: 3, submitted: 3, responses: 2, callbacks: 2, interviews: 2, shortlisted: 1, offers: 1 });
  assert.deepEqual(res.b.counts, { linked: 2, submitted: 1, responses: 1, callbacks: 0, interviews: 0, shortlisted: 0, offers: 0 });
  assert.ok(Math.abs(res.a.rates.callback.value - 2 / 3) < 1e-9);
  assert.ok(res.a.rates.callback.low > 0 && res.a.rates.callback.high < 1);
  assert.equal(res.test.verdict, 'insufficient-data');
  assert.equal(res.unlinked.length, 1);
  const vs = (await c.get('/api/ab/versions').expect(200)).body.data;
  assert.equal(vs.find((v) => v.id === v1).submitted, 3);
  await c.get(`/api/ab/compare?a=${v1}&b=${v1}`).expect(400);
  await c.get(`/api/ab/compare?a=${v1}&b=nope`).expect(400);
});

test('linking an application to a version moves it into the comparison; other users see nothing', async () => {
  const unlinked = (await c.get(`/api/ab/compare?a=${v1}&b=${v2}`).expect(200)).body.data.unlinked[0];
  await c.patch(`/api/applications/${unlinked.id}`).send({ resumeVersionId: v2 }).expect(200);
  const res = (await c.get(`/api/ab/compare?a=${v1}&b=${v2}`).expect(200)).body.data;
  assert.equal(res.b.counts.submitted, 2);
  assert.equal(res.unlinked.length, 0);
  const other = await registeredClient(app);
  await other.get(`/api/ab/compare?a=${v1}&b=${v2}`).expect(404);
  assert.deepEqual((await other.get('/api/ab/versions').expect(200)).body.data, []);
  assert.equal(await JobApplication.countDocuments({ userId: other.user.id }), 0);
});
