// Structured version comparison (summary, skills, sections, entries, bullets), immutability of
// versions, and ownership of compare requests.
const { test, before, after } = require('node:test');
const assert = require('node:assert/strict');
const { setup, teardown, registeredClient } = require('./helpers');
const { structuredDiff, diffBullets, wordDiff } = require('../utils/shared');

test('bullet diff: unchanged, reworded (modified), added and removed', () => {
  const d = diffBullets(
    ['Built the billing API in Node.js', 'Wrote unit tests for checkout', 'Organized team lunches'],
    ['Built the billing API in Node.js', 'Wrote unit and integration tests for the checkout flow', 'Led the migration to PostgreSQL'],
  );
  assert.equal(d.unchanged, 1);
  assert.deepEqual(d.modified, [{ before: 'Wrote unit tests for checkout', after: 'Wrote unit and integration tests for the checkout flow' }]);
  assert.deepEqual(d.added, ['Led the migration to PostgreSQL']);
  assert.deepEqual(d.removed, ['Organized team lunches']);
});

test('word diff for summaries (case-sensitive, so capitalization edits show)', () => {
  const w = wordDiff('Backend engineer building APIs', 'Senior backend engineer building payment APIs');
  assert.deepEqual(w, [
    { type: 'removed', text: 'Backend' }, { type: 'added', text: 'Senior backend' }, { type: 'same', text: 'engineer building' },
    { type: 'added', text: 'payment' }, { type: 'same', text: 'APIs' },
  ]);
  assert.deepEqual(wordDiff('Same text', 'Same text'), [{ type: 'same', text: 'Same text' }]);
});

const base = () => ({
  summary: 'Backend engineer building APIs.',
  personal: { fullName: 'Ada', headline: 'Engineer' },
  sections: [
    { id: 'sx', type: 'experience', title: 'Experience', visible: true, items: [
      { id: 'e1', title: 'Engineer', subtitle: 'Acme', startDate: '2021-01', current: true, bullets: ['Built the billing API in Node.js', 'Wrote unit tests for checkout'], tags: [] },
      { id: 'e2', title: 'Intern', subtitle: 'Beta', startDate: '2020-06', endDate: '2020-12', bullets: ['Fixed bugs'], tags: [] },
    ] },
    { id: 'sk', type: 'skills', title: 'Skills', visible: true, items: [{ id: 'k1', title: 'Tech', tags: ['Node.js', 'Docker'], bullets: [] }] },
  ],
});

test('structured diff: summary, skills, experience entries, sections and counts', () => {
  const a = base();
  const b = base();
  b.summary = 'Senior backend engineer building payment APIs.';
  b.personal.headline = 'Senior Engineer';
  b.sections[0].items[0].bullets = ['Built the billing API in Node.js', 'Wrote unit and integration tests for the checkout flow', 'Led the migration to PostgreSQL'];
  b.sections[0].items.splice(1, 1);
  b.sections[0].items.push({ id: 'e3', title: 'Freelance Developer', subtitle: 'Self-employed', bullets: ['Built shops'], tags: [] });
  b.sections[1].items[0].tags = ['Node.js', 'Kubernetes'];
  b.sections.push({ id: 'pr', type: 'projects', title: 'Projects', visible: true, items: [{ id: 'p1', title: 'Ledger', bullets: ['Double-entry ledger'], tags: [] }] });
  const d = structuredDiff(a, b);
  assert.equal(d.identical, false);
  assert.equal(d.summary.status, 'modified');
  assert.deepEqual(d.personal, [{ field: 'headline', before: 'Engineer', after: 'Senior Engineer' }]);
  assert.deepEqual(d.skills.added, ['Kubernetes']);
  assert.deepEqual(d.skills.removed, ['Docker']);
  const exp = d.experience[0];
  assert.equal(exp.status, 'modified');
  const byLabel = Object.fromEntries(exp.entries.map((e) => [e.label, e]));
  assert.equal(byLabel['Engineer · Acme'].status, 'modified');
  assert.equal(byLabel['Engineer · Acme'].bullets.modified.length, 1);
  assert.deepEqual(byLabel['Engineer · Acme'].bullets.added, ['Led the migration to PostgreSQL']);
  assert.equal(byLabel['Intern · Beta'].status, 'removed');
  assert.equal(byLabel['Freelance Developer · Self-employed'].status, 'added');
  assert.equal(d.sections.find((s) => s.type === 'projects').status, 'added');
  // Modified: the Acme job, and the skills entry whose tags changed.
  assert.deepEqual(d.counts, { added: 2, removed: 1, modified: 2 });
  assert.equal(structuredDiff(base(), base()).identical, true);
});

let app; let c; let resumeId;
before(async () => {
  app = await setup('versionscompare');
  c = await registeredClient(app);
  resumeId = (await c.post('/api/resumes').send({ title: 'Main', ...base() }).expect(201)).body.data.id;
});
after(teardown);

test('versions are immutable: later edits and restores never change a saved snapshot', async () => {
  const v1 = (await c.post(`/api/resumes/${resumeId}/versions`).send({ name: 'Backend v1', note: 'Before tailoring' }).expect(201)).body.data;
  const snapshotBefore = (await c.get(`/api/resumes/${resumeId}/versions/${v1.id}`).expect(200)).body.data.snapshot;
  await c.put(`/api/resumes/${resumeId}`).send({ summary: 'Completely rewritten summary for platform roles.' }).expect(200);
  await c.post(`/api/resumes/${resumeId}/versions`).send({ name: 'Platform v2' }).expect(201);
  await c.post(`/api/resumes/${resumeId}/versions/${v1.id}/restore`).expect(200);
  await c.put(`/api/resumes/${resumeId}`).send({ summary: 'Edited again after restoring.' }).expect(200);
  const snapshotAfter = (await c.get(`/api/resumes/${resumeId}/versions/${v1.id}`).expect(200)).body.data.snapshot;
  assert.deepEqual(snapshotAfter, snapshotBefore);
  const list = (await c.get(`/api/resumes/${resumeId}/versions`).expect(200)).body.data;
  assert.ok(list.some((v) => v.auto), 'restoring backed up the draft first');
  await c.put(`/api/resumes/${resumeId}/versions/${v1.id}`).send({ name: 'renamed' }).expect(404);
});

test('compare API: names, dates, structured differences; other users cannot compare', async () => {
  const versions = (await c.get(`/api/resumes/${resumeId}/versions`).expect(200)).body.data;
  const v1 = versions.find((v) => v.name === 'Backend v1');
  const res = (await c.get(`/api/resumes/${resumeId}/versions/compare?a=${v1.id}&b=current`).expect(200)).body.data;
  assert.equal(res.a.label, 'Backend v1');
  assert.equal(res.a.note, 'Before tailoring');
  assert.ok(res.a.createdAt && res.b.updatedAt);
  assert.equal(res.b.label, 'Current draft');
  assert.equal(res.structured.summary.status, 'modified');
  assert.match(res.structured.summary.after, /Edited again/);
  assert.ok(Array.isArray(res.diff.lines), 'the line diff is still available');
  const other = await registeredClient(app);
  await other.get(`/api/resumes/${resumeId}/versions/compare?a=${v1.id}&b=current`).expect(404);
});
