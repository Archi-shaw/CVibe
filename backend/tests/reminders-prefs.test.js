// Reminder preferences, daily digests in the user's time zone, suspended accounts, the delivery log,
// failure back-off, SMTP configuration checks and the admin email tools. Mail goes through
// nodemailer with a capturing transport; no SMTP server is contacted.
const { test, before, after, afterEach } = require('node:test');
const assert = require('node:assert/strict');
const { setup, teardown, registeredClient, client } = require('./helpers');
const mailer = require('../services/mailer');
const { runReminderSweep, localParts } = require('../services/reminders');
const { env } = require('../config/env');
const User = require('../models/User');
const ReminderDelivery = require('../models/ReminderDelivery');

let app;
let outbox = [];
let failWith = null;
const capture = {
  name: 'capture', version: '1',
  send(mail, cb) {
    if (failWith) { cb(failWith); return; }
    outbox.push({ to: mail.data.to, subject: mail.data.subject, text: mail.data.text });
    cb(null, { messageId: `<m${outbox.length}@test>` });
  },
};
const at = (base, hours) => new Date(base.getTime() + hours * 3600e3).toISOString();

before(async () => { app = await setup('reminderprefs'); });
after(teardown);
afterEach(() => { mailer.setTransportForTests(null); outbox = []; failWith = null; });

async function userWith(prefs, timeZone = 'UTC') {
  const c = await registeredClient(app);
  await c.patch('/api/users/me').send({ emailReminders: true, timeZone, reminderPrefs: prefs }).expect(200);
  return c;
}
const addApp = (c, body) => c.post('/api/applications').send({ company: 'Acme', title: 'Engineer', status: 'applied', ...body }).expect(201);

test('preferences: what to be reminded about and how far ahead', async () => {
  const now = new Date();
  const c = await userWith({ interviews: false, followUps: true });
  await addApp(c, { company: 'NoInterviews', interviewAt: at(now, 2) });
  await addApp(c, { company: 'FollowCo', followUpAt: at(now, 1) });
  const short = await userWith({ interviewLeadHours: 2, followUps: false });
  await addApp(short, { company: 'InThreeHours', interviewAt: at(now, 3) });
  await addApp(short, { company: 'InOneHour', interviewAt: at(now, 1) });
  await short.patch('/api/users/me').send({ reminderPrefs: { interviewLeadHours: 7 } }).expect(400);
  mailer.setTransportForTests(capture);
  await runReminderSweep(now);
  const text = outbox.map((m) => m.text).join('\n');
  assert.match(text, /FollowCo/);
  assert.match(text, /InOneHour/);
  assert.doesNotMatch(text, /NoInterviews|InThreeHours/);
  assert.equal((await short.get('/api/auth/me').expect(200)).body.data.user.reminderPrefs.interviewLeadHours, 2);
});

test('daily digest: only at the chosen local hour, once per local day', async () => {
  const tz = 'Asia/Kolkata';
  const c = await userWith({ frequency: 'daily', dailyHour: 8, interviewLeadHours: 2 }, tz);
  // 02:40 UTC = 08:10 in Kolkata (UTC+5:30).
  const eight = new Date('2026-12-01T02:40:00Z');
  assert.equal(localParts(eight, tz).hour, 8);
  await addApp(c, { company: 'TomorrowMorning', interviewAt: at(eight, 20) });
  mailer.setTransportForTests(capture);
  assert.equal((await runReminderSweep(new Date('2026-12-01T01:40:00Z'))).sent, 0, '07:10 local: not yet');
  assert.equal((await runReminderSweep(eight)).sent, 1, 'digest hour; the window is 24h even with a 2h lead');
  await addApp(c, { company: 'LaterToday', interviewAt: at(eight, 5) });
  assert.equal((await runReminderSweep(new Date('2026-12-01T03:10:00Z'))).sent, 0, 'already sent today');
  assert.equal((await runReminderSweep(new Date('2026-12-02T02:35:00Z'))).sent, 0, 'next day 08:05 local: LaterToday is already in the past');
  await addApp(c, { company: 'NextWeek', interviewAt: '2026-12-02T20:00:00Z' });
  await User.updateOne({ email: c.user.email }, { $set: { lastReminderDigestAt: new Date('2026-12-01T02:40:00Z') } });
  assert.equal((await runReminderSweep(new Date('2026-12-02T02:50:00Z'))).sent, 1, 'a new local day sends again');
  assert.match(outbox.at(-1).text, /NextWeek/);
  assert.match(outbox[0].text, /GMT\+5:30/);
});

test('suspended accounts get no reminders and cannot sign in', async () => {
  const now = new Date();
  const c = await userWith({});
  await addApp(c, { company: 'Suspended Inc', interviewAt: at(now, 2) });
  await User.updateOne({ email: c.user.email }, { $set: { accountStatus: 'suspended' } });
  mailer.setTransportForTests(capture);
  await runReminderSweep(now);
  assert.ok(!outbox.some((m) => /Suspended Inc/.test(m.text)));
  await c.get('/api/auth/me').expect(401);
  const fresh = await client(app);
  const res = await fresh.post('/api/auth/login').send({ email: c.user.email, password: c.password }).expect(403);
  assert.equal(res.body.error.code, 'ACCOUNT_SUSPENDED');
});

