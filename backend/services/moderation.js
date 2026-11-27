// Community and account moderation: filing reports, admin actions, and the audit trail. All rules
// live here so the community routes, the admin console and the old moderation endpoint agree.
const FeedbackPost = require('../models/FeedbackPost');
const FeedbackComment = require('../models/FeedbackComment');
const User = require('../models/User');
const Report = require('../models/Report');
const ModerationAction = require('../models/ModerationAction');
const ApiError = require('../utils/ApiError');
const { notify } = require('./notify');

const AUTO_HIDE_REPORTS = 3;
const MODELS = { post: FeedbackPost, comment: FeedbackComment };

const isHidden = (type, doc) => (type === 'post' ? doc.status === 'hidden' : Boolean(doc.hidden));
const setHidden = (type, doc, hidden) => { if (type === 'post') doc.status = hidden ? 'hidden' : 'open'; else doc.hidden = hidden; };

// Files a report once per reporter and target. Content reached by AUTO_HIDE_REPORTS distinct
// reporters is hidden automatically until an admin reviews it.
async function fileContentReport(type, doc, { reporter, reason, category }) {
  if (String(doc.userId) === String(reporter._id)) throw ApiError.badRequest('You cannot report your own content.');
  const already = await Report.exists({ reporterId: reporter._id, targetType: type, targetId: doc._id });
  if (!already) {
    await Report.create({ targetType: type, targetId: doc._id, targetUserId: doc.userId, postId: type === 'post' ? doc._id : doc.postId, reporterId: reporter._id, category, reason });
    // The embedded list is kept for compatibility and drives the auto-hide threshold.
    if (!doc.reports.some((r) => String(r.userId) === String(reporter._id))) doc.reports.push({ userId: reporter._id, reason });
    if (doc.reports.length >= AUTO_HIDE_REPORTS && !isHidden(type, doc)) {
      setHidden(type, doc, true);
      await ModerationAction.create({ actorId: null, targetType: type, targetId: doc._id, action: 'auto-hide', note: `Hidden automatically after ${AUTO_HIDE_REPORTS} reports.`, reportCount: doc.reports.length });
    }
    await doc.save();
  }
  return { reported: true };
}

async function fileUserReport(targetUser, { reporter, reason, category, context }) {
  if (String(targetUser._id) === String(reporter._id)) throw ApiError.badRequest('You cannot report yourself.');
  const already = await Report.exists({ reporterId: reporter._id, targetType: 'user', targetId: targetUser._id, status: 'open' });
  if (!already) await Report.create({ targetType: 'user', targetId: targetUser._id, targetUserId: targetUser._id, context, reporterId: reporter._id, category, reason });
  return { reported: true };
}

async function closeReports(type, id, status, admin, action, note) {
  const r = await Report.updateMany({ targetType: type, targetId: id, status: 'open' }, { $set: { status, resolution: { action, note, by: admin._id, at: new Date() } } });
  return r.modifiedCount;
}

async function suspendUser(user, admin, note) {
  if (String(user._id) === String(admin._id)) throw ApiError.badRequest('You cannot suspend your own account.');
  if (user.role === 'admin') throw ApiError.badRequest('Admin accounts cannot be suspended here.');
  user.accountStatus = 'suspended';
  user.suspension = { reason: note || '', at: new Date() };
  user.tokenVersion = (user.tokenVersion || 0) + 1; // signs the user out everywhere
  await user.save();
}

// Applies an admin decision to a post, comment or user and records it.
//   post/comment: hide | restore | resolve | dismiss | suspend (suspends the author)
//   user:         suspend | unsuspend | resolve | dismiss
async function applyAction({ admin, targetType, targetId, action, note = '' }) {
  if (['suspend'].includes(action) && !note.trim()) throw ApiError.badRequest('Add a note explaining the suspension.');
  let reportsClosed = 0;
  let notifyOwner = null;
  if (targetType === 'user') {
    const user = await User.findById(targetId);
    if (!user) throw ApiError.notFound('User not found');
    if (action === 'suspend') { await suspendUser(user, admin, note); reportsClosed = await closeReports('user', user._id, 'resolved', admin, 'suspended', note); }
    else if (action === 'unsuspend') { user.accountStatus = 'active'; user.suspension = { reason: '', at: null }; await user.save(); }
    else if (action === 'resolve') reportsClosed = await closeReports('user', user._id, 'resolved', admin, 'resolved', note);
    else if (action === 'dismiss') reportsClosed = await closeReports('user', user._id, 'dismissed', admin, 'dismissed', note);
    else throw ApiError.badRequest(`"${action}" does not apply to users`);
  } else {
    const Model = MODELS[targetType];
    const doc = Model && await Model.findById(targetId);
    if (!doc) throw ApiError.notFound('Content not found');
    if (action === 'hide') {
      setHidden(targetType, doc, true); await doc.save();
      reportsClosed = await closeReports(targetType, doc._id, 'resolved', admin, 'hidden', note);
      notifyOwner = doc.userId;
    } else if (action === 'restore') {
      setHidden(targetType, doc, false); doc.reports = []; await doc.save();
      reportsClosed = await closeReports(targetType, doc._id, 'dismissed', admin, 'restored', note);
    } else if (action === 'resolve') reportsClosed = await closeReports(targetType, doc._id, 'resolved', admin, 'resolved', note);
    else if (action === 'dismiss') {
      doc.reports = []; await doc.save();
      reportsClosed = await closeReports(targetType, doc._id, 'dismissed', admin, 'dismissed', note);
    } else if (action === 'suspend') {
      const author = await User.findById(doc.userId);
      if (!author) throw ApiError.notFound('Author not found');
      await suspendUser(author, admin, note);
      await ModerationAction.create({ actorId: admin._id, targetType: 'user', targetId: author._id, action: 'suspend', note, reportCount: 0 });
      reportsClosed = await closeReports(targetType, doc._id, 'resolved', admin, 'author-suspended', note);
    } else throw ApiError.badRequest(`"${action}" does not apply to ${targetType}s`);
  }
  await ModerationAction.create({ actorId: admin._id, targetType, targetId, action, note, reportCount: reportsClosed });
  if (notifyOwner) {
    await notify(notifyOwner, { type: 'moderation', title: `Your ${targetType} was hidden by a moderator`, body: note ? `Reason: ${note}` : 'It broke the community guidelines.', link: '/community' });
  }
  return { action, reportsClosed };
}

module.exports = { fileContentReport, fileUserReport, applyAction, AUTO_HIDE_REPORTS, isHidden };
