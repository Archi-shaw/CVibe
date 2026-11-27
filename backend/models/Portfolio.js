const mongoose = require('mongoose');

const ProjectSchema = new mongoose.Schema({
  id: { type: String, required: true },
  name: { type: String, maxlength: 120, default: '' },
  description: { type: String, maxlength: 1500, default: '' },
  url: { type: String, maxlength: 500, default: '' },
  repo: { type: String, maxlength: 500, default: '' },
  technologies: { type: [String], default: [] },
  imageFileId: { type: mongoose.Schema.Types.ObjectId, default: null },
}, { _id: false });

const ExperienceSchema = new mongoose.Schema({
  id: { type: String, required: true },
  role: { type: String, maxlength: 120, default: '' },
  organization: { type: String, maxlength: 120, default: '' },
  period: { type: String, maxlength: 60, default: '' },
  summary: { type: String, maxlength: 1000, default: '' },
}, { _id: false });

const PortfolioSchema = new mongoose.Schema({
  userId: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true, unique: true },
  slug: { type: String, required: true, unique: true, lowercase: true, maxlength: 40 },
  published: { type: Boolean, default: false, index: true },
  publishedAt: { type: Date, default: null },
  templateId: { type: String, enum: ['clean', 'bold', 'terminal'], default: 'clean' },
  accentColor: { type: String, default: '#4f46e5' },
  displayName: { type: String, maxlength: 100, default: '' },
  headline: { type: String, maxlength: 160, default: '' },
  bio: { type: String, maxlength: 2000, default: '' },
  location: { type: String, maxlength: 100, default: '' },
  avatarFileId: { type: mongoose.Schema.Types.ObjectId, default: null },
  contactEmail: { type: String, maxlength: 254, default: '' },
  showEmail: { type: Boolean, default: false },
  links: {
    github: { type: String, maxlength: 300, default: '' },
    linkedin: { type: String, maxlength: 300, default: '' },
    website: { type: String, maxlength: 300, default: '' },
  },
  skills: { type: [String], default: [] },
  showSoftSkills: { type: Boolean, default: false },
  // Separate, stricter switch for the self-reported personality snapshot.
  showPersonality: { type: Boolean, default: false },
  projects: { type: [ProjectSchema], default: [] },
  experience: { type: [ExperienceSchema], default: [] },
  sourceResumeId: { type: mongoose.Schema.Types.ObjectId, ref: 'Resume', default: null },
  views: { type: Number, default: 0 },
}, { timestamps: true });

module.exports = mongoose.model('Portfolio', PortfolioSchema);
