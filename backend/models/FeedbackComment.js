const mongoose = require('mongoose');

const FeedbackCommentSchema = new mongoose.Schema({
  postId: { type: mongoose.Schema.Types.ObjectId, ref: 'FeedbackPost', required: true, index: true },
  userId: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true },
  authorName: { type: String, default: '' },
  body: { type: String, required: true, maxlength: 3000 },
  upvotes: { type: [mongoose.Schema.Types.ObjectId], default: [] },
  upvoteCount: { type: Number, default: 0 },
  hidden: { type: Boolean, default: false },
  reports: [{ userId: mongoose.Schema.Types.ObjectId, reason: { type: String, maxlength: 300 }, at: { type: Date, default: Date.now }, _id: false }],
}, { timestamps: true });

module.exports = mongoose.model('FeedbackComment', FeedbackCommentSchema);
