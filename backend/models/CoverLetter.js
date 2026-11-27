const mongoose = require('mongoose');

const CoverLetterSchema = new mongoose.Schema({
  userId: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true, index: true },
  title: { type: String, required: true, maxlength: 160 },
  resumeId: { type: mongoose.Schema.Types.ObjectId, ref: 'Resume', default: null },
  jobDescriptionId: { type: mongoose.Schema.Types.ObjectId, ref: 'JobDescription', default: null },
  company: { type: String, maxlength: 160, default: '' },
  position: { type: String, maxlength: 160, default: '' },
  tone: { type: String, enum: ['formal', 'professional', 'confident', 'enthusiastic', 'concise'], default: 'professional' },
  content: { type: String, maxlength: 20000, default: '' },
  generated: { type: Boolean, default: false },
}, { timestamps: true });

CoverLetterSchema.index({ userId: 1, updatedAt: -1 });

module.exports = mongoose.model('CoverLetter', CoverLetterSchema);
