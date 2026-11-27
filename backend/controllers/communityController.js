const FeedbackPost = require('../models/FeedbackPost');
const FeedbackComment = require('../models/FeedbackComment');
const ApiError = require('../utils/ApiError');
const { ok, created, paginate } = require('../utils/respond');
const { getOwnedResume, contentOf } = require('../services/resumeService');
const { notify } = require('../services/notify');
const moderation = require('../services/moderation');

// Remove contact details (always) and identity (when anonymous) from the shared snapshot.
function redact(content, anonymous) {
  const personal = { ...(content.personal || {}) };
  delete personal.email; delete personal.phone; delete personal.photoUrl;
  if (anonymous) { delete personal.fullName; delete personal.linkedin; delete personal.github; delete personal.website; personal.location = ''; }
  return { ...content, personal };
}

function serializePost(p, viewerId, { full = false } = {}) {
  const o = p.toObject ? p.toObject() : p;
  return {
    id: String(o._id), title: o.title, question: o.question, targetRole: o.targetRole, anonymous: o.anonymous,
    author: o.anonymous ? 'Anonymous' : o.authorName, isMine: viewerId ? String(o.userId) === String(viewerId) : false,
    status: o.status, upvoteCount: o.upvoteCount, commentCount: o.commentCount,
    upvoted: viewerId ? (o.upvotes || []).some((u) => String(u) === String(viewerId)) : false,
    createdAt: o.createdAt, ...(full ? { snapshot: o.snapshot } : {}),
  };
}

async function list(req, res) {
  const { limit, skip, page } = paginate(req.query);
  const filter = req.query.mine === 'true' ? { userId: req.user._id } : { status: { $ne: 'hidden' } };
  const sort = req.query.sort === 'top' ? { upvoteCount: -1, createdAt: -1 } : { createdAt: -1 };
  const [items, total] = await Promise.all([FeedbackPost.find(filter).sort(sort).skip(skip).limit(limit).select('-snapshot'), FeedbackPost.countDocuments(filter)]);
  ok(res, items.map((p) => serializePost(p, req.user._id)), { total, page, limit });
}

async function create(req, res) {
  const { resumeId, title, question, anonymous, targetRole } = req.body;
  const resume = await getOwnedResume(req.user._id, resumeId);
  const post = await FeedbackPost.create({ userId: req.user._id, resumeId: resume._id, title, question, anonymous, targetRole, authorName: anonymous ? '' : req.user.name, snapshot: redact(contentOf(resume), anonymous) });
  created(res, serializePost(post, req.user._id, { full: true }));
}

async function loadVisible(req) {
  const post = await FeedbackPost.findById(req.params.id);
  const mine = post && String(post.userId) === String(req.user._id);
  if (!post || (post.status === 'hidden' && !mine && req.user.role !== 'admin')) throw ApiError.notFound('Post not found');
  return post;
}

async function get(req, res) {
  const post = await loadVisible(req);
  const comments = await FeedbackComment.find({ postId: post._id, ...(req.user.role === 'admin' ? {} : { hidden: false }) }).sort({ upvoteCount: -1, createdAt: 1 }).limit(200);
  ok(res, { ...serializePost(post, req.user._id, { full: true }), comments: comments.map((c) => ({ id: String(c._id), body: c.body, author: c.authorName, isMine: String(c.userId) === String(req.user._id), isAuthor: String(c.userId) === String(post.userId), upvoteCount: c.upvoteCount, upvoted: c.upvotes.some((u) => String(u) === String(req.user._id)), hidden: c.hidden, createdAt: c.createdAt })) });
}

async function updateStatus(req, res) {
  const post = await FeedbackPost.findOne({ _id: req.params.id, userId: req.user._id });
  if (!post) throw ApiError.notFound('Post not found');
  if (!['open', 'closed'].includes(req.body.status)) throw ApiError.badRequest('Status must be open or closed');
  post.status = req.body.status;
  await post.save();
  ok(res, serializePost(post, req.user._id));
}

async function remove(req, res) {
  const post = await FeedbackPost.findOne({ _id: req.params.id, userId: req.user._id });
  if (!post) throw ApiError.notFound('Post not found');
  await FeedbackComment.deleteMany({ postId: post._id });
  await post.deleteOne();
  ok(res, { deleted: true });
}

