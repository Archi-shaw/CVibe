// Email reminders for upcoming interviews and due follow-ups. Users opt in and choose what to be
// reminded about, how early, and how often (Settings). Without SMTP the sweep does nothing.
// Each reminder is claimed with an atomic update before sending, so several app instances never
// send the same reminder twice; moving an interview or follow-up to a new date re-arms it. Every
// attempt is logged (ReminderDelivery), and repeated failures pause a user's reminders for a day.
const User = require('../models/User');
const JobApplication = require('../models/JobApplication');
const ReminderDelivery = require('../models/ReminderDelivery');
const { sendMail, isConfigured, errorCode } = require('./mailer');
const { env } = require('../config/env');
const logger = require('../utils/logger');

const HOUR = 3600e3;
// Follow-ups that became due recently are still reminded once; older ones are not (no backlog spam).
const FOLLOW_UP_GRACE = 24 * HOUR;
const MAX_FAILURES_PER_DAY = 3;

function validZone(tz) {
  try { new Intl.DateTimeFormat('en-US', { timeZone: tz }); return Boolean(tz); } catch { return false; }
}
const zoneOf = (user) => (validZone(user.timeZone) ? user.timeZone : 'UTC');

function formatWhen(date, timeZone) {
  const opts = { weekday: 'short', day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit', timeZoneName: 'short' };
  try { return new Intl.DateTimeFormat('en-US', { ...opts, timeZone: timeZone || 'UTC' }).format(date); } catch { return new Intl.DateTimeFormat('en-US', { ...opts, timeZone: 'UTC' }).format(date); }
}

// Local calendar date and hour of `date` in `tz`, e.g. { day: '2026-11-27', hour: 8 }.
function localParts(date, tz) {
  const parts = Object.fromEntries(new Intl.DateTimeFormat('en-CA', { timeZone: tz, year: 'numeric', month: '2-digit', day: '2-digit', hour: '2-digit', hourCycle: 'h23' }).formatToParts(date).map((p) => [p.type, p.value]));
  return { day: `${parts.year}-${parts.month}-${parts.day}`, hour: Number(parts.hour) };
}

const prefsOf = (user) => ({ interviews: true, followUps: true, interviewLeadHours: 24, frequency: 'immediate', dailyHour: 8, ...(user.reminderPrefs?.toObject?.() ?? user.reminderPrefs ?? {}) });

// Daily-digest users get mail only in their chosen local hour, and at most once per local day.
function digestDue(user, prefs, now) {
  if (prefs.frequency !== 'daily') return true;
  const tz = zoneOf(user);
  const local = localParts(now, tz);
  if (local.hour !== prefs.dailyHour) return false;
  return !user.lastReminderDigestAt || localParts(user.lastReminderDigestAt, tz).day !== local.day;
}

// Claims a reminder: succeeds only if no reminder was sent yet for this exact date.
async function claim(app, field) {
  const res = await JobApplication.updateOne({ _id: app._id, [field]: app[field], [`remindersSent.${field}`]: { $ne: app[field] } }, { $set: { [`remindersSent.${field}`]: app[field] } });
  return res.modifiedCount === 1;
}

async function release(app, field, previous) {
  await JobApplication.updateOne({ _id: app._id }, { $set: { [`remindersSent.${field}`]: previous ?? null } });
}

function digest(user, items) {
  const tz = zoneOf(user);
  const lines = items.map((i) => (i.field === 'interviewAt'
    ? `• Interview: ${i.app.title} at ${i.app.company}, ${formatWhen(i.app.interviewAt, tz)}`
    : `• Follow up: ${i.app.title} at ${i.app.company} (due ${formatWhen(i.app.followUpAt, tz)})`));
  return {
    subject: items.length === 1 ? (items[0].field === 'interviewAt' ? `Interview reminder: ${items[0].app.company}` : `Follow-up reminder: ${items[0].app.company}`) : `${items.length} job search reminders`,
    text: `Hi ${user.name},\n\n${lines.join('\n')}\n\nOpen your tracker: ${env.APP_URL}/applications\n\nYou get these because email reminders are on. Change what you receive, or turn them off, in Settings: ${env.APP_URL}/settings`,
  };
}

async function remindUser(user, now) {
  const prefs = prefsOf(user);
  if (!prefs.interviews && !prefs.followUps) return { skipped: 'nothing-selected' };
  if (!digestDue(user, prefs, now)) return { skipped: 'not-digest-hour' };
  const failures = await ReminderDelivery.countDocuments({ userId: user._id, status: 'failed', createdAt: { $gt: new Date(now.getTime() - 24 * HOUR) } });
  if (failures >= MAX_FAILURES_PER_DAY) return { skipped: 'paused-after-failures' };

  // A daily digest covers the next 24 hours; immediate mode uses the chosen interview lead time.
  const lead = (prefs.frequency === 'daily' ? Math.max(24, prefs.interviewLeadHours) : prefs.interviewLeadHours) * HOUR;
  const [interviews, followUps] = await Promise.all([
    prefs.interviews ? JobApplication.find({ userId: user._id, interviewAt: { $gt: now, $lte: new Date(now.getTime() + lead) }, status: { $nin: ['rejected', 'withdrawn'] } }).limit(20) : [],
    prefs.followUps ? JobApplication.find({ userId: user._id, followUpAt: { $gte: new Date(now.getTime() - FOLLOW_UP_GRACE), $lte: new Date(now.getTime() + 24 * HOUR) }, status: { $nin: ['rejected', 'withdrawn', 'offer'] } }).limit(20) : [],
  ]);
  const candidates = [...interviews.map((app) => ({ app, field: 'interviewAt' })), ...followUps.map((app) => ({ app, field: 'followUpAt' }))]
    .filter(({ app, field }) => String(app.remindersSent?.[field] || '') !== String(app[field]));
  const claimed = [];
  for (const c of candidates) if (await claim(c.app, c.field)) claimed.push(c);
  if (!claimed.length) return { sent: 0 };

  const items = claimed.map((c) => ({ applicationId: c.app._id, field: c.field, at: c.app[c.field] }));
  try {
    const info = await sendMail({ to: user.email, ...digest(user, claimed) });
    await ReminderDelivery.create({ userId: user._id, items, status: 'sent', messageId: String(info?.messageId || '').slice(0, 200) });
    if (prefs.frequency === 'daily') await User.updateOne({ _id: user._id }, { $set: { lastReminderDigestAt: now } });
    return { sent: claimed.length };
  } catch (err) {
    const code = errorCode(err);
    logger.warn('reminder.mail.failed', { code });
    await ReminderDelivery.create({ userId: user._id, items, status: 'failed', error: code });
    await Promise.all(claimed.map((c) => release(c.app, c.field, c.app.remindersSent?.[c.field])));
    return { failed: claimed.length };
  }
}

// One sweep. Returns counts for logging, the admin console and tests.
async function runReminderSweep(now = new Date()) {
  if (!isConfigured()) return { skipped: 'smtp-not-configured', users: 0, sent: 0 };
  const users = await User.find({ emailReminders: true, accountStatus: { $ne: 'suspended' } }).select('_id name email timeZone reminderPrefs lastReminderDigestAt');
  let sent = 0; let failed = 0; let paused = 0;
  for (const user of users) {
    const r = await remindUser(user, now);
    sent += r.sent || 0;
    failed += r.failed || 0;
    if (r.skipped === 'paused-after-failures') paused += 1;
  }
  return { users: users.length, sent, failed, paused };
}

let timer = null;
function startReminderScheduler({ intervalMs = env.REMINDER_INTERVAL_MS } = {}) {
  if (timer || !intervalMs) return;
  const tick = () => runReminderSweep().then((r) => { if (r.sent || r.failed) logger.info('reminders.sweep', r); }).catch((err) => logger.error('reminders.sweep.failed', { error: err.message }));
  setTimeout(tick, 60e3).unref();
  timer = setInterval(tick, intervalMs);
  timer.unref();
}

module.exports = { runReminderSweep, startReminderScheduler, formatWhen, localParts };
