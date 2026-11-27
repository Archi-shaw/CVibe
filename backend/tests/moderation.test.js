// Moderation through the admin console: reports on posts, comments and users, actions with an
// audit trail, suspension, public visibility, and admin-only access enforced by the API.
const { test, before, after } = require('node:test');
const assert = require('node:assert/strict');
const { setup, teardown, client, registeredClient } = require('./helpers');
const User = require('../models/User');

let app; let admin; let author; let reporter; let bystander;
let postId; let commentId;
before(async () => {
  app = await setup('moderation');
  admin = await registeredClient(app);
  await User.updateOne({ _id: admin.user.id }, { $set: { role: 'admin' } });
  author = await registeredClient(app);
  reporter = await registeredClient(app);
  bystander = await registeredClient(app);
  const resumeId = (await author.post('/api/resumes').send({ title: 'Mine', summary: 'Engineer.' }).expect(201)).body.data.id;
  postId = (await author.post('/api/community').send({ resumeId, title: 'Please review my resume', anonymous: false }).expect(201)).body.data.id;
  commentId = (await author.post(`/api/community/${postId}/comments`).send({ body: 'Visit cheap-followers.example for likes' }).expect(201)).body.data.id;
});
after(teardown);

test('reporting: categories, no self-reports, no duplicates, comment must belong to the post', async () => {
  await author.post(`/api/community/${postId}/report`).send({ reason: 'Testing myself' }).expect(400);
  await reporter.post(`/api/community/${postId}/report`).send({ reason: 'x' }).expect(400);
  await reporter.post(`/api/community/${postId}/report`).send({ reason: 'Not a real review request', category: 'nonsense' }).expect(400);
  await reporter.post(`/api/community/${postId}/report`).send({ reason: 'Not a real review request', category: 'spam' }).expect(200);
  await reporter.post(`/api/community/${postId}/report`).send({ reason: 'Again', category: 'spam' }).expect(200);
  const otherResume = (await bystander.post('/api/resumes').send({ title: 'B' }).expect(201)).body.data.id;
  const otherPost = (await bystander.post('/api/community').send({ resumeId: otherResume, title: 'Another post here' }).expect(201)).body.data.id;
  await reporter.post(`/api/community/${otherPost}/comments/${commentId}/report`).send({ reason: 'Spam link' }).expect(404);
  await reporter.post(`/api/community/${postId}/comments/${commentId}/report`).send({ reason: 'Spam link', category: 'spam' }).expect(200);
  const queue = (await admin.get('/api/admin/reports').expect(200)).body.data;
  const post = queue.find((q) => q.targetId === postId);
  assert.equal(post.reportCount, 1, 'duplicates are ignored');
  assert.deepEqual(post.categories, ['spam']);
  assert.equal(post.owner.name, author.user.name);
  assert.ok(queue.some((q) => q.targetType === 'comment' && q.targetId === commentId));
});

test('only admins can see or act on reports (enforced by the API)', async () => {
  for (const c of [author, reporter]) {
    await c.get('/api/admin/reports').expect(403);
    await c.get(`/api/admin/reports/post/${postId}`).expect(403);
    await c.post(`/api/admin/reports/post/${postId}/actions`).send({ action: 'hide' }).expect(403);
  }
  const anon = await client(app);
  await anon.get('/api/admin/reports').expect(401);
});

test('hide → hidden publicly, author notified, reports resolved, history recorded; restore brings it back', async () => {
  await admin.post(`/api/admin/reports/post/${postId}/actions`).send({ action: 'banish' }).expect(400);
  const r = (await admin.post(`/api/admin/reports/post/${postId}/actions`).send({ action: 'hide', note: 'Not a genuine review request.' }).expect(200)).body.data;
  assert.equal(r.reportsClosed, 1);
  assert.ok(!(await bystander.get('/api/community').expect(200)).body.data.some((p) => p.id === postId), 'gone from the public list');
  await bystander.get(`/api/community/${postId}`).expect(404);
  const notes = (await author.get('/api/notifications').expect(200)).body.data;
  assert.ok(notes.some((n) => n.type === 'moderation' && /Not a genuine review request/.test(n.body)));
  assert.equal((await admin.get('/api/admin/reports').expect(200)).body.data.filter((q) => q.targetId === postId).length, 0, 'no longer open');
  assert.equal((await admin.get('/api/admin/reports?status=resolved').expect(200)).body.data.find((q) => q.targetId === postId).state, 'hidden');

  await admin.post(`/api/admin/reports/post/${postId}/actions`).send({ action: 'restore', note: 'Author clarified.' }).expect(200);
  assert.ok((await bystander.get('/api/community').expect(200)).body.data.some((p) => p.id === postId));
  const detail = (await admin.get(`/api/admin/reports/post/${postId}`).expect(200)).body.data;
  assert.equal(detail.target.title, 'Please review my resume');
  assert.deepEqual(detail.history.map((h) => h.action), ['restore', 'hide']);
  assert.equal(detail.history[1].note, 'Not a genuine review request.');
  assert.equal(detail.history[1].by, admin.user.name);
  assert.equal(detail.reports[0].status, 'resolved');
  assert.equal(detail.reports[0].reporter.name, reporter.user.name);
});

