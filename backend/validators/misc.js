const { z, objectId, optionalId, optionalDate, text, url } = require('./common');
const { MBTI_TYPES } = require('../models/User');
const { STATUSES } = require('../models/JobApplication');

const job = z.object({
  title: z.string().trim().min(1, 'Job title is required').max(160),
  company: text(160), location: text(160), url,
  text: z.string().trim().min(50, 'Paste the full job description (at least 50 characters)').max(30000),
});

const appBase = {
  company: z.string().trim().min(1, 'Company is required').max(160),
  title: z.string().trim().min(1, 'Job title is required').max(160),
  status: z.enum(STATUSES).optional().default('saved'),
  jobDescriptionId: optionalId,
  jobDescription: text(30000), jobUrl: url, location: text(160),
  salaryMin: z.number().nonnegative().nullable().optional().default(null),
  salaryMax: z.number().nonnegative().nullable().optional().default(null),
  currency: z.string().max(8).optional().default('USD'),
  appliedAt: optionalDate, interviewAt: optionalDate, followUpAt: optionalDate,
  resumeId: optionalId, resumeVersionId: optionalId, coverLetterId: optionalId,
  notes: text(5000),
};
const application = z.object(appBase).refine((a) => a.salaryMin == null || a.salaryMax == null || a.salaryMin <= a.salaryMax, { message: 'Minimum salary must not exceed maximum', path: ['salaryMin'] });
const applicationUpdate = z.object(Object.fromEntries(Object.entries(appBase).map(([k, v]) => [k, v.optional()]))).partial();

const coverLetter = z.object({
  title: z.string().trim().min(1).max(160),
  resumeId: optionalId, jobDescriptionId: optionalId,
  company: text(160), position: text(160),
  tone: z.enum(['formal', 'professional', 'confident', 'enthusiastic', 'concise']).optional().default('professional'),
  content: text(20000),
});

const SLUG_RE = /^[a-z0-9](?:[a-z0-9-]{1,38}[a-z0-9])$/;
const portfolio = z.object({
  slug: z.string().trim().toLowerCase().regex(SLUG_RE, 'Use 3–40 lowercase letters, numbers or hyphens'),
  templateId: z.enum(['clean', 'bold', 'terminal']),
  accentColor: z.string().regex(/^#[0-9a-fA-F]{6}$/),
  displayName: text(100), headline: text(160), bio: text(2000), location: text(100),
  contactEmail: z.union([z.string().email().max(254), z.literal('')]).optional().default(''),
  showEmail: z.boolean(), showSoftSkills: z.boolean(), showPersonality: z.boolean(),
  links: z.object({ github: url, linkedin: url, website: url }),
  skills: z.array(z.string().max(60)).max(60),
  projects: z.array(z.object({ id: z.string().min(1).max(64), name: text(120), description: text(1500), url, repo: url, technologies: z.array(z.string().max(60)).max(20).default([]), imageFileId: optionalId })).max(24),
  experience: z.array(z.object({ id: z.string().min(1).max(64), role: text(120), organization: text(120), period: text(60), summary: text(1000) })).max(20),
}).partial();

const profile = z.object({
  name: z.string().trim().min(1).max(100),
  headline: text(140), location: text(100), phone: text(40), bio: text(1000), targetRole: text(120),
  careerStage: z.enum(['', 'student', 'graduate', 'early', 'mid', 'senior', 'career-change', 'returning']),
  links: z.object({ website: url, linkedin: url, github: url }),
  softSkills: z.array(z.object({
    name: z.string().trim().min(1).max(60), level: z.number().int().min(1).max(5), evidence: text(300),
    links: z.array(z.object({ resumeId: objectId, entryId: z.string().min(1).max(64) })).max(5).optional().default([]),
  })).max(15),
  personality: z.object({
    mbti: z.object({ code: z.enum(['', ...MBTI_TYPES]), source: text(120), takenAt: optionalDate }).partial(),
    bigFive: z.object({ ...Object.fromEntries(['openness', 'conscientiousness', 'extraversion', 'agreeableness', 'neuroticism'].map((k) => [k, z.number().int().min(0).max(100).nullable()])), source: text(120), takenAt: optionalDate }).partial(),
    other: z.array(z.object({ name: z.string().trim().min(1).max(80), result: z.string().trim().min(1).max(200), source: text(120) })).max(5),
  }).partial(),
  recruiterVisible: z.boolean(),
  recruiterProfile: z.object({ company: text(120), title: text(120) }),
  onboardingCompleted: z.boolean(),
  emailReminders: z.boolean(),
  reminderPrefs: z.object({
    interviews: z.boolean(), followUps: z.boolean(),
    interviewLeadHours: z.union([z.literal(2), z.literal(24), z.literal(48)]),
    frequency: z.enum(['immediate', 'daily']), dailyHour: z.number().int().min(0).max(23),
  }).partial(),
  timeZone: z.string().max(64).refine((tz) => { if (!tz) return true; try { new Intl.DateTimeFormat('en-US', { timeZone: tz }); return true; } catch { return false; } }, 'Unknown time zone'),
}).partial();

module.exports = { job, application, applicationUpdate, coverLetter, portfolio, profile, SLUG_RE };
