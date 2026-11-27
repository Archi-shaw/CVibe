const mongoose = require('mongoose');

const EntrySchema = new mongoose.Schema({
  id: { type: String, required: true },
  title: { type: String, default: '' },
  subtitle: { type: String, default: '' },
  location: { type: String, default: '' },
  startDate: { type: String, default: '' },
  endDate: { type: String, default: '' },
  current: { type: Boolean, default: false },
  url: { type: String, default: '' },
  description: { type: String, default: '' },
  bullets: { type: [String], default: [] },
  tags: { type: [String], default: [] },
  kind: { type: String, default: '' },
}, { _id: false });

const SectionSchema = new mongoose.Schema({
  id: { type: String, required: true },
  type: { type: String, required: true },
  title: { type: String, default: '' },
  visible: { type: Boolean, default: true },
  items: { type: [EntrySchema], default: [] },
}, { _id: false });

const ResumeSchema = new mongoose.Schema({
  userId: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true, index: true },
  title: { type: String, required: true, maxlength: 120 },
  schemaVersion: { type: Number, default: 2 },
  templateId: { type: String, default: 'minimal' },
  style: {
    accentColor: { type: String, default: '#4f46e5' },
    fontFamily: { type: String, default: 'sans' },
    density: { type: String, default: 'comfortable' },
    pageSize: { type: String, default: 'A4' },
    showPhoto: { type: Boolean, default: false },
  },
  personal: {
    fullName: String, headline: String, email: String, phone: String, location: String,
    website: String, linkedin: String, github: String, photoUrl: String,
  },
  summary: { type: String, default: '' },
  sections: { type: [SectionSchema], default: [] },
  targetRole: { type: String, default: '', maxlength: 120 },
  source: {
    kind: { type: String, enum: ['scratch', 'import', 'duplicate', 'version'], default: 'scratch' },
    fileName: String,
    method: String,
  },
  lastScore: { type: Number, default: null },
  // --- Legacy (pre-2.0) fields, kept so old documents can be migrated on read. ---
  thumbnailLinks: String,
  template: { theme: String, colorPaletes: [String] },
  profileinfo: { profilePreviewUrl: String, name: String, designation: String, summary: String },
  contactinfo: { email: String, phone: String, location: String, linkedin: String, github: String, website: String },
  workexperience: [{ company: String, role: String, startDate: String, endDate: String, description: String }],
  education: [{ degree: String, instituition: String, startDate: String, endDate: String }],
  skills: [{ name: String, progress: Number }],
  projects: [{ title: String, description: String, github: String, livedemo: String }],
  certifications: [{ title: String, issuer: String, year: Number }],
  languages: [{ name: String, progress: Number }],
  interest: [String],
}, { timestamps: true });

ResumeSchema.index({ userId: 1, updatedAt: -1 });

module.exports = mongoose.model('Resume', ResumeSchema);