test('dismissing keeps content visible and closes reports; auto-hide is logged as automatic', async () => {
  await admin.post(`/api/admin/reports/comment/${commentId}/actions`).send({ action: 'dismiss', note: 'Not spam.' }).expect(200);
  assert.equal((await admin.get(`/api/admin/reports/comment/${commentId}`).expect(200)).body.data.reports[0].status, 'dismissed');
  const extra = [await registeredClient(app), await registeredClient(app), await registeredClient(app)];
  for (const c of extra) await c.post(`/api/community/${postId}/comments/${commentId}/report`).send({ reason: 'Spam again', category: 'spam' }).expect(200);
  const detail = (await admin.get(`/api/admin/reports/comment/${commentId}`).expect(200)).body.data;
  assert.equal(detail.target.state, 'hidden');
  assert.equal(detail.history[0].action, 'auto-hide');
  assert.equal(detail.history[0].by, 'Automatic');
});

test('reporting a recruiter from an invitation; suspension signs them out and blocks sign-in; unsuspend restores access', async () => {
  const rec = await registeredClient(app, { accountType: 'recruiter', company: 'Spammy Hiring' });
  await User.updateOne({ _id: rec.user.id }, { $set: { 'recruiterProfile.verificationStatus': 'verified' } });
  await bystander.put('/api/portfolio').send({ displayName: 'By Stander', headline: 'Engineer', skills: ['Go'] }).expect(200);
  await bystander.post('/api/portfolio/publish').expect(200);
  await bystander.patch('/api/users/me').send({ recruiterVisible: true }).expect(200);
  await rec.post('/api/recruiter/invitations').send({ candidateId: bystander.user.id, company: 'Spammy Hiring', role: 'Crypto', message: 'Invest in my coin and get hired.' }).expect(201);
  const inv = (await bystander.get('/api/invitations').expect(200)).body.data[0];
  await reporter.post(`/api/invitations/${inv.id}/report`).send({ reason: 'Not mine to report' }).expect(404);
  await bystander.post(`/api/invitations/${inv.id}/report`).send({ reason: 'Scam invitation asking me to invest', category: 'spam' }).expect(200);
  const users = (await admin.get('/api/admin/reports?type=user').expect(200)).body.data;
  assert.equal(users.length, 1);
  assert.match(users[0].summary, /Spammy Hiring/);

  await admin.post(`/api/admin/reports/user/${rec.user.id}/actions`).send({ action: 'suspend' }).expect(400);
  await admin.post(`/api/admin/reports/user/${admin.user.id}/actions`).send({ action: 'suspend', note: 'x' }).expect(400);
  await admin.post(`/api/admin/reports/user/${rec.user.id}/actions`).send({ action: 'suspend', note: 'Scam invitations.' }).expect(200);
  await rec.get('/api/auth/me').expect(401);
  assert.equal((await (await client(app)).post('/api/auth/login').send({ email: rec.user.email, password: rec.password })).status, 403);
  assert.equal((await admin.get('/api/admin/overview').expect(200)).body.data.suspendedUsers, 1);
  const detail = (await admin.get(`/api/admin/reports/user/${rec.user.id}`).expect(200)).body.data;
  assert.equal(detail.target.state, 'suspended');
  assert.equal(detail.reports[0].context, `invitation:${inv.id}`);

  await admin.post(`/api/admin/reports/user/${rec.user.id}/actions`).send({ action: 'unsuspend' }).expect(200);
  await (await client(app)).post('/api/auth/login').send({ email: rec.user.email, password: rec.password }).expect(200);
});

test('search and filters in the queue', async () => {
  const resumeId = (await bystander.post('/api/resumes').send({ title: 'C' }).expect(201)).body.data.id;
  const p = (await bystander.post('/api/community').send({ resumeId, title: 'Unique zebra title for search' }).expect(201)).body.data.id;
  await reporter.post(`/api/community/${p}/report`).send({ reason: 'Off topic post', category: 'inappropriate' }).expect(200);
  assert.equal((await admin.get('/api/admin/reports?q=zebra').expect(200)).body.data.length, 1);
  assert.equal((await admin.get('/api/admin/reports?type=comment&q=zebra').expect(200)).body.data.length, 0);
  assert.ok((await admin.get('/api/admin/reports?status=all').expect(200)).body.data.length >= 3);
});
