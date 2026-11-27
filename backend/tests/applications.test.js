const { test, before, after } = require('node:test');
const assert = require('node:assert/strict');
const { setup, teardown, registeredClient } = require('./helpers');

let app; let c;
before(async () => { app = await setup('apps'); c = await registeredClient(app); });
after(teardown);

test('application lifecycle with linked resume version and status history', async () => {
  const resume = (await c.post('/api/resumes').send({ title: 'SDE' }).expect(201)).body.data;
  const version = (await c.post(`/api/resumes/${resume.id}/versions`).send({ name: 'Amazon SDE' }).expect(201)).body.data;
  const created = (await c.post('/api/applications').send({ company: 'Amazon', title: 'SDE II', status: 'applied', resumeVersionId: version.id, interviewAt: new Date(Date.now() + 2 * 864e5).toISOString() }).expect(201)).body.data;
  assert.equal(created.resume.id, resume.id, 'resume inferred from version');
  assert.equal(created.resumeVersion.name, 'Amazon SDE');
  assert.ok(created.appliedAt);
  const upd = (await c.patch(`/api/applications/${created.id}`).send({ status: 'interview', statusNote: 'Phone screen booked' }).expect(200)).body.data;
  assert.deepEqual(upd.statusHistory.map((h) => h.status), ['applied', 'interview']);
  const up = (await c.get('/api/applications/upcoming').expect(200)).body.data;
  assert.equal(up.interviews[0].company, 'Amazon');
  const search = (await c.get('/api/applications?q=amaz').expect(200)).body.data;
  assert.equal(search.length, 1);
  const filtered = (await c.get('/api/applications?status=rejected').expect(200)).body.data;
  assert.equal(filtered.length, 0);
  const versions = (await c.get(`/api/resumes/${resume.id}/versions`).expect(200)).body.data;
  assert.equal(versions[0].applicationCount, 1);
});

test('validation: required fields, enum status, salary range', async () => {
  await c.post('/api/applications').send({ title: 'x' }).expect(400);
  await c.post('/api/applications').send({ company: 'a', title: 'b', status: 'ghosted' }).expect(400);
  await c.post('/api/applications').send({ company: 'a', title: 'b', salaryMin: 200, salaryMax: 100 }).expect(400);
});

test('analytics reflect real data and start at zero', async () => {
  const fresh = await registeredClient(app);
  const empty = (await fresh.get('/api/analytics').expect(200)).body.data;
  assert.equal(empty.totals.applications, 0);
  assert.equal(empty.funnel.responseRate, null);
  assert.deepEqual(empty.topMissingSkills, []);
  const a = (await c.get('/api/analytics').expect(200)).body.data;
  assert.equal(a.totals.applications, 1);
  assert.equal(a.applicationsByStatus.interview, 1);
  assert.equal(a.funnel.interviews, 1);
  assert.equal(a.resumeComparison[0].submitted, 1);
  assert.match(a.resumeComparison[0].sampleNote, /too few/);
});

test('cover letters CRUD and portfolio publish flow', async () => {
  const letter = (await c.post('/api/cover-letters').send({ title: 'Amazon letter', content: 'Dear team,' }).expect(201)).body.data;
  await c.put(`/api/cover-letters/${letter.id}`).send({ content: 'Dear hiring team,' }).expect(200);
  assert.equal((await c.get(`/api/cover-letters/${letter.id}`)).body.data.content, 'Dear hiring team,');

  const resume = (await c.post('/api/resumes').send({ title: 'For portfolio', summary: 'I build things.', sections: [{ id: 'p', type: 'projects', title: 'Projects', items: [{ id: 'x', title: 'Rocket', tags: ['Rust'], bullets: ['Built a rocket sim'] }] }] }).expect(201)).body.data;
  const p = (await c.get('/api/portfolio').expect(200)).body.data;
  assert.equal(p.published, false);
  await c.get(`/api/public/portfolio/${p.slug}`).expect(404);
  const gen = (await c.post(`/api/portfolio/from-resume/${resume.id}`).expect(200)).body.data;
  assert.equal(gen.projects[0].name, 'Rocket');
  await c.put('/api/portfolio').send({ slug: 'admin' }).expect(400);
  await c.put('/api/portfolio').send({ slug: 'my-cool-site', showEmail: false, links: { github: 'github.com/me', linkedin: '', website: '' } }).expect(200);
  await c.post('/api/portfolio/publish').expect(200);
  const pub = (await c.agent.get('/api/public/portfolio/my-cool-site').expect(200)).body.data;
  assert.equal(pub.email, null, 'email hidden unless showEmail');
  assert.equal(pub.links.github, 'https://github.com/me');
  assert.equal(pub.userId, undefined);
  await c.post('/api/portfolio/unpublish').expect(200);
  await c.agent.get('/api/public/portfolio/my-cool-site').expect(404);
});
