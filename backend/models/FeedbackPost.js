const mongoose = require('mongoose');

// A resume explicitly shared to the community for feedback. Stores a redacted snapshot so later
// edits (and private contact details) never leak into the shared copy.
const FeedbackPostSchema = new mongoose.Schema({
  userId: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true, index: true },
  resumeId: { type: mongoose.Schema.Types.ObjectId, ref: 'Resume', default: null },
  anonymous: { type: Boolean, default: true },
  authorName: { type: String, default: '' },
  title: { type: String, required: true, maxlength: 140 },
  question: { type: String, maxlength: 1500, default: '' },
  targetRole: { type: String, maxlength: 120, default: '' },
  snapshot: { type: mongoose.Schema.Types.Mixed, required: true },
  status: { type: String, enum: ['open', 'closed', 'hidden'], default: 'open', index: true },
  upvotes: { type: [mongoose.Schema.Types.ObjectId], default: [] },
  upvoteCount: { type: Number, default: 0 },
  commentCount: { type: Number, default: 0 },
  reports: [{ userId: mongoose.Schema.Types.ObjectId, reason: { type: String, maxlength: 300 }, at: { type: Date, default: Date.now }, _id: false }],
}, { timestamps: true });

FeedbackPostSchema.index({ status: 1, createdAt: -1 });

module.exports = mongoose.model('FeedbackPost', FeedbackPostSchema);
