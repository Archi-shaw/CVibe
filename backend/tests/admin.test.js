// Admin console, employer verification for recruiters, and the contact inbox.
const { test, before, after } = require('node:test');
const assert = require('node:assert/strict');
const { setup, teardown, client, registeredClient } = require('./helpers');
const User = require('../models/User');

let app; let admin; let rec; let candidate;
before(async () => {
  app = await setup('admin');
  admin = await registeredClient(app);
  await User.updateOne({ _id: admin.user.id }, { $set: { role: 'admin' } });
  rec = await registeredClient(app, { accountType: 'recruiter', company: 'Hire Co' });
  candidate = await registeredClient(app);
  await candidate.put('/api/portfolio').send({ displayName: 'Cand Idate', headline: 'Engineer', skills: ['React'] }).expect(200);
  await candidate.post('/api/portfolio/publish').expect(200);
  await candidate.patch('/api/users/me').send({ recruiterVisible: true }).expect(200);
});
after(teardown);

test('unverified recruiters cannot search, view or invite candidates', async () => {
  assert.equal(rec.user.recruiterProfile.verificationStatus, 'unverified');
  for (const res of [
    await rec.get('/api/recruiter/candidates'),
    await rec.get(`/api/recruiter/candidates/${candidate.user.id}`),
    await rec.post('/api/recruiter/invitations').send({ candidateId: candidate.user.id, company: 'Hire Co', role: 'Dev', message: 'Would love to chat with you.' }),
  ]) {
    assert.equal(res.status, 403);
    assert.equal(res.body.error.code, 'RECRUITER_NOT_VERIFIED');
  }
  await rec.get('/api/recruiter/invitations').expect(200);
});

test('admin routes are admin-only', async () => {
  for (const c of [rec, candidate]) {
    await c.get('/api/admin/overview').expect(403);
    await c.get('/api/admin/recruiters').expect(403);
    await c.get('/api/admin/messages').expect(403);
    await c.get('/api/community/moderation').expect(403);
  }
  await admin.get('/api/community/moderation').expect(200);
});

test('verification request → admin review with domain signals → verified recruiter can contact', async () => {
  await candidate.post('/api/recruiter/verification').send({ company: 'X', website: 'https://x.com' }).expect(403);
  await rec.post('/api/recruiter/verification').send({ company: 'Hire Co', website: 'not a url' }).expect(400);
  await rec.post('/api/recruiter/verification').send({ company: 'Hire Co', website: 'javascript:alert(1)' }).expect(400);
  const me = (await rec.post('/api/recruiter/verification').send({ company: 'Hire Co', title: 'Talent Partner', website: 'https://www.example.com', verificationMessage: 'I hire for the platform team.' }).expect(200)).body.data.user;
  assert.equal(me.recruiterProfile.verificationStatus, 'pending');
  assert.ok((await admin.get('/api/notifications').expect(200)).body.data.some((n) => n.type === 'admin'), 'admins are notified');

  const queue = (await admin.get('/api/admin/recruiters?status=pending').expect(200)).body.data;
  assert.equal(queue.length, 1);
  assert.equal(queue[0].email, rec.user.email);
  assert.deepEqual(queue[0].signals, { emailDomain: 'example.com', siteDomain: 'example.com', freeEmail: false, domainMatch: true });
  assert.equal((await admin.get('/api/admin/overview').expect(200)).body.data.pendingRecruiters, 1);

  await admin.post(`/api/admin/recruiters/${candidate.user.id}/verification`).send({ status: 'verified' }).expect(404);
  await admin.post(`/api/admin/recruiters/${rec.user.id}/verification`).send({ status: 'verified' }).expect(200);
  assert.ok((await rec.get('/api/notifications').expect(200)).body.data.some((n) => n.type === 'verification'));

  const found = (await rec.get('/api/recruiter/candidates').expect(200)).body.data;
  assert.equal(found.length, 1);
  await rec.post('/api/recruiter/invitations').send({ candidateId: found[0].candidateId, company: 'Hire Co', role: 'Dev', message: 'Would love to chat with you.' }).expect(201);
  const inv = (await candidate.get('/api/invitations').expect(200)).body.data;
  assert.equal(inv[0].recruiterVerified, true);
});

test('changing company resets verification; role fields cannot be self-assigned', async () => {
  await rec.patch('/api/users/me').send({ recruiterProfile: { company: 'Hire Co', title: 'Lead Talent Partner' } }).expect(200);
  assert.equal((await rec.get('/api/auth/me').expect(200)).body.data.user.recruiterProfile.verificationStatus, 'verified', 'title change keeps verification');
  const u = (await rec.patch('/api/users/me').send({ recruiterProfile: { company: 'Other Corp', verificationStatus: 'verified' }, role: 'admin' }).expect(200)).body.data.user;
  assert.equal(u.role, 'recruiter');
  assert.equal(u.recruiterProfile.company, 'Other Corp');
  assert.equal(u.recruiterProfile.verificationStatus, 'unverified');
  await rec.get('/api/recruiter/candidates').expect(403);
});