test('delivery log: sent and failed attempts, errors reduced to a code, pause after repeated failures', async () => {
  const now = new Date();
  const c = await userWith({});
  await addApp(c, { company: 'Logged Co', interviewAt: at(now, 3) });
  mailer.setTransportForTests(capture);
  failWith = Object.assign(new Error('connect ECONNREFUSED 10.0.0.1:587 user=admin pass=hunter2'), { code: 'ECONNREFUSED' });
  for (let i = 0; i < 3; i++) assert.equal((await runReminderSweep(now)).failed >= 1, true);
  const failures = await ReminderDelivery.find({ userId: c.user.id, status: 'failed' });
  assert.equal(failures.length, 3);
  assert.equal(failures[0].error, 'ECONNREFUSED', 'only a code is stored, never the server message');
  failWith = null;
  const paused = await runReminderSweep(now);
  assert.ok(paused.paused >= 1, 'three failures in 24h pause the user');
  assert.ok(!outbox.some((m) => /Logged Co/.test(m.text)));
  await ReminderDelivery.deleteMany({ userId: c.user.id });
  assert.ok((await runReminderSweep(now)).sent >= 1);
  const mine = (await c.get('/api/users/me/reminders').expect(200)).body.data;
  assert.equal(mine.recent[0].status, 'sent');
  assert.equal(mine.emailConfigured, true);
  const other = await registeredClient(app);
  assert.equal((await other.get('/api/users/me/reminders').expect(200)).body.data.recent.length, 0, 'users only see their own deliveries');
});

test('SMTP configuration checks and connection verification never expose credentials', async () => {
  const saved = { host: env.SMTP_HOST, port: env.SMTP_PORT, secure: env.SMTP_SECURE, user: env.SMTP_USER, pass: env.SMTP_PASS, from: env.MAIL_FROM };
  try {
    Object.assign(env, { SMTP_HOST: 'smtp.example.com', SMTP_PORT: 465, SMTP_SECURE: false, SMTP_USER: 'u', SMTP_PASS: '', MAIL_FROM: 'not an address' });
    const problems = mailer.validateConfig().join(' ');
    assert.match(problems, /465/);
    assert.match(problems, /SMTP_PASS is empty/);
    assert.match(problems, /MAIL_FROM/);
  } finally { Object.assign(env, { SMTP_HOST: saved.host, SMTP_PORT: saved.port, SMTP_SECURE: saved.secure, SMTP_USER: saved.user, SMTP_PASS: saved.pass, MAIL_FROM: saved.from }); }
  // Same contract as nodemailer's SMTP transport: verify() without a callback returns a promise.
  const authError = Object.assign(new Error('Invalid login: 535 pass=hunter2'), { code: 'EAUTH', responseCode: 535 });
  mailer.setTransportForTests({ name: 'bad', version: '1', send: (m, cb) => cb(new Error('x')), verify: (cb) => (cb ? cb(authError) : Promise.reject(authError)) });
  assert.deepEqual(await mailer.verifyConnection(), { ok: false, error: 'SMTP_535' });
  assert.equal(mailer.errorCode(Object.assign(new Error('boom'), { code: 'ETIMEDOUT' })), 'ETIMEDOUT');
});

test('admin email tools: status, test email only to SMTP_TEST_TO, on-demand sweep', async () => {
  const admin = await registeredClient(app);
  await User.updateOne({ email: admin.user.email }, { $set: { role: 'admin' } });
  const user = await registeredClient(app);
  for (const [m, u] of [['get', '/api/admin/email'], ['post', '/api/admin/email/test'], ['post', '/api/admin/reminders/run']]) await user[m](u).expect(403);
  assert.equal((await admin.post('/api/admin/email/test').expect(503)).body.error.code, 'EMAIL_NOT_CONFIGURED');
  mailer.setTransportForTests(capture);
  const saved = env.SMTP_TEST_TO;
  try {
    env.SMTP_TEST_TO = '';
    await admin.post('/api/admin/email/test').send({ to: 'victim@example.com' }).expect(400);
    env.SMTP_TEST_TO = 'qa-inbox@example.com';
    await admin.post('/api/admin/email/test').send({ to: 'victim@example.com' }).expect(200);
    assert.deepEqual(outbox.map((m) => m.to), ['qa-inbox@example.com'], 'the request cannot choose the recipient');
  } finally { env.SMTP_TEST_TO = saved; }
  const status = (await admin.get('/api/admin/email').expect(200)).body.data;
  assert.equal(status.configured, true);
  assert.ok('last7Days' in status && Array.isArray(status.problems));
  assert.doesNotMatch(JSON.stringify(status), /SMTP_PASS|password/i);
  const run = (await admin.post('/api/admin/reminders/run').expect(200)).body.data;
  assert.ok(typeof run.users === 'number');
});
