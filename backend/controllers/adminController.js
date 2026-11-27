// Admin console: recruiter (employer) verification and the contact inbox. Community moderation is
// served by communityController. Every route here is mounted behind requireRole('admin').
const User = require('../models/User');
const ContactMessage = require('../models/ContactMessage');
const FeedbackPost = require('../models/FeedbackPost');
const FeedbackComment = require('../models/FeedbackComment');
const ApiError = require('../utils/ApiError');
const { ok, paginate } = require('../utils/respond');
const { notify } = require('../services/notify');
const { verificationSignals } = require('./recruiterController');
const Report = require('../models/Report');
const ModerationAction = require('../models/ModerationAction');
const moderation = require('../services/moderation');
const { escapeRegex } = require('../utils/sanitize');

async function overview(req, res) {
  const [users, recruiters, pendingRecruiters, newMessages, openReports, suspendedUsers] = await Promise.all([
    User.countDocuments({ role: 'user' }),
    User.countDocuments({ role: 'recruiter' }),
    User.countDocuments({ role: 'recruiter', 'recruiterProfile.verificationStatus': 'pending' }),
    ContactMessage.countDocuments({ archived: { $ne: true }, read: { $ne: true } }),
    Report.distinct('targetId', { status: 'open' }).then((ids) => ids.length),
    User.countDocuments({ accountStatus: 'suspended' }),
  ]);
  ok(res, { users, recruiters, pendingRecruiters, newMessages, openReports, suspendedUsers });
}

const serializeRecruiter = (u) => ({
  id: String(u._id), name: u.name, email: u.email, createdAt: u.createdAt,
  company: u.recruiterProfile?.company || '', title: u.recruiterProfile?.title || '',
  website: u.recruiterProfile?.website || '', linkedin: u.recruiterProfile?.linkedin || '',
  message: u.recruiterProfile?.verificationMessage || '',
  status: u.recruiterProfile?.verificationStatus || 'unverified',
  note: u.recruiterProfile?.verificationNote || '',
  requestedAt: u.recruiterProfile?.verificationRequestedAt || null,
  verifiedAt: u.recruiterProfile?.verifiedAt || null,
  signals: verificationSignals(u),
});

async function recruiters(req, res) {
  const filter = { role: 'recruiter' };
  if (req.query.status) filter['recruiterProfile.verificationStatus'] = String(req.query.status);
  const items = await User.find(filter).sort({ 'recruiterProfile.verificationRequestedAt': -1, createdAt: -1 }).limit(200);
  ok(res, items.map(serializeRecruiter));
}

async function setVerification(req, res) {
  const u = await User.findOne({ _id: req.params.id, role: 'recruiter' });
  if (!u) throw ApiError.notFound('Recruiter not found');
  const { status, note } = req.body;
  u.recruiterProfile.verificationStatus = status;
  u.recruiterProfile.verificationNote = note || '';
  u.recruiterProfile.verifiedAt = status === 'verified' ? new Date() : null;
  await u.save();
  await notify(u._id, {
    type: 'verification',
    title: status === 'verified' ? 'Your employer is verified' : 'Employer verification was not approved',
    body: status === 'verified' ? 'You can now search for and contact candidates.' : (note || 'See the Recruiter page for details.'),
    link: '/recruiter',
  });
  ok(res, serializeRecruiter(u));
}

const serializeMessage = (m, full = false) => ({
  id: String(m._id), name: m.name, email: m.email, topic: m.topic, fromUser: Boolean(m.userId), createdAt: m.createdAt,
  read: Boolean(m.read), readAt: m.readAt, archived: Boolean(m.archived), archivedAt: m.archivedAt,
  responseStatus: m.responseStatus || 'pending', respondedAt: m.respondedAt,
  ...(full ? { message: m.message, adminNote: m.adminNote || '' } : { preview: m.message.slice(0, 160) }),
});

// Contact inbox: inbox or archive, read state, response status, topic and free-text search.
async function messages(req, res) {
  const { limit, skip, page } = paginate(req.query, { defaultLimit: 50 });
  const q = req.query;
  const filter = { archived: q.box === 'archived' ? true : { $ne: true } };
  if (q.read === 'unread') filter.read = { $ne: true };
  if (q.read === 'read') filter.read = true;
  if (['pending', 'responded', 'not-needed'].includes(q.response)) filter.responseStatus = q.response === 'pending' ? { $nin: ['responded', 'not-needed'] } : q.response;
  if (q.topic) filter.topic = String(q.topic);
  if (q.q) { const re = new RegExp(escapeRegex(String(q.q).slice(0, 100)), 'i'); filter.$or = [{ name: re }, { email: re }, { message: re }]; }
  const [items, total, unread, inbox, archived] = await Promise.all([
    ContactMessage.find(filter).sort({ createdAt: -1 }).skip(skip).limit(limit),
    ContactMessage.countDocuments(filter),
    ContactMessage.countDocuments({ archived: { $ne: true }, read: { $ne: true } }),
    ContactMessage.countDocuments({ archived: { $ne: true } }),
    ContactMessage.countDocuments({ archived: true }),
  ]);
  ok(res, items.map((m) => serializeMessage(m)), { total, page, limit, counts: { unread, inbox, archived } });
}

