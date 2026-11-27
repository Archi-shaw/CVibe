// Soft skills with links to real resume entries, the self-reported personality snapshot, and what
// the public portfolio and recruiters may see.
const { test, before, after } = require('node:test');
const assert = require('node:assert/strict');
const { setup, teardown, client, registeredClient } = require('./helpers');
const User = require('../models/User');

let app; let c; let other; let resumeId;
before(async () => {
  app = await setup('careerprofile');
  c = await registeredClient(app);
  other = await registeredClient(app);
  resumeId = (await c.post('/api/resumes').send({ title: 'Main', sections: [{ id: 's1', type: 'experience', title: 'Experience', items: [{ id: 'e1', title: 'Team Lead', subtitle: 'Acme', bullets: ['Led a team of four'] }] }] }).expect(201)).body.data.id;
  await c.put('/api/portfolio').send({ displayName: 'Pat Profile', headline: 'Engineer', skills: ['Go'] }).expect(200);
  await c.post('/api/portfolio/publish').expect(200);
});
after(teardown);

test('experience entries for linking come only from the user’s own resumes', async () => {
  const mine = (await c.get('/api/users/me/experience-entries').expect(200)).body.data;
  assert.deepEqual(mine.map((e) => e.label), ['Team Lead · Acme']);
  assert.deepEqual((await other.get('/api/users/me/experience-entries').expect(200)).body.data, []);
});

test('soft-skill links are verified and labeled by the server', async () => {
  const skills = [{ name: 'Leadership', level: 4, evidence: 'Ran weekly planning', links: [{ resumeId, entryId: 'e1' }] }];
  const u = (await c.patch('/api/users/me').send({ softSkills: skills }).expect(200)).body.data.user;
  assert.equal(u.softSkills[0].links[0].label, 'Team Lead · Acme');
  await c.patch('/api/users/me').send({ softSkills: [{ ...skills[0], links: [{ resumeId, entryId: 'nope' }] }] }).expect(400);
  await other.patch('/api/users/me').send({ softSkills: [{ ...skills[0], links: [{ resumeId, entryId: 'e1' }] }] }).expect(400);
  await c.patch('/api/users/me').send({ softSkills: [{ name: 'Leadership', level: 7 }] }).expect(400);
});

test('personality snapshot: validated, stored as entered, never inferred', async () => {
  await c.patch('/api/users/me').send({ personality: { mbti: { code: 'XYZW' } } }).expect(400);
  await c.patch('/api/users/me').send({ personality: { bigFive: { openness: 120 } } }).expect(400);
  await c.patch('/api/users/me').send({ personality: { other: Array.from({ length: 6 }, (_, i) => ({ name: `T${i}`, result: 'x' })) } }).expect(400);
  const u = (await c.patch('/api/users/me').send({ personality: { mbti: { code: 'INTJ', source: '16Personalities, 2025' }, bigFive: { openness: 82, conscientiousness: 70, extraversion: null, agreeableness: 55, neuroticism: 30 }, other: [{ name: 'CliftonStrengths', result: 'Strategic, Learner' }] } }).expect(200)).body.data.user;
  assert.equal(u.personality.mbti.code, 'INTJ');
  assert.equal(u.personality.bigFive.extraversion, null);
  // A partial update keeps what was there.
  const u2 = (await c.patch('/api/users/me').send({ personality: { mbti: { source: 'Official MBTI, 2024' } } }).expect(200)).body.data.user;
  assert.equal(u2.personality.mbti.code, 'INTJ');
  assert.equal(u2.personality.bigFive.openness, 82);
  const fresh = await registeredClient(app);
  const blank = (await fresh.get('/api/auth/me').expect(200)).body.data.user.personality;
  assert.equal(blank.mbti.code, '', 'nothing is filled in for a new user');
});

test('public portfolio: nothing personal by default; names and levels only when enabled; personality has its own switch', async () => {
  const anon = await client(app);
  const slug = (await c.get('/api/portfolio').expect(200)).body.data.slug;
  let pub = (await anon.get(`/api/public/portfolio/${slug}`).expect(200)).body.data;
  assert.deepEqual(pub.softSkills, []);
  assert.equal(pub.personality, null);
  await c.put('/api/portfolio').send({ showSoftSkills: true }).expect(200);
  pub = (await anon.get(`/api/public/portfolio/${slug}`).expect(200)).body.data;
  assert.deepEqual(pub.softSkills, [{ name: 'Leadership', level: 4 }], 'evidence and links never leave the account');
  assert.equal(pub.personality, null, 'showing soft skills does not reveal personality');
  await c.put('/api/portfolio').send({ showPersonality: true }).expect(200);
  pub = (await anon.get(`/api/public/portfolio/${slug}`).expect(200)).body.data;
  assert.equal(pub.personality.selfReported, true);
  assert.equal(pub.personality.mbti.code, 'INTJ');
  assert.deepEqual(Object.keys(pub.personality.bigFive.scores).sort(), ['agreeableness', 'conscientiousness', 'neuroticism', 'openness']);
  assert.doesNotMatch(JSON.stringify(pub), /Ran weekly planning|entryId|resumeId/);
});

test('recruiters see the same public fields, and never suspended candidates', async () => {
  await c.patch('/api/users/me').send({ recruiterVisible: true }).expect(200);
  const rec = await registeredClient(app, { accountType: 'recruiter', company: 'Hire Co' });
  await User.updateOne({ _id: rec.user.id }, { $set: { 'recruiterProfile.verificationStatus': 'verified' } });
  const found = (await rec.get('/api/recruiter/candidates').expect(200)).body.data;
  assert.equal(found.length, 1);
  assert.equal(found[0].personality.mbti.code, 'INTJ');
  assert.doesNotMatch(JSON.stringify(found), /Ran weekly planning/);
  await User.updateOne({ _id: c.user.id }, { $set: { accountStatus: 'suspended' } });
  assert.equal((await rec.get('/api/recruiter/candidates').expect(200)).body.data.length, 0);
});
