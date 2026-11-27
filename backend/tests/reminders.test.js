// Email reminders: opt-in, 24h window, digesting, idempotency, re-arming on reschedule, failure
// recovery. Mail goes through nodemailer with a capturing transport (no SMTP server involved).
const { test, before, after, afterEach } = require('node:test');
const assert = require('node:assert/strict');
const { setup, teardown, registeredClient } = require('./helpers');
const mailer = require('../services/mailer');
const { runReminderSweep } = require('../services/reminders');

let app; let alice; let bob;
let outbox = [];
let failNext = false;
const capture = {
  name: 'capture', version: '1',
  send(mail, cb) {
    if (failNext) { failNext = false; cb(new Error('SMTP down')); return; }
    outbox.push({ to: mail.data.to, subject: mail.data.subject, text: mail.data.text });
    cb(null, { messageId: `m${outbox.length}` });
  },
};
const inHours = (h, from = Date.now()) => new Date(from + h * 3600e3).toISOString();

before(async () => {
  app = await setup('reminders');
  alice = await registeredClient(app);
  bob = await registeredClient(app);
});
after(teardown);
afterEach(() => { mailer.setTransportForTests(null); outbox = []; });

test('without SMTP the sweep is a no-op; capabilities report it', async () => {
  assert.deepEqual(await runReminderSweep(), { skipped: 'smtp-not-configured', users: 0, sent: 0 });
  assert.equal((await alice.get('/api/capabilities').expect(200)).body.data.email.configured, false);
});

test('opt-in reminders: one digest per user, only items in the next 24h, never twice', async () => {
  await alice.patch('/api/users/me').send({ timeZone: 'Not/AZone' }).expect(400);
  await alice.patch('/api/users/me').send({ emailReminders: true, timeZone: 'Asia/Kolkata' }).expect(200);
  const mk = (c, body) => c.post('/api/applications').send({ company: 'Acme', title: 'Engineer', status: 'applied', ...body }).expect(201);
  const now = Date.now();
  const interview = (await mk(alice, { company: 'Acme', interviewAt: inHours(3, now) })).body.data;
  await mk(alice, { company: 'Globex', followUpAt: inHours(1, now) });
  await mk(alice, { company: 'Later Inc', interviewAt: inHours(72, now) });
  await mk(alice, { company: 'Rejected Co', status: 'rejected', interviewAt: inHours(2, now) });
  await mk(alice, { company: 'Stale Co', followUpAt: inHours(-24 * 10, now) });
  await mk(bob, { company: 'Bob Co', interviewAt: inHours(2, now) });

  mailer.setTransportForTests(capture);
  const r = await runReminderSweep(new Date(now));
  assert.equal(r.sent, 2);
  assert.equal(outbox.length, 1, 'one digest; bob did not opt in');
  const mail = outbox[0];
  assert.equal(mail.to, alice.user.email);
  assert.equal(mail.subject, '2 job search reminders');
  assert.match(mail.text, /Interview: Engineer at Acme/);
  assert.match(mail.text, /Follow up: Engineer at Globex/);
  assert.match(mail.text, /GMT\+5:30/, 'formatted in the user’s time zone');
  assert.doesNotMatch(mail.text, /Later Inc|Rejected Co|Stale Co|Bob Co/);
  assert.match(mail.text, /\/settings/, 'explains how to turn reminders off');

  assert.equal((await runReminderSweep(new Date(now))).sent, 0, 'already sent');
  assert.equal(outbox.length, 1);

  await alice.patch(`/api/applications/${interview.id}`).send({ interviewAt: inHours(5, now) }).expect(200);
  assert.equal((await runReminderSweep(new Date(now))).sent, 1, 'a rescheduled interview is reminded again');
  assert.match(outbox[1].subject, /Interview reminder: Acme/);
});

test('a failed send releases the claim so the next sweep retries', async () => {
  const now = Date.now();
  await alice.post('/api/applications').send({ company: 'Retry Co', title: 'Dev', status: 'interview', interviewAt: inHours(4, now) }).expect(201);
  mailer.setTransportForTests(capture);
  failNext = true;
  const first = await runReminderSweep(new Date(now));
  assert.equal(first.failed, 1);
  assert.equal(outbox.length, 0);
  const second = await runReminderSweep(new Date(now));
  assert.equal(second.sent, 1);
  assert.match(outbox[0].text, /Retry Co/);
});

test('turning reminders off stops them', async () => {
  const now = Date.now();
  await alice.patch('/api/users/me').send({ emailReminders: false }).expect(200);
  await alice.post('/api/applications').send({ company: 'Quiet Co', title: 'Dev', status: 'applied', followUpAt: inHours(2, now) }).expect(201);
  mailer.setTransportForTests(capture);
  assert.equal((await runReminderSweep(new Date(now))).sent, 0);
});