// Opening a message marks it read.
async function message(req, res) {
  const m = await ContactMessage.findById(req.params.id);
  if (!m) throw ApiError.notFound('Message not found');
  if (!m.read) { m.read = true; m.readAt = new Date(); await m.save(); }
  ok(res, serializeMessage(m, true));
}

async function updateMessage(req, res) {
  const m = await ContactMessage.findById(req.params.id);
  if (!m) throw ApiError.notFound('Message not found');
  const b = req.body;
  if (b.read !== undefined) { m.read = b.read; m.readAt = b.read ? new Date() : null; }
  if (b.archived !== undefined) { m.archived = b.archived; m.archivedAt = b.archived ? new Date() : null; }
  if (b.responseStatus !== undefined) { m.responseStatus = b.responseStatus; m.respondedAt = b.responseStatus === 'responded' ? new Date() : null; }
  if (b.adminNote !== undefined) m.adminNote = b.adminNote;
  await m.save();
  ok(res, serializeMessage(m, true));
}

// ---- Moderation: reports grouped by what was reported.
const TYPES = ['post', 'comment', 'user'];

async function describeTargets(groups) {
  const ids = (t) => groups.filter((g) => g._id.t === t).map((g) => g._id.id);
  const [posts, comments, users] = await Promise.all([
    FeedbackPost.find({ _id: { $in: ids('post') } }).select('title status userId'),
    FeedbackComment.find({ _id: { $in: ids('comment') } }).select('body hidden postId userId'),
    User.find({ _id: { $in: [...ids('user'), ...groups.map((g) => g.targetUserId).filter(Boolean)] } }).select('name email role accountStatus recruiterProfile.company'),
  ]);
  const by = (list) => new Map(list.map((x) => [String(x._id), x]));
  return { posts: by(posts), comments: by(comments), users: by(users) };
}

function summarize(t, id, maps) {
  if (t === 'post') { const p = maps.posts.get(String(id)); return p ? { summary: p.title, state: p.status === 'hidden' ? 'hidden' : 'visible' } : { summary: '(deleted post)', state: 'deleted' }; }
  if (t === 'comment') { const c = maps.comments.get(String(id)); return c ? { summary: c.body.slice(0, 140), state: c.hidden ? 'hidden' : 'visible', postId: String(c.postId) } : { summary: '(deleted comment)', state: 'deleted' }; }
  const u = maps.users.get(String(id));
  return u ? { summary: `${u.name}${u.recruiterProfile?.company ? ` (${u.role}, ${u.recruiterProfile.company})` : ` (${u.role})`}`, state: u.accountStatus === 'suspended' ? 'suspended' : 'active' } : { summary: '(deleted user)', state: 'deleted' };
}

async function reports(req, res) {
  const { status = 'open', type, q } = req.query;
  const match = {};
  if (status !== 'all') match.status = ['open', 'resolved', 'dismissed'].includes(status) ? status : 'open';
  if (TYPES.includes(type)) match.targetType = type;
  const groups = await Report.aggregate([
    { $match: match }, { $sort: { createdAt: -1 } },
    { $group: { _id: { t: '$targetType', id: '$targetId' }, count: { $sum: 1 }, last: { $first: '$createdAt' }, latestReason: { $first: '$reason' }, categories: { $addToSet: '$category' }, targetUserId: { $first: '$targetUserId' } } },
    { $sort: { last: -1 } }, { $limit: 200 },
  ]);
  const maps = await describeTargets(groups);
  let items = groups.map((g) => {
    const owner = g.targetUserId && maps.users.get(String(g.targetUserId));
    return {
      targetType: g._id.t, targetId: String(g._id.id), ...summarize(g._id.t, g._id.id, maps),
      owner: owner ? { id: String(owner._id), name: owner.name, email: owner.email, accountStatus: owner.accountStatus } : null,
      reportCount: g.count, latestReason: g.latestReason, categories: g.categories, lastReportedAt: g.last,
    };
  });
  if (q) { const re = new RegExp(escapeRegex(String(q).slice(0, 100)), 'i'); items = items.filter((i) => re.test(i.summary) || re.test(i.latestReason) || re.test(i.owner?.name || '')); }
  ok(res, items);
}