async function toggleVote(Model, id, userId) {
  const doc = await Model.findById(id).select('upvotes');
  if (!doc) throw ApiError.notFound();
  const has = doc.upvotes.some((u) => String(u) === String(userId));
  const updated = await Model.findByIdAndUpdate(id, has ? { $pull: { upvotes: userId }, $inc: { upvoteCount: -1 } } : { $addToSet: { upvotes: userId }, $inc: { upvoteCount: 1 } }, { new: true });
  return { upvoted: !has, upvoteCount: updated.upvoteCount };
}

async function vote(req, res) {
  await loadVisible(req);
  ok(res, await toggleVote(FeedbackPost, req.params.id, req.user._id));
}

async function comment(req, res) {
  const post = await loadVisible(req);
  if (post.status !== 'open') throw ApiError.badRequest('This post is closed for new feedback');
  const c = await FeedbackComment.create({ postId: post._id, userId: req.user._id, authorName: req.user.name, body: req.body.body });
  await FeedbackPost.updateOne({ _id: post._id }, { $inc: { commentCount: 1 } });
  if (String(post.userId) !== String(req.user._id)) await notify(post.userId, { type: 'feedback-comment', title: 'New feedback on your resume', body: `${req.user.name} commented on “${post.title}”.`, link: `/community/${post._id}` });
  created(res, { id: String(c._id), body: c.body, author: c.authorName, isMine: true, upvoteCount: 0, upvoted: false, createdAt: c.createdAt });
}

async function deleteComment(req, res) {
  const c = await FeedbackComment.findOne({ _id: req.params.commentId, postId: req.params.id });
  if (!c) throw ApiError.notFound('Comment not found');
  const post = await FeedbackPost.findById(c.postId);
  if (String(c.userId) !== String(req.user._id) && String(post?.userId) !== String(req.user._id) && req.user.role !== 'admin') throw ApiError.forbidden();
  await c.deleteOne();
  await FeedbackPost.updateOne({ _id: c.postId }, { $inc: { commentCount: -1 } });
  ok(res, { deleted: true });
}

async function voteComment(req, res) {
  await loadVisible(req);
  ok(res, await toggleVote(FeedbackComment, req.params.commentId, req.user._id));
}

const reportBody = (req) => ({ reporter: req.user, reason: req.body.reason, category: req.body.category || 'other' });

const reportPost = async (req, res) => {
  const post = await loadVisible(req);
  ok(res, await moderation.fileContentReport('post', post, reportBody(req)));
};

const reportComment = async (req, res) => {
  const post = await loadVisible(req);
  const c = await FeedbackComment.findOne({ _id: req.params.commentId, postId: post._id });
  if (!c) throw ApiError.notFound('Comment not found');
  ok(res, await moderation.fileContentReport('comment', c, reportBody(req)));
};

// Admin moderation queue.
async function moderationQueue(req, res) {
  const [posts, comments] = await Promise.all([
    FeedbackPost.find({ $or: [{ 'reports.0': { $exists: true } }, { status: 'hidden' }] }).select('-snapshot').sort({ updatedAt: -1 }).limit(100),
    FeedbackComment.find({ $or: [{ 'reports.0': { $exists: true } }, { hidden: true }] }).sort({ updatedAt: -1 }).limit(100),
  ]);
  ok(res, { posts: posts.map((p) => ({ ...serializePost(p, req.user._id), reports: p.reports })), comments: comments.map((c) => ({ id: String(c._id), postId: String(c.postId), body: c.body, hidden: c.hidden, reports: c.reports })) });
}

// Older moderation endpoint (hide/restore); now goes through the same rules and audit log.
async function moderate(req, res) {
  const { kind, id, action } = req.body;
  await moderation.applyAction({ admin: req.user, targetType: kind, targetId: id, action, note: '' });
  ok(res, { ok: true });
}

module.exports = { list, create, get, updateStatus, remove, vote, comment, deleteComment, voteComment, reportPost, reportComment, moderationQueue, moderate, redact };
