const express = require('express');
const { z } = require('zod');
const validate = require('../middlewares/validate');
const { protect, optionalAuth, requireRole } = require('../middlewares/auth');
const { documentUpload, imageUpload } = require('../middlewares/upload');
const limits = require('../middlewares/rateLimits');
const v = require('../validators/misc');
const authV = require('../validators/auth');
const resumeV = require('../validators/resume');
const { objectId, optionalId, optionalDate } = require('../validators/common');
const { CATEGORIES: REPORT_CATEGORIES } = require('../models/Report');

const auth = require('../controllers/authController');
const users = require('../controllers/userController');
const files = require('../controllers/fileController');
const resumes = require('../controllers/resumeController');
const jobs = require('../controllers/jobController');
const analysis = require('../controllers/analysisController');
const aiC = require('../controllers/aiController');
const apps = require('../controllers/applicationController');
const letters = require('../controllers/coverLetterController');
const portfolio = require('../controllers/portfolioController');
const analytics = require('../controllers/analyticsController');
const abTesting = require('../controllers/abController');
const community = require('../controllers/communityController');
const recruiter = require('../controllers/recruiterController');
const notifications = require('../controllers/notificationController');
const contact = require('../controllers/contactController');
const admin = require('../controllers/adminController');
const { BULLET_STYLES, TONES, FRAMING_KINDS, ROLE_FAMILIES, REWRITE_MODES, REWRITE_TONES } = require('../ai/tasks');

const r = express.Router();
const s = (max) => z.string().max(max).optional().default('');

// ---- Health & public
r.get('/health', (req, res) => res.json({ data: { status: 'ok', time: new Date().toISOString() } }));
r.get('/public/portfolio/:slug', limits.publicLimiter, portfolio.getPublic);
r.get('/files/:id', optionalAuth, files.getFile);
r.post('/contact', limits.contactLimiter, optionalAuth, validate({ body: z.object({ name: z.string().trim().min(1).max(100), email: z.string().trim().email().max(254), topic: z.enum(['general', 'support', 'feedback', 'privacy', 'partnership']).default('general'), message: z.string().trim().min(10, 'Message must be at least 10 characters').max(4000) }) }), contact.submit);

// ---- Auth
r.get('/auth/csrf', auth.csrf);
r.post('/auth/register', limits.authLimiter, validate({ body: authV.register }), auth.register);
r.post('/auth/login', limits.authLimiter, validate({ body: authV.login }), auth.login);
r.post('/auth/logout', auth.logout);
r.post('/auth/forgot-password', limits.passwordResetLimiter, validate({ body: authV.forgot }), auth.forgotPassword);
r.post('/auth/reset-password', limits.authLimiter, validate({ body: authV.reset }), auth.resetPassword);
r.get('/auth/me', protect, auth.me);
// Returns { user: null } instead of 401 so the SPA can check for a session without console errors.
r.get('/auth/session', optionalAuth, (req, res) => res.json({ data: { user: req.user ? req.user.toPublicJSON() : null } }));
r.post('/auth/logout-all', protect, auth.logoutAll);
r.post('/auth/change-password', protect, limits.authLimiter, validate({ body: authV.changePassword }), auth.changePassword);

// Everything below requires a session.
r.use(protect);

// ---- Account
r.patch('/users/me', validate({ body: v.profile , partial: true }), users.updateProfile);
r.post('/users/me/avatar', limits.uploadLimiter, imageUpload.single('image'), users.uploadAvatar);
r.delete('/users/me/avatar', users.removeAvatar);
r.get('/users/me/export', users.exportData);
r.get('/users/me/reminders', users.reminders);
r.get('/users/me/experience-entries', users.experienceEntries);
r.delete('/users/me', validate({ body: authV.deleteAccount }), users.deleteAccount);

// ---- Resumes & versions
r.get('/resumes', resumes.list);
r.post('/resumes', validate({ body: resumeV.create }), resumes.create);
r.post('/resumes/import/parse', limits.uploadLimiter, documentUpload.single('file'), resumes.parseUpload);
r.get('/resumes/:id', resumes.get);
r.get('/resumes/:id/pdf', limits.exportLimiter, resumes.exportPdf);
r.put('/resumes/:id', validate({ body: resumeV.update , partial: true }), resumes.update);
r.delete('/resumes/:id', resumes.remove);
r.post('/resumes/:id/duplicate', resumes.duplicate);
r.get('/resumes/:id/versions', resumes.listVersions);
r.post('/resumes/:id/versions', validate({ body: resumeV.version }), resumes.createVersion);
r.get('/resumes/:id/versions/compare', resumes.compareVersions);
r.get('/resumes/:id/versions/:versionId', resumes.getVersion);
r.post('/resumes/:id/versions/:versionId/restore', resumes.restoreVersion);
r.post('/resumes/:id/versions/:versionId/duplicate', resumes.duplicateVersion);
r.delete('/resumes/:id/versions/:versionId', resumes.deleteVersion);