test('admin can reject with a note; free email domains are flagged', async () => {
  const r2 = await registeredClient(app, { accountType: 'recruiter', company: 'Solo', email: `solo${Date.now()}@gmail.com` });
  await r2.post('/api/recruiter/verification').send({ company: 'Solo', website: 'https://solo.dev' }).expect(200);
  const row = (await admin.get('/api/admin/recruiters?status=pending').expect(200)).body.data.find((x) => x.id === r2.user.id);
  assert.equal(row.signals.freeEmail, true);
  assert.equal(row.signals.domainMatch, false);
  await admin.post(`/api/admin/recruiters/${r2.user.id}/verification`).send({ status: 'rejected', note: 'Please sign up with your company email.' }).expect(200);
  const me = (await r2.get('/api/auth/me').expect(200)).body.data.user;
  assert.equal(me.recruiterProfile.verificationStatus, 'rejected');
  assert.equal(me.recruiterProfile.verificationNote, 'Please sign up with your company email.');
  await r2.post('/api/recruiter/verification').send({ company: 'Solo', website: 'https://solo.dev' }).expect(200);
});

test('contact inbox: search, filters, read/unread, archive, response status and notes', async () => {
  const anon = await client(app);
  await anon.post('/api/contact').send({ name: 'Visitor', email: 'v@example.org', topic: 'support', message: 'The export button does nothing on Safari.' }).expect(201);
  await anon.post('/api/contact').send({ name: 'Partner Org', email: 'p@example.org', topic: 'partnership', message: 'We would like to discuss a university partnership.' }).expect(201);
  await candidate.get('/api/admin/messages').expect(403);
  let list = (await admin.get('/api/admin/messages').expect(200)).body;
  assert.equal(list.data.length, 2);
  assert.equal(list.meta.counts.unread, 2);
  assert.equal((await admin.get('/api/admin/overview').expect(200)).body.data.newMessages, 2);
  assert.ok(!('message' in list.data[0]) && list.data[0].preview, 'the list carries previews, not full messages');
  assert.equal((await admin.get('/api/admin/messages?q=safari').expect(200)).body.data.length, 1);
  assert.equal((await admin.get('/api/admin/messages?topic=partnership').expect(200)).body.data[0].name, 'Partner Org');

  const id = list.data.find((m) => m.name === 'Visitor').id;
  const opened = (await admin.get(`/api/admin/messages/${id}`).expect(200)).body.data;
  assert.equal(opened.read, true, 'opening marks it read');
  assert.match(opened.message, /Safari/);
  assert.equal((await admin.get('/api/admin/messages?read=unread').expect(200)).body.data.length, 1);
  await admin.patch(`/api/admin/messages/${id}`).send({ read: false }).expect(200);
  assert.equal((await admin.get('/api/admin/messages?read=unread').expect(200)).body.data.length, 2);
  const updated = (await admin.patch(`/api/admin/messages/${id}`).send({ responseStatus: 'responded', adminNote: 'Replied with a workaround.' }).expect(200)).body.data;
  assert.equal(updated.responseStatus, 'responded');
  assert.ok(updated.respondedAt);
  await admin.patch(`/api/admin/messages/${id}`).send({ responseStatus: 'maybe' }).expect(400);
  await admin.patch(`/api/admin/messages/${id}`).send({ archived: true }).expect(200);
  list = (await admin.get('/api/admin/messages').expect(200)).body;
  assert.equal(list.data.length, 1);
  assert.equal(list.meta.counts.archived, 1);
  const archived = (await admin.get('/api/admin/messages?box=archived').expect(200)).body.data;
  assert.equal(archived[0].id, id);
  assert.equal((await admin.get('/api/admin/messages?response=responded&box=archived').expect(200)).body.data.length, 1);
});

test('moderation: reported posts reach the queue; admins hide and restore them', async () => {
  const resumeId = (await candidate.post('/api/resumes').send({ title: 'Mine', summary: 'Engineer.' }).expect(201)).body.data.id;
  const post = (await candidate.post('/api/community').send({ resumeId, title: 'Please review my resume', anonymous: true }).expect(201)).body.data;
  const comment = (await rec.post(`/api/community/${post.id}/comments`).send({ body: 'Buy cheap followers at spam.example' }).expect(201)).body.data;
  await admin.post(`/api/community/${post.id}/report`).send({ reason: 'Off-topic test report' }).expect(200);
  await candidate.post(`/api/community/${post.id}/comments/${comment.id}/report`).send({ reason: 'Spam link' }).expect(200);

  const queue = (await admin.get('/api/community/moderation').expect(200)).body.data;
  assert.ok(queue.posts.some((p) => p.id === post.id && p.reports[0].reason === 'Off-topic test report'));
  assert.ok(queue.comments.some((x) => x.id === comment.id));
  assert.equal((await admin.get('/api/admin/overview').expect(200)).body.data.openReports, 2);

  await candidate.post('/api/community/moderation').send({ kind: 'post', id: post.id, action: 'hide' }).expect(403);
  await admin.post('/api/community/moderation').send({ kind: 'post', id: post.id, action: 'hide' }).expect(200);
  await admin.post('/api/community/moderation').send({ kind: 'comment', id: comment.id, action: 'hide' }).expect(200);
  const visible = (await rec.get('/api/community').expect(200)).body.data;
  assert.ok(!visible.some((p) => p.id === post.id), 'hidden posts leave the public list');

  await admin.post('/api/community/moderation').send({ kind: 'post', id: post.id, action: 'restore' }).expect(200);
  assert.ok((await rec.get('/api/community').expect(200)).body.data.some((p) => p.id === post.id));
  const after = (await admin.get('/api/community/moderation').expect(200)).body.data;
  assert.ok(!after.posts.some((p) => p.id === post.id), 'restoring clears the reports');
  assert.ok(after.comments.some((x) => x.id === comment.id && x.hidden));
});
