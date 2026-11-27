const mongoose = require('mongoose');

const STATUSES = ['saved', 'applied', 'assessment', 'interview', 'shortlisted', 'offer', 'rejected', 'withdrawn'];

const JobApplicationSchema = new mongoose.Schema({
  userId: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true, index: true },
  company: { type: String, required: true, maxlength: 160 },
  title: { type: String, required: true, maxlength: 160 },
  status: { type: String, enum: STATUSES, default: 'saved' },
  jobDescriptionId: { type: mongoose.Schema.Types.ObjectId, ref: 'JobDescription', default: null },
  jobDescription: { type: String, maxlength: 30000, default: '' },
  jobUrl: { type: String, maxlength: 500, default: '' },
  location: { type: String, maxlength: 160, default: '' },
  salaryMin: { type: Number, default: null },
  salaryMax: { type: Number, default: null },
  currency: { type: String, maxlength: 8, default: 'USD' },
  appliedAt: { type: Date, default: null },
  interviewAt: { type: Date, default: null },
  followUpAt: { type: Date, default: null },
  // The interviewAt/followUpAt value an email reminder was last sent for; a new date re-arms it.
  remindersSent: {
    interviewAt: { type: Date, default: null },
    followUpAt: { type: Date, default: null },
  },
  resumeId: { type: mongoose.Schema.Types.ObjectId, ref: 'Resume', default: null },
  resumeVersionId: { type: mongoose.Schema.Types.ObjectId, ref: 'ResumeVersion', default: null },
  coverLetterId: { type: mongoose.Schema.Types.ObjectId, ref: 'CoverLetter', default: null },
  notes: { type: String, maxlength: 5000, default: '' },
  statusHistory: [{ status: { type: String, enum: STATUSES }, at: { type: Date, default: Date.now }, note: { type: String, maxlength: 300, default: '' }, _id: false }],
}, { timestamps: true });

JobApplicationSchema.index({ userId: 1, status: 1 });
JobApplicationSchema.index({ userId: 1, interviewAt: 1 });

module.exports = mongoose.model('JobApplication', JobApplicationSchema);
module.exports.STATUSES = STATUSES;