// ---- Job descriptions
r.get('/jobs', jobs.list);
r.post('/jobs', limits.aiLimiter, validate({ body: v.job }), jobs.create);
r.post('/jobs/preview', limits.aiLimiter, validate({ body: z.object({ text: z.string().min(50).max(30000), title: s(160) }) }), jobs.preview);
r.post('/jobs/extract-text', limits.uploadLimiter, documentUpload.single('file'), jobs.extractText);
r.get('/jobs/:id', jobs.get);
r.put('/jobs/:id', limits.aiLimiter, validate({ body: v.job.partial() , partial: true }), jobs.update);
r.delete('/jobs/:id', jobs.remove);

// ---- Analysis & matching
const target = { resumeId: objectId, versionId: optionalId, includeAI: z.boolean().optional().default(false), save: z.boolean().optional().default(true) };
r.post('/analysis/resume', limits.aiLimiter, validate({ body: z.object(target) }), analysis.analyzeResume);
r.post('/analysis/match', limits.aiLimiter, validate({ body: z.object({ ...target, jobId: optionalId, jobText: z.string().max(30000).optional(), jobTitle: s(160) }) }), analysis.matchJob);
r.get('/analysis', analysis.list);
r.get('/analysis/:id', analysis.get);
r.delete('/analysis/:id', analysis.remove);

// ---- Server capabilities (which optional integrations are configured; never the secrets)
r.get('/capabilities', aiC.capabilities);

// ---- AI assistants
r.get('/ai/status', aiC.status);
r.post('/ai/bullets', limits.aiLimiter, validate({ body: z.object({ jobTitle: s(160), company: s(160), description: z.string().trim().min(10, 'Describe what you worked on (at least 10 characters)').max(2000), responsibilities: s(2000), technologies: s(500), achievements: s(1000), current: z.boolean().optional().default(false), styles: z.array(z.enum(BULLET_STYLES)).max(6).optional() }) }), aiC.bullets);
r.post('/ai/cover-letter', limits.aiLimiter, validate({ body: z.object({ resumeId: objectId, jobId: optionalId, jobText: s(30000), company: s(160), position: s(160), tone: z.enum(TONES).default('professional'), section: z.enum(['opening', 'body', 'closing']).optional(), existing: s(20000) }) }), aiC.coverLetter);
r.post('/ai/summary', limits.aiLimiter, validate({ body: z.object({ resumeId: objectId, versionId: optionalId, roleFamily: z.enum(ROLE_FAMILIES), customRole: s(120), extraContext: s(1500) }) }), aiC.summary);
r.post('/ai/rewrite', limits.aiLimiter, validate({ body: z.object({ text: z.string().trim().min(3, 'Enter the text to rewrite').max(2000), mode: z.enum(REWRITE_MODES), tone: z.enum(REWRITE_TONES).optional(), context: z.object({ section: s(40), role: s(120), kind: z.enum(['bullet', 'paragraph']).optional() }).optional() }) }), aiC.rewrite);
r.post('/ai/frame-experience', limits.aiLimiter, validate({ body: z.object({ kind: z.enum(FRAMING_KINDS), description: z.string().trim().min(10).max(3000), startDate: s(20), endDate: s(20) }) }), aiC.frameExperience);

// ---- Cover letters
r.get('/cover-letters', letters.list);
r.post('/cover-letters', validate({ body: v.coverLetter.extend({ generated: z.boolean().optional() }) }), letters.create);
r.get('/cover-letters/:id', letters.get);
r.put('/cover-letters/:id', validate({ body: v.coverLetter.partial() , partial: true }), letters.update);
r.post('/cover-letters/:id/duplicate', letters.duplicate);
r.delete('/cover-letters/:id', letters.remove);

// ---- Applications
r.get('/applications', apps.list);
r.get('/applications/upcoming', apps.upcoming);
r.post('/applications', validate({ body: v.application }), apps.create);
r.get('/applications/:id', apps.get);
r.patch('/applications/:id', validate({ body: v.applicationUpdate.extend({ statusNote: z.string().max(300).optional(), appliedAt: optionalDate, interviewAt: optionalDate, followUpAt: optionalDate }) , partial: true }), apps.update);
r.delete('/applications/:id', apps.remove);

// ---- Portfolio
r.get('/portfolio', portfolio.get);
r.put('/portfolio', validate({ body: v.portfolio , partial: true }), portfolio.update);
r.get('/portfolio/slug-available', portfolio.checkSlug);
r.post('/portfolio/from-resume/:resumeId', portfolio.generateFromResume);
r.post('/portfolio/image', limits.uploadLimiter, imageUpload.single('image'), portfolio.uploadImage);
r.post('/portfolio/publish', (req, res) => portfolio.setPublished(req, res, true));
r.post('/portfolio/unpublish', (req, res) => portfolio.setPublished(req, res, false));

