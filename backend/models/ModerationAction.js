const mongoose = require('mongoose');

// Audit log of moderation decisions. actorId is null for automatic actions (auto-hide).
const ModerationActionSchema = new mongoose.Schema({
  actorId: { type: mongoose.Schema.Types.ObjectId, ref: 'User', default: null },
  targetType: { type: String, enum: ['post', 'comment', 'user'], required: true },
  targetId: { type: mongoose.Schema.Types.ObjectId, required: true },
  action: { type: String, enum: ['auto-hide', 'hide', 'restore', 'resolve', 'dismiss', 'suspend', 'unsuspend'], required: true },
  note: { type: String, maxlength: 500, default: '' },
  reportCount: { type: Number, default: 0 },
}, { timestamps: { createdAt: true, updatedAt: false } });

ModerationActionSchema.index({ targetType: 1, targetId: 1, createdAt: -1 });

module.exports = mongoose.model('ModerationAction', ModerationActionSchema);
