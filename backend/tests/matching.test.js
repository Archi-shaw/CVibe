const { test, before, after } = require('node:test');
const assert = require('node:assert/strict');
const { setup, teardown, registeredClient } = require('./helpers');

let app; let c; let resumeId;
const JD = `Senior Backend Engineer
Responsibilities:
- Design and build REST APIs with Node.js
- Own services running on Kubernetes
Requirements:
- 4+ years of professional software experience
- Strong Node.js, PostgreSQL and Docker skills
- Experience with Kubernetes
- Bachelor's degree in Computer Science or equivalent
Nice to have:
- GraphQL and AWS`;

before(async () => {
  app = await setup('matching');
  c = await registeredClient(app);
  resumeId = (await c.post('/api/resumes').send({
    title: 'Backend', summary: 'Backend engineer focused on Node.js services.',
    sections: [
      { id: 's1', type: 'experience', title: 'Experience', items: [{ id: 'e1', title: 'Software Engineer', subtitle: 'Acme', startDate: '2019-01', endDate: '2024-01', bullets: ['Built REST APIs in Node.js and Express serving 1M requests per day', 'Migrated data from MySQL to PostgreSQL'] }] },
      { id: 's2', type: 'education', title: 'Education', items: [{ id: 'e2', title: 'B.S. Computer Science', subtitle: 'State University', startDate: '2014-09', endDate: '2018-06' }] },
      { id: 's3', type: 'skills', title: 'Skills', items: [{ id: 'e3', title: 'Tech', tags: ['Node.js', 'PostgreSQL', 'Docker', 'AWS'] }] },
      { id: 's4', type: 'projects', title: 'Projects', items: [{ id: 'e4', title: 'Deployer', tags: ['Docker', 'Node.js'], bullets: ['Developed a deployment tool with Docker'] }] },
    ],
  }).expect(201)).body.data.id;
});
after(teardown);

test('saved job gets deterministic requirement extraction', async () => {
  const job = (await c.post('/api/jobs').send({ title: 'Senior Backend Engineer', company: 'Globex', text: JD }).expect(201)).body.data;
  assert.deepEqual(job.requirements.requiredSkills.sort(), ['Docker', 'Kubernetes', 'Node.js', 'PostgreSQL', 'REST APIs'].sort());
  assert.deepEqual(job.requirements.preferredSkills.sort(), ['AWS', 'GraphQL']);
  assert.equal(job.requirements.experienceYears, 4);
  assert.equal(job.requirements.education.label, "Bachelor's");
  assert.equal(job.category, 'Backend');
});

test('match report is explainable and saved', async () => {
  const job = (await c.post('/api/jobs').send({ title: 'Senior Backend Engineer', text: JD }).expect(201)).body.data;
  const res = (await c.post('/api/analysis/match').send({ resumeId, jobId: job.id }).expect(201)).body.data;
  const r = res.report;
  const status = Object.fromEntries(r.requiredSkills.map((s) => [s.skill, s.status]));
  assert.equal(status['Node.js'], 'matched');
  assert.equal(status.PostgreSQL, 'matched');
  assert.equal(status.Kubernetes, 'missing');
  assert.equal(r.experience.status, 'met');
  assert.equal(r.education.status, 'met');
  assert.ok(r.score > 40 && r.score < 100);
  const weights = r.breakdown.filter((b) => b.applied).reduce((a, b) => a + b.effectiveWeight, 0);
  assert.ok(Math.abs(weights - 100) < 0.5, 'effective weights sum to 100');
  assert.match(r.disclaimer, /not a prediction/);
  assert.ok(r.suggestions.some((s) => s.text.includes('Kubernetes')));
  assert.ok(r.projectRecommendations[0].title === 'Deployer');
  assert.equal(res.ai, null);
  const saved = (await c.get(`/api/analysis/${res.id}`).expect(200)).body.data;
  assert.equal(saved.score, r.score);
  const list = (await c.get('/api/analysis?kind=match').expect(200)).body.data;
  assert.ok(list.some((a) => a.id === res.id));
});

test('ad-hoc pasted JD matching and AI-unavailable messaging', async () => {
  const res = (await c.post('/api/analysis/match').send({ resumeId, jobText: JD, jobTitle: 'Backend', includeAI: true }).expect(201)).body.data;
  assert.equal(res.ai, null);
  assert.match(res.aiError, /not configured/);
  await c.post('/api/analysis/match').send({ resumeId, jobText: 'too short' }).expect(400);
});

test('resume analysis returns a transparent score with checks', async () => {
  const res = (await c.post('/api/analysis/resume').send({ resumeId }).expect(201)).body.data;
  const total = res.report.categories.reduce((a, x) => a + x.possible, 0);
  assert.equal(total, 100);
  assert.ok(res.report.checks.every((ch) => ch.why), 'every check explains why');
  assert.equal(res.report.score, Math.round(res.report.categories.reduce((a, x) => a + x.earned, 0)));
});
