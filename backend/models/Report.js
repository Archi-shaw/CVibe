const mongoose = require('mongoose');

const CATEGORIES = ['spam', 'harassment', 'inappropriate', 'privacy', 'impersonation', 'other'];

// A user's report about a community post, a comment, or another user (e.g. a recruiter's
// invitation). Admins resolve or dismiss reports; every decision is also in ModerationAction.
const ReportSchema = new mongoose.Schema({
  targetType: { type: String, enum: ['post', 'comment', 'user'], required: true },
  targetId: { type: mongoose.Schema.Types.ObjectId, required: true },
  targetUserId: { type: mongoose.Schema.Types.ObjectId, ref: 'User', default: null },
  postId: { type: mongoose.Schema.Types.ObjectId, ref: 'FeedbackPost', default: null },
  context: { type: String, maxlength: 60, default: '' },
  reporterId: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true },
  category: { type: String, enum: CATEGORIES, default: 'other' },
  reason: { type: String, required: true, maxlength: 300 },
  status: { type: String, enum: ['open', 'resolved', 'dismissed'], default: 'open' },
  resolution: {
    action: { type: String, maxlength: 30, default: '' },
    note: { type: String, maxlength: 500, default: '' },
    by: { type: mongoose.Schema.Types.ObjectId, ref: 'User', default: null },
    at: { type: Date, default: null },
  },
}, { timestamps: true });

ReportSchema.index({ status: 1, createdAt: -1 });
ReportSchema.index({ targetType: 1, targetId: 1 });
ReportSchema.index({ reporterId: 1, targetType: 1, targetId: 1 });

module.exports = mongoose.model('Report', ReportSchema);
module.exports.CATEGORIES = CATEGORIES;
