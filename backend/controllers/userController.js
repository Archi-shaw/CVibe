const bcrypt = require('bcrypt');
const User = require('../models/User');
const Resume = require('../models/Resume');
const ResumeVersion = require('../models/ResumeVersion');
const JobDescription = require('../models/JobDescription');
const Analysis = require('../models/Analysis');
const JobApplication = require('../models/JobApplication');
const CoverLetter = require('../models/CoverLetter');
const Portfolio = require('../models/Portfolio');
const FeedbackPost = require('../models/FeedbackPost');
const FeedbackComment = require('../models/FeedbackComment');
const Notification = require('../models/Notification');
const Invitation = require('../models/Invitation');
const ApiError = require('../utils/ApiError');
const { ok } = require('../utils/respond');
const { clearSessionCookie } = require('../middlewares/auth');
const { saveFile, deleteFile, deleteFilesOf } = require('../services/storage');
const { detectAllowed } = require('../utils/fileType');

// Soft-skill links must point at entries in the user's own resumes; the label is taken from the
// entry itself, so a link can never claim something the resume does not contain.
async function withVerifiedLinks(userId, skills) {
  const ids = [...new Set(skills.flatMap((s) => (s.links || []).map((l) => String(l.resumeId))))];
  const resumes = ids.length ? await Resume.find({ _id: { $in: ids }, userId }).select('sections') : [];
  const entries = new Map();
  for (const r of resumes) for (const sec of r.sections || []) for (const e of sec.items || []) entries.set(`${r._id}:${e.id}`, [e.title, e.subtitle].filter(Boolean).join(' · ') || sec.title);
  return skills.map((s) => ({
    ...s,
    links: (s.links || []).map((l) => {
      const label = entries.get(`${l.resumeId}:${l.entryId}`);
      if (!label) throw ApiError.badRequest(`“${s.name}” links to an entry that is not in one of your resumes.`);
      return { resumeId: l.resumeId, entryId: l.entryId, label };
    }),
  }));
}

// Experience-like entries from the user's resumes, for linking soft skills to evidence.
async function experienceEntries(req, res) {
  const resumes = await Resume.find({ userId: req.user._id }).select('title sections').limit(50);
  const out = [];
  for (const r of resumes) for (const sec of r.sections || []) {
    if (!['experience', 'projects', 'volunteer', 'research', 'extracurricular', 'achievements'].includes(sec.type)) continue;
    for (const e of sec.items || []) if (e.title || e.subtitle) out.push({ resumeId: String(r._id), resumeTitle: r.title, entryId: e.id, label: [e.title, e.subtitle].filter(Boolean).join(' · '), section: sec.title });
  }
  ok(res, out.slice(0, 300));
}

async function updateProfile(req, res) {
  const u = req.user;
  const b = req.body;
  for (const k of ['name', 'headline', 'location', 'phone', 'bio', 'targetRole', 'careerStage', 'recruiterVisible', 'onboardingCompleted', 'emailReminders', 'timeZone']) if (b[k] !== undefined) u[k] = b[k];
  if (b.softSkills !== undefined) u.softSkills = await withVerifiedLinks(u._id, b.softSkills);
  if (b.personality !== undefined) {
    const cur = u.personality?.toObject?.() ?? {};
    u.personality = { mbti: { ...cur.mbti, ...b.personality.mbti }, bigFive: { ...cur.bigFive, ...b.personality.bigFive }, other: b.personality.other ?? cur.other ?? [] };
  }
  if (b.links) u.links = { ...u.links?.toObject?.() ?? u.links, ...b.links };
  if (b.reminderPrefs) for (const [k, v] of Object.entries(b.reminderPrefs)) u.reminderPrefs[k] = v;
  if (b.recruiterProfile && u.role === 'recruiter') {
    // Field-by-field so verification state is never overwritten; a new company needs re-verification.
    const rp = u.recruiterProfile;
    const { company, title } = b.recruiterProfile;
    if (company !== undefined && company !== rp.company) {
      rp.company = company;
      if (['verified', 'pending'].includes(rp.verificationStatus)) {
        rp.verificationStatus = 'unverified';
        rp.verificationNote = 'Your company changed, so your employer needs to be verified again.';
        rp.verifiedAt = null;
      }
    }
    if (title !== undefined) rp.title = title;
  }
  await u.save();
  ok(res, { user: u.toPublicJSON() });
}

