const mongoose = require('mongoose');

// Immutable snapshot of a resume's full content at a point in time.
const ResumeVersionSchema = new mongoose.Schema({
  userId: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true, index: true },
  resumeId: { type: mongoose.Schema.Types.ObjectId, ref: 'Resume', required: true },
  name: { type: String, required: true, maxlength: 120 },
  note: { type: String, maxlength: 500, default: '' },
  auto: { type: Boolean, default: false },
  snapshot: { type: mongoose.Schema.Types.Mixed, required: true },
  score: { type: Number, default: null },
}, { timestamps: { createdAt: true, updatedAt: false } });

ResumeVersionSchema.index({ resumeId: 1, createdAt: -1 });

module.exports = mongoose.model('ResumeVersion', ResumeVersionSchema);
