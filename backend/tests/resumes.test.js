const { test, before, after } = require('node:test');
const assert = require('node:assert/strict');
const mongoose = require('mongoose');
const { setup, teardown, registeredClient } = require('./helpers');

let app; let c;
before(async () => { app = await setup('resumes'); c = await registeredClient(app); });
after(teardown);

const sections = [
  { id: 's1', type: 'experience', title: 'Experience', visible: true, items: [{ id: 'e1', title: 'Engineer', subtitle: 'Acme', startDate: '2021-01', endDate: '2023-06', bullets: ['Built React dashboards used by 2,000 analysts'] }] },
  { id: 's2', type: 'skills', title: 'Skills', visible: true, items: [{ id: 'e2', title: 'Languages', tags: ['JavaScript', 'React'] }] },
];

test('create, read, update (autosave payload) and list resumes', async () => {
  const created = await c.post('/api/resumes').send({ title: 'General SDE' }).expect(201);
  const r = created.body.data;
  assert.equal(r.title, 'General SDE');
  assert.ok(r.sections.length >= 4, 'blank resume has default sections');
  assert.equal(r.personal.email, c.user.email, 'contact prefilled from profile');
  const upd = await c.put(`/api/resumes/${r.id}`).send({ summary: 'Engineer.', sections, templateId: 'academic', style: { accentColor: '#112233' } }).expect(200);
  assert.equal(upd.body.data.templateId, 'academic');
  assert.equal(upd.body.data.style.accentColor, '#112233');
  assert.equal(upd.body.data.style.pageSize, 'A4', 'partial style update keeps other fields');
  const got = await c.get(`/api/resumes/${r.id}`).expect(200);
  assert.equal(got.body.data.sections[0].items[0].bullets[0], 'Built React dashboards used by 2,000 analysts');
  assert.equal(typeof got.body.data.lastScore, 'number');
  const list = await c.get('/api/resumes').expect(200);
  assert.ok(list.body.data.some((x) => x.id === r.id));
});

test('rejects invalid resume payloads', async () => {
  const r = (await c.post('/api/resumes').send({ title: 'Invalid' }).expect(201)).body.data;
  await c.put(`/api/resumes/${r.id}`).send({ templateId: 'nope' }).expect(400);
  await c.put(`/api/resumes/${r.id}`).send({ sections: [{ id: 'x', type: 'bogus', items: [] }] }).expect(400);
  await c.put(`/api/resumes/${r.id}`).send({ style: { accentColor: 'red;}' } }).expect(400);
  await c.post('/api/resumes').send({ title: '' }).expect(400);
});

test('duplicate creates an independent copy', async () => {
  const r = (await c.post('/api/resumes').send({ title: 'Orig', sections }).expect(201)).body.data;
  const copy = (await c.post(`/api/resumes/${r.id}/duplicate`).expect(201)).body.data;
  assert.notEqual(copy.id, r.id);
  await c.put(`/api/resumes/${copy.id}`).send({ summary: 'changed' }).expect(200);
  assert.equal((await c.get(`/api/resumes/${r.id}`)).body.data.summary, '');
});

test('versions are immutable snapshots that can be compared, restored and duplicated', async () => {
  const r = (await c.post('/api/resumes').send({ title: 'Versioned', sections, summary: 'v1 summary' }).expect(201)).body.data;
  const v1 = (await c.post(`/api/resumes/${r.id}/versions`).send({ name: 'Amazon SDE' }).expect(201)).body.data;
  await c.put(`/api/resumes/${r.id}`).send({ summary: 'v2 summary' }).expect(200);
  const snap = (await c.get(`/api/resumes/${r.id}/versions/${v1.id}`).expect(200)).body.data;
  assert.equal(snap.snapshot.summary, 'v1 summary', 'snapshot unaffected by later edits');
  const cmp = (await c.get(`/api/resumes/${r.id}/versions/compare?a=${v1.id}&b=current`).expect(200)).body.data;
  assert.ok(cmp.diff.lines.some((l) => l.op === 'removed' && l.text.includes('v1 summary')));
  assert.ok(cmp.diff.lines.some((l) => l.op === 'added' && l.text.includes('v2 summary')));
  const restored = (await c.post(`/api/resumes/${r.id}/versions/${v1.id}/restore`).expect(200)).body.data;
  assert.equal(restored.summary, 'v1 summary');
  const versions = (await c.get(`/api/resumes/${r.id}/versions`).expect(200)).body.data;
  assert.ok(versions.some((v) => v.auto && /Auto-backup/.test(v.name)), 'auto-backup created before restore');
  const dup = (await c.post(`/api/resumes/${r.id}/versions/${v1.id}/duplicate`).expect(201)).body.data;
  assert.equal(dup.title, 'Amazon SDE');
});

test('legacy pre-2.0 resumes are migrated on read', async () => {
  const doc = await mongoose.connection.db.collection('resumes').insertOne({
    userId: new mongoose.Types.ObjectId(c.user.id), title: 'Legacy', createdAt: new Date(), updatedAt: new Date(),
    profileinfo: { name: 'Old Name', designation: 'Dev', summary: 'Old summary' }, contactinfo: { email: 'old@example.com' },
    workexperience: [{ company: 'OldCo', role: 'Dev', startDate: '2020-01', endDate: '2021-01', description: 'Did things. Built stuff.' }],
    skills: [{ name: 'React', progress: 80 }], interest: ['Chess'],
  });
  const r = (await c.get(`/api/resumes/${doc.insertedId}`).expect(200)).body.data;
  assert.equal(r.personal.fullName, 'Old Name');
  assert.equal(r.summary, 'Old summary');
  const exp = r.sections.find((s) => s.type === 'experience');
  assert.equal(exp.items[0].subtitle, 'OldCo');
  assert.deepEqual(exp.items[0].bullets, ['Did things.', 'Built stuff.']);
  const raw = await mongoose.connection.db.collection('resumes').findOne({ _id: doc.insertedId });
  assert.equal(raw.profileinfo, undefined, 'legacy fields removed after migration');
  assert.equal(raw.schemaVersion, 2);
});

test('old /api/resume path redirects to /api/resumes', async () => {
  const res = await c.get('/api/resume');
  assert.equal(res.status, 308);
  assert.equal(res.headers.location, '/api/resumes');
});

test('delete removes the resume and its versions', async () => {
  const r = (await c.post('/api/resumes').send({ title: 'Gone' }).expect(201)).body.data;
  await c.post(`/api/resumes/${r.id}/versions`).send({ name: 'v' }).expect(201);
  await c.delete(`/api/resumes/${r.id}`).expect(200);
  await c.get(`/api/resumes/${r.id}`).expect(404);
  assert.equal(await mongoose.connection.db.collection('resumeversions').countDocuments({ resumeId: new mongoose.Types.ObjectId(r.id) }), 0);
});
