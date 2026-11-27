const mongoose = require('mongoose');

// Saved resume-quality and job-match reports.
const AnalysisSchema = new mongoose.Schema({
  userId: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true, index: true },
  kind: { type: String, enum: ['resume', 'match'], required: true },
  resumeId: { type: mongoose.Schema.Types.ObjectId, ref: 'Resume', required: true },
  resumeTitle: { type: String, default: '' },
  versionId: { type: mongoose.Schema.Types.ObjectId, ref: 'ResumeVersion', default: null },
  jobId: { type: mongoose.Schema.Types.ObjectId, ref: 'JobDescription', default: null },
  jobTitle: { type: String, default: '' },
  score: { type: Number, required: true },
  report: { type: mongoose.Schema.Types.Mixed, required: true },
  ai: { type: mongoose.Schema.Types.Mixed, default: null },
}, { timestamps: true });

AnalysisSchema.index({ userId: 1, kind: 1, createdAt: -1 });

module.exports = mongoose.model('Analysis', AnalysisSchema);
