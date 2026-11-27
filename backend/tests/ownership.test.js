const { test, before, after } = require('node:test');
const assert = require('node:assert/strict');
const { setup, teardown, registeredClient } = require('./helpers');
const User = require('../models/User');

let app; let alice; let bob; const ids = {};
before(async () => {
  app = await setup('ownership');
  alice = await registeredClient(app);
  bob = await registeredClient(app);
  ids.resume = (await alice.post('/api/resumes').send({ title: 'Alice private' }).expect(201)).body.data.id;
  ids.version = (await alice.post(`/api/resumes/${ids.resume}/versions`).send({ name: 'v1' }).expect(201)).body.data.id;
  ids.job = (await alice.post('/api/jobs').send({ title: 'Job', text: 'Requirements: React and Node.js experience for building web apps at scale.' }).expect(201)).body.data.id;
  ids.app = (await alice.post('/api/applications').send({ company: 'Acme', title: 'Dev' }).expect(201)).body.data.id;
  ids.letter = (await alice.post('/api/cover-letters').send({ title: 'Letter' }).expect(201)).body.data.id;
  ids.report = (await alice.post('/api/analysis/resume').send({ resumeId: ids.resume }).expect(201)).body.data.id;
});
after(teardown);

test("a user cannot read, modify or delete another user's records", async () => {
  const checks = [
    ['get', `/api/resumes/${ids.resume}`], ['put', `/api/resumes/${ids.resume}`], ['delete', `/api/resumes/${ids.resume}`],
    ['post', `/api/resumes/${ids.resume}/duplicate`], ['get', `/api/resumes/${ids.resume}/versions`],
    ['get', `/api/resumes/${ids.resume}/versions/${ids.version}`], ['post', `/api/resumes/${ids.resume}/versions/${ids.version}/restore`],
    ['get', `/api/jobs/${ids.job}`], ['delete', `/api/jobs/${ids.job}`],
    ['get', `/api/applications/${ids.app}`], ['patch', `/api/applications/${ids.app}`], ['delete', `/api/applications/${ids.app}`],
    ['get', `/api/cover-letters/${ids.letter}`], ['put', `/api/cover-letters/${ids.letter}`],
    ['get', `/api/analysis/${ids.report}`], ['delete', `/api/analysis/${ids.report}`],
  ];
  for (const [m, url] of checks) {
    const res = await bob[m](url).send(m === 'get' || m === 'delete' ? undefined : {});
    assert.equal(res.status, 404, `${m.toUpperCase()} ${url} should be 404 for another user (got ${res.status})`);
  }
  assert.equal((await bob.get('/api/resumes')).body.data.length, 0);
  assert.equal((await bob.get('/api/applications')).body.data.length, 0);
});

test('cannot use another user\'s records as references', async () => {
  await bob.post('/api/analysis/match').send({ resumeId: ids.resume, jobText: 'x'.repeat(60) }).expect(404);
  const bobResume = (await bob.post('/api/resumes').send({ title: 'Bob' }).expect(201)).body.data.id;
  await bob.post('/api/analysis/match').send({ resumeId: bobResume, jobId: ids.job }).expect(404);
  await bob.post('/api/applications').send({ company: 'x', title: 'y', resumeId: ids.resume }).expect(400);
  await bob.post('/api/applications').send({ company: 'x', title: 'y', resumeVersionId: ids.version }).expect(400);
  await bob.post('/api/portfolio/from-resume/' + ids.resume).expect(404);
  await bob.post('/api/community').send({ resumeId: ids.resume, title: 'Steal' }).expect(404);
});

test('invalid ObjectIds return 404 rather than 500', async () => {
  await alice.get('/api/resumes/not-an-id').expect(404);
});

test('recruiters only see opted-in candidates with published portfolios', async () => {
  const rec = await registeredClient(app, { accountType: 'recruiter', company: 'Hire Co' });
  await alice.get('/api/recruiter/candidates').expect(403);
  assert.equal((await rec.get('/api/recruiter/candidates').expect(403)).body.error.code, 'RECRUITER_NOT_VERIFIED');
  await User.updateOne({ _id: rec.user.id }, { $set: { 'recruiterProfile.verificationStatus': 'verified' } });
  assert.equal((await rec.get('/api/recruiter/candidates').expect(200)).body.data.length, 0);
  await alice.post('/api/portfolio/publish').expect(200);
  assert.equal((await rec.get('/api/recruiter/candidates').expect(200)).body.data.length, 0, 'published but not opted in');
  await alice.patch('/api/users/me').send({ recruiterVisible: true }).expect(200);
  const found = (await rec.get('/api/recruiter/candidates').expect(200)).body.data;
  assert.equal(found.length, 1);
  assert.equal(found[0].email, null);
  await rec.post('/api/recruiter/invitations').send({ candidateId: found[0].candidateId, company: 'Hire Co', role: 'Dev', message: 'Would love to chat with you.' }).expect(201);
  const inv = (await alice.get('/api/invitations').expect(200)).body.data;
  assert.equal(inv.length, 1);
  await bob.post(`/api/invitations/${inv[0].id}/respond`).send({ status: 'accepted' }).expect(404);
  await alice.post(`/api/invitations/${inv[0].id}/respond`).send({ status: 'accepted' }).expect(200);
  const notes = (await alice.get('/api/notifications').expect(200)).body;
  assert.ok(notes.data.some((n) => n.type === 'invitation'));
});

test('community posts redact contact details and auto-hide after reports', async () => {
  await alice.put(`/api/resumes/${ids.resume}`).send({ personal: { fullName: 'Alice A', email: 'alice@private.com', phone: '555' } }).expect(200);
  const post = (await alice.post('/api/community').send({ resumeId: ids.resume, title: 'Please review', anonymous: true }).expect(201)).body.data;
  const viewed = (await bob.get(`/api/community/${post.id}`).expect(200)).body.data;
  assert.equal(viewed.author, 'Anonymous');
  assert.equal(viewed.snapshot.personal.email, undefined);
  assert.equal(viewed.snapshot.personal.fullName, undefined);
  await bob.post(`/api/community/${post.id}/comments`).send({ body: 'Add metrics to bullets.' }).expect(201);
  const vote = (await bob.post(`/api/community/${post.id}/vote`).expect(200)).body.data;
  assert.equal(vote.upvoteCount, 1);
  for (let i = 0; i < 3; i++) {
    const r = await registeredClient(app);
    await r.post(`/api/community/${post.id}/report`).send({ reason: 'spam' }).expect(200);
  }
  await bob.get(`/api/community/${post.id}`).expect(404);
  await alice.get(`/api/community/${post.id}`).expect(200);
});