async function reportDetail(req, res) {
  const { type, id } = req.params;
  if (!TYPES.includes(type)) throw ApiError.badRequest('Unknown report type');
  let target;
  if (type === 'post') {
    const p = await FeedbackPost.findById(id).select('-snapshot');
    target = p && { title: p.title, question: p.question, targetRole: p.targetRole, anonymous: p.anonymous, authorName: p.authorName, state: p.status === 'hidden' ? 'hidden' : 'visible', link: `/community/${p._id}`, createdAt: p.createdAt, ownerId: String(p.userId) };
  } else if (type === 'comment') {
    const c = await FeedbackComment.findById(id);
    const post = c && await FeedbackPost.findById(c.postId).select('title');
    target = c && { body: c.body, authorName: c.authorName, state: c.hidden ? 'hidden' : 'visible', postTitle: post?.title || '(deleted post)', link: `/community/${c.postId}`, createdAt: c.createdAt, ownerId: String(c.userId) };
  } else {
    const u = await User.findById(id);
    target = u && { name: u.name, email: u.email, role: u.role, state: u.accountStatus === 'suspended' ? 'suspended' : 'active', suspension: u.suspension, company: u.recruiterProfile?.company || '', verificationStatus: u.recruiterProfile?.verificationStatus || null, createdAt: u.createdAt, ownerId: String(u._id) };
  }
  const [reportList, history] = await Promise.all([
    Report.find({ targetType: type, targetId: id }).sort({ createdAt: -1 }).limit(200).populate('reporterId', 'name email'),
    ModerationAction.find({ targetType: type, targetId: id }).sort({ createdAt: -1 }).limit(200).populate('actorId', 'name'),
  ]);
  if (!target && !reportList.length) throw ApiError.notFound('Nothing to review');
  ok(res, {
    targetType: type, targetId: id, target: target || null,
    reports: reportList.map((r) => ({ id: String(r._id), category: r.category, reason: r.reason, context: r.context, status: r.status, reporter: r.reporterId ? { name: r.reporterId.name, email: r.reporterId.email } : null, createdAt: r.createdAt, resolution: r.status === 'open' ? null : r.resolution })),
    history: history.map((h) => ({ action: h.action, note: h.note, reportCount: h.reportCount, by: h.actorId ? h.actorId.name : 'Automatic', at: h.createdAt })),
  });
}

async function moderate(req, res) {
  const { type, id } = req.params;
  if (!TYPES.includes(type)) throw ApiError.badRequest('Unknown report type');
  ok(res, await moderation.applyAction({ admin: req.user, targetType: type, targetId: id, action: req.body.action, note: req.body.note || '' }));
}

// Email delivery health for admins: configuration problems, a live connection check, and
// reminder delivery counts for the last 7 days. Never returns credentials.
async function emailStatus(req, res) {
  const mailer = require('../services/mailer');
  const ReminderDelivery = require('../models/ReminderDelivery');
  const since = new Date(Date.now() - 7 * 864e5);
  const [sent, failed] = await Promise.all([ReminderDelivery.countDocuments({ status: 'sent', createdAt: { $gt: since } }), ReminderDelivery.countDocuments({ status: 'failed', createdAt: { $gt: since } })]);
  const { env } = require('../config/env');
  ok(res, { configured: mailer.isConfigured(), problems: mailer.validateConfig(), connection: await mailer.verifyConnection(), testRecipientConfigured: Boolean(env.SMTP_TEST_TO), last7Days: { sent, failed } });
}

// Sends one test email, only ever to SMTP_TEST_TO (never an address supplied in the request).
async function sendTestEmail(req, res) {
  const mailer = require('../services/mailer');
  const { env } = require('../config/env');
  if (!mailer.isConfigured()) throw new ApiError(503, 'EMAIL_NOT_CONFIGURED', 'SMTP is not configured on this server.');
  if (!env.SMTP_TEST_TO) throw ApiError.badRequest('Set SMTP_TEST_TO on the server to the address that may receive test emails.');
  try {
    const info = await mailer.sendMail({ to: env.SMTP_TEST_TO, subject: 'CVibe test email', text: `This is a test email requested by an administrator at ${new Date().toISOString()}.` });
    ok(res, { sent: true, messageId: info?.messageId || null });
  } catch (err) {
    throw new ApiError(502, 'EMAIL_SEND_FAILED', `The SMTP server did not accept the message (${mailer.errorCode(err)}).`);
  }
}

async function runReminders(req, res) {
  const { runReminderSweep } = require('../services/reminders');
  ok(res, await runReminderSweep());
}

module.exports = { overview, recruiters, setVerification, messages, message, updateMessage, reports, reportDetail, moderate, emailStatus, sendTestEmail, runReminders };