// The user's reminder settings and their last reminder emails (status only, no message content).
async function reminders(req, res) {
  const ReminderDelivery = require('../models/ReminderDelivery');
  const { isConfigured } = require('../services/mailer');
  const recent = await ReminderDelivery.find({ userId: req.user._id }).sort({ createdAt: -1 }).limit(10);
  ok(res, {
    emailReminders: req.user.emailReminders, timeZone: req.user.timeZone, reminderPrefs: req.user.reminderPrefs, emailConfigured: isConfigured(),
    recent: recent.map((d) => ({ status: d.status, items: d.items.length, error: d.error || null, at: d.createdAt })),
  });
}

async function uploadAvatar(req, res) {
  if (!req.file) throw ApiError.badRequest('No image uploaded');
  const check = detectAllowed(req.file, ['png', 'jpeg', 'webp']);
  if (!check.ok) throw ApiError.unsupported('Profile pictures must be PNG, JPEG or WebP images.');
  const old = req.user.avatarFileId;
  // Avatars are shown on public portfolios, so they are marked public.
  req.user.avatarFileId = await saveFile(req.file.buffer, { filename: `avatar.${check.type}`, contentType: check.mime, ownerId: req.user._id, kind: 'avatar', isPublic: true });
  await req.user.save();
  if (old) await deleteFile(old);
  ok(res, { user: req.user.toPublicJSON() });
}

async function removeAvatar(req, res) {
  if (req.user.avatarFileId) await deleteFile(req.user.avatarFileId);
  req.user.avatarFileId = null;
  req.user.profileImageUrl = null;
  await req.user.save();
  ok(res, { user: req.user.toPublicJSON() });
}

// Permanently deletes the account and every record the user owns.
async function deleteAccount(req, res) {
  const user = await User.findById(req.user._id).select('+password');
  if (!(await bcrypt.compare(req.body.password, user.password))) throw ApiError.badRequest('Password is incorrect');
  const userId = user._id;
  const posts = await FeedbackPost.find({ userId }).select('_id');
  await Promise.all([
    Resume.deleteMany({ userId }), ResumeVersion.deleteMany({ userId }), JobDescription.deleteMany({ userId }),
    Analysis.deleteMany({ userId }), JobApplication.deleteMany({ userId }), CoverLetter.deleteMany({ userId }),
    Portfolio.deleteMany({ userId }), FeedbackComment.deleteMany({ $or: [{ userId }, { postId: { $in: posts.map((p) => p._id) } }] }),
    FeedbackPost.deleteMany({ userId }), Notification.deleteMany({ userId }),
    Invitation.deleteMany({ $or: [{ recruiterId: userId }, { candidateId: userId }] }),
    deleteFilesOf(userId),
  ]);
  await FeedbackPost.updateMany({ upvotes: userId }, { $pull: { upvotes: userId }, $inc: { upvoteCount: -1 } });
  await User.deleteOne({ _id: userId });
  clearSessionCookie(res);
  ok(res, { deleted: true });
}

// GDPR-style export of everything we store for the user.
async function exportData(req, res) {
  const userId = req.user._id;
  const [resumes, versions, jobs, analyses, applications, letters, portfolio] = await Promise.all([
    Resume.find({ userId }).lean(), ResumeVersion.find({ userId }).lean(), JobDescription.find({ userId }).lean(),
    Analysis.find({ userId }).lean(), JobApplication.find({ userId }).lean(), CoverLetter.find({ userId }).lean(), Portfolio.findOne({ userId }).lean(),
  ]);
  res.setHeader('Content-Disposition', 'attachment; filename="cvibe-export.json"');
  ok(res, { exportedAt: new Date(), user: req.user.toPublicJSON(), resumes, versions, jobs, analyses, applications, coverLetters: letters, portfolio });
}

module.exports = { updateProfile, uploadAvatar, removeAvatar, deleteAccount, exportData, reminders, experienceEntries };
