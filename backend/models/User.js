const mongoose = require('mongoose');

const SoftSkillSchema = new mongoose.Schema({
  name: { type: String, required: true, maxlength: 60 },
  level: { type: Number, min: 1, max: 5, required: true },
  evidence: { type: String, maxlength: 300, default: '' },
  // Experience or project entries (in the user's own resumes) that show this skill. Private.
  links: [{ resumeId: { type: mongoose.Schema.Types.ObjectId, ref: 'Resume' }, entryId: { type: String, maxlength: 64 }, label: { type: String, maxlength: 160 }, _id: false }],
}, { _id: false });

const MBTI_TYPES = ['INTJ', 'INTP', 'ENTJ', 'ENTP', 'INFJ', 'INFP', 'ENFJ', 'ENFP', 'ISTJ', 'ISFJ', 'ESTJ', 'ESFJ', 'ISTP', 'ISFP', 'ESTP', 'ESFP'];
const score = { type: Number, min: 0, max: 100, default: null };

// Self-reported assessment results the user typed in. CVibe never infers personality.
const PersonalitySchema = new mongoose.Schema({
  mbti: { code: { type: String, enum: ['', ...MBTI_TYPES], default: '' }, source: { type: String, maxlength: 120, default: '' }, takenAt: { type: Date, default: null } },
  bigFive: { openness: score, conscientiousness: score, extraversion: score, agreeableness: score, neuroticism: score, source: { type: String, maxlength: 120, default: '' }, takenAt: { type: Date, default: null } },
  other: [{ name: { type: String, maxlength: 80 }, result: { type: String, maxlength: 200 }, source: { type: String, maxlength: 120, default: '' }, _id: false }],
}, { _id: false });

const UserSchema = new mongoose.Schema({
  name: { type: String, required: true, trim: true, maxlength: 100 },
  email: { type: String, required: true, unique: true, lowercase: true, trim: true, maxlength: 254 },
  password: { type: String, required: true, select: false },
  role: { type: String, enum: ['user', 'recruiter', 'admin'], default: 'user', index: true },
  // Legacy avatar URL from the pre-2.0 app; new avatars use avatarFileId (GridFS).
  profileImageUrl: { type: String, default: null },
  avatarFileId: { type: mongoose.Schema.Types.ObjectId, default: null },
  headline: { type: String, maxlength: 140, default: '' },
  location: { type: String, maxlength: 100, default: '' },
  phone: { type: String, maxlength: 40, default: '' },
  bio: { type: String, maxlength: 1000, default: '' },
  links: {
    website: { type: String, maxlength: 300, default: '' },
    linkedin: { type: String, maxlength: 300, default: '' },
    github: { type: String, maxlength: 300, default: '' },
  },
  targetRole: { type: String, maxlength: 120, default: '' },
  careerStage: { type: String, enum: ['', 'student', 'graduate', 'early', 'mid', 'senior', 'career-change', 'returning'], default: '' },
  softSkills: { type: [SoftSkillSchema], default: [] },
  personality: { type: PersonalitySchema, default: () => ({}) },
  // Recruiters can only discover users who opt in AND have a published portfolio.
  recruiterVisible: { type: Boolean, default: false, index: true },
  recruiterProfile: {
    company: { type: String, maxlength: 120, default: '' },
    title: { type: String, maxlength: 120, default: '' },
    website: { type: String, maxlength: 300, default: '' },
    linkedin: { type: String, maxlength: 300, default: '' },
    verificationMessage: { type: String, maxlength: 1000, default: '' },
    // Employer verification is reviewed by an admin. Only verified recruiters can search for,
    // view or invite candidates.
    verificationStatus: { type: String, enum: ['unverified', 'pending', 'verified', 'rejected'], default: 'unverified' },
    verificationNote: { type: String, maxlength: 500, default: '' },
    verificationRequestedAt: { type: Date, default: null },
    verifiedAt: { type: Date, default: null },
  },
  onboardingCompleted: { type: Boolean, default: false },
  // Opt-in email reminders for interviews and follow-ups; times are formatted in timeZone.
  emailReminders: { type: Boolean, default: false, index: true },
  timeZone: { type: String, maxlength: 64, default: '' },
  reminderPrefs: {
    interviews: { type: Boolean, default: true },
    followUps: { type: Boolean, default: true },
    // How long before an interview the reminder goes out.
    interviewLeadHours: { type: Number, enum: [2, 24, 48], default: 24 },
    // "immediate": as soon as an item is due (hourly sweep). "daily": one digest at dailyHour local time.
    frequency: { type: String, enum: ['immediate', 'daily'], default: 'immediate' },
    dailyHour: { type: Number, min: 0, max: 23, default: 8 },
  },
  lastReminderDigestAt: { type: Date, default: null },
  // Suspended accounts (admin moderation) cannot sign in and receive no email.
  accountStatus: { type: String, enum: ['active', 'suspended'], default: 'active', index: true },
  suspension: {
    reason: { type: String, maxlength: 500, default: '' },
    at: { type: Date, default: null },
  },
  tokenVersion: { type: Number, default: 0 },
  resetPasswordTokenHash: { type: String, select: false, default: null },
  resetPasswordExpires: { type: Date, select: false, default: null },
  lastLoginAt: { type: Date, default: null },
}, { timestamps: true });

UserSchema.methods.toPublicJSON = function toPublicJSON() {
  return {
    id: String(this._id),
    name: this.name,
    email: this.email,
    role: this.role,
    avatarUrl: this.avatarFileId ? `/api/files/${this.avatarFileId}` : this.profileImageUrl || null,
    headline: this.headline,
    location: this.location,
    phone: this.phone,
    bio: this.bio,
    links: this.links,
    targetRole: this.targetRole,
    careerStage: this.careerStage,
    softSkills: this.softSkills,
    personality: this.personality,
    recruiterVisible: this.recruiterVisible,
    recruiterProfile: this.recruiterProfile,
    onboardingCompleted: this.onboardingCompleted,
    emailReminders: this.emailReminders,
    timeZone: this.timeZone,
    reminderPrefs: this.reminderPrefs,
    createdAt: this.createdAt,
  };
};

module.exports = mongoose.model('User', UserSchema);
module.exports.MBTI_TYPES = MBTI_TYPES;