// ---- Analytics & notifications
r.get('/analytics', analytics.overview);
r.get('/ab/versions', abTesting.versions);
r.get('/ab/compare', abTesting.compare);
r.get('/notifications', notifications.list);
r.post('/notifications/read', notifications.markRead);
r.post('/notifications/:id/read', notifications.markRead);

// ---- Community feedback
const reportBody = validate({ body: z.object({ reason: z.string().trim().min(3, 'Tell us briefly what is wrong').max(300), category: z.enum(REPORT_CATEGORIES).optional() }) });
r.get('/community', community.list);
r.post('/community', validate({ body: z.object({ resumeId: objectId, title: z.string().trim().min(3).max(140), question: s(1500), targetRole: s(120), anonymous: z.boolean().default(true) }) }), community.create);
r.get('/community/moderation', requireRole('admin'), community.moderationQueue);
r.post('/community/moderation', requireRole('admin'), validate({ body: z.object({ kind: z.enum(['post', 'comment']), id: objectId, action: z.enum(['hide', 'restore']) }) }), community.moderate);
r.get('/community/:id', community.get);
r.patch('/community/:id', community.updateStatus);
r.delete('/community/:id', community.remove);
r.post('/community/:id/vote', community.vote);
r.post('/community/:id/report', reportBody, community.reportPost);
r.post('/community/:id/comments', validate({ body: z.object({ body: z.string().trim().min(2).max(3000) }) }), community.comment);
r.delete('/community/:id/comments/:commentId', community.deleteComment);
r.post('/community/:id/comments/:commentId/vote', community.voteComment);
r.post('/community/:id/comments/:commentId/report', reportBody, community.reportComment);

// ---- Recruiter mode & invitations (discovery and contact need a verified employer)
const recruiterOnly = requireRole('recruiter', 'admin');
const verified = recruiter.requireVerifiedRecruiter;
r.post('/recruiter/verification', requireRole('recruiter'), validate({ body: z.object({ company: z.string().trim().min(1, 'Company is required').max(120), title: s(120), website: z.string().trim().url('Enter your company website, e.g. https://example.com').max(300).refine((u) => /^https?:\/\//i.test(u), 'Use an http(s) URL'), linkedin: z.union([z.string().trim().url().max(300).refine((u) => /^https?:\/\//i.test(u)), z.literal('')]).optional().default(''), verificationMessage: s(1000) }) }), recruiter.requestVerification);
r.get('/recruiter/candidates', recruiterOnly, verified, recruiter.search);
r.get('/recruiter/candidates/:id', recruiterOnly, verified, recruiter.candidate);
r.get('/recruiter/invitations', recruiterOnly, recruiter.sentInvitations);
r.post('/recruiter/invitations', recruiterOnly, verified, validate({ body: z.object({ candidateId: objectId, company: z.string().trim().min(1).max(160), role: z.string().trim().min(1).max(160), message: z.string().trim().min(10).max(2000), proposedTime: optionalDate }) }), recruiter.invite);
r.get('/invitations', recruiter.myInvitations);
r.post('/invitations/:id/report', reportBody, recruiter.reportInvitation);
r.post('/invitations/:id/respond', validate({ body: z.object({ status: z.enum(['accepted', 'declined']), response: s(1000) }) }), recruiter.respond);

// ---- Admin console (moderation itself lives under /community/moderation)
const adminOnly = requireRole('admin');
r.get('/admin/overview', adminOnly, admin.overview);
r.get('/admin/recruiters', adminOnly, admin.recruiters);
r.post('/admin/recruiters/:id/verification', adminOnly, validate({ body: z.object({ status: z.enum(['verified', 'rejected']), note: s(500) }) }), admin.setVerification);
r.get('/admin/messages', adminOnly, admin.messages);
r.get('/admin/messages/:id', adminOnly, admin.message);
r.get('/admin/reports', adminOnly, admin.reports);
r.get('/admin/reports/:type/:id', adminOnly, admin.reportDetail);
r.post('/admin/reports/:type/:id/actions', adminOnly, validate({ body: z.object({ action: z.enum(['hide', 'restore', 'resolve', 'dismiss', 'suspend', 'unsuspend']), note: s(500) }) }), admin.moderate);
r.get('/admin/email', adminOnly, admin.emailStatus);
r.post('/admin/email/test', adminOnly, admin.sendTestEmail);
r.post('/admin/reminders/run', adminOnly, admin.runReminders);
r.patch('/admin/messages/:id', adminOnly, validate({ body: z.object({ read: z.boolean(), archived: z.boolean(), responseStatus: z.enum(['pending', 'responded', 'not-needed']), adminNote: z.string().max(1000) }).partial() }), admin.updateMessage);

module.exports = r;
