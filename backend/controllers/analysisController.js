const Analysis = require('../models/Analysis');
const Resume = require('../models/Resume');
const ApiError = require('../utils/ApiError');
const { ok, created, paginate } = require('../utils/respond');
const { getOwnedResume, contentOf } = require('../services/resumeService');
const { getOwnedJob } = require('./jobController');
const { scoreResume, matchResumeToJob, parseJobDescription } = require('../utils/shared');
const ResumeVersion = require('../models/ResumeVersion');
const ai = require('../ai/provider');
const aiTasks = require('../ai/tasks');
const { alignResponsibilities } = require('../services/semantic');
const { resumeForAI } = require('../ai/resumeContext');

async function resolveContent(req, resumeId, versionId) {
  const resume = await getOwnedResume(req.user._id, resumeId);
  if (!versionId) return { resume, content: contentOf(resume), version: null };
  const v = await ResumeVersion.findOne({ _id: versionId, resumeId: resume._id, userId: req.user._id });
  if (!v) throw ApiError.notFound('Version not found');
  return { resume, content: v.snapshot, version: v };
}

// Deterministic resume quality analysis, optionally with AI qualitative review.
async function analyzeResume(req, res) {
  const { resumeId, versionId, includeAI, save } = req.body;
  const { resume, content, version } = await resolveContent(req, resumeId, versionId);
  const report = scoreResume(content);
  let aiReview = null;
  let aiError = null;
  if (includeAI) {
    if (!ai.isConfigured()) aiError = 'AI review is not configured on this server. The scored checks above are fully deterministic and unaffected.';
    else {
      try {
        aiReview = await aiTasks.reviewResume({ resumeText: resumeForAI(content), targetRole: content.targetRole, heuristicSummary: report.improvements.slice(0, 6).map((i) => `- ${i.label}: ${i.suggestion}`).join('\n') });
      } catch (err) { aiError = err.message; }
    }
  }
  let saved = null;
  if (save !== false) {
    saved = await Analysis.create({ userId: req.user._id, kind: 'resume', resumeId: resume._id, resumeTitle: resume.title, versionId: version?._id || null, score: report.score, report, ai: aiReview });
    await Resume.updateOne({ _id: resume._id }, { $set: { lastScore: report.score } }, { timestamps: false });
  }
  created(res, { id: saved ? String(saved._id) : null, report, ai: aiReview, aiError });
}

// Resume ↔ job match. Accepts a saved job (jobId) or ad-hoc text.
async function matchJob(req, res) {
  const { resumeId, versionId, jobId, jobText, jobTitle, includeAI, save } = req.body;
  const { resume, content, version } = await resolveContent(req, resumeId, versionId);
  let job = null;
  let requirements;
  let text = jobText;
  let title = jobTitle;
  if (jobId) {
    job = await getOwnedJob(req.user._id, jobId);
    requirements = job.requirements || parseJobDescription(job.text, { title: job.title });
    text = job.text; title = job.title;
  } else {
    if (!text || text.trim().length < 50) throw ApiError.badRequest('Provide a saved job or paste a job description (at least 50 characters).');
    requirements = parseJobDescription(text, { title });
  }
  const semantic = await alignResponsibilities(content, requirements);
  const report = matchResumeToJob(content, requirements, new Date(), { semantic });
  report.requirements = requirements;
  let aiAdvice = null;
  let aiError = null;
  if (includeAI) {
    if (!ai.isConfigured()) aiError = 'AI tailoring suggestions are not configured on this server. The compatibility score above is deterministic and unaffected.';
    else {
      try {
        aiAdvice = await aiTasks.tailorAdvice({
          resumeText: resumeForAI(content), jobText: text,
          matched: report.requiredSkills.filter((s) => s.status === 'matched').map((s) => s.skill),
          missing: report.requiredSkills.filter((s) => s.status !== 'matched').map((s) => s.skill),
        });
      } catch (err) { aiError = err.message; }
    }
  }
  let saved = null;
  if (save !== false) {
    saved = await Analysis.create({ userId: req.user._id, kind: 'match', resumeId: resume._id, resumeTitle: resume.title, versionId: version?._id || null, jobId: job?._id || null, jobTitle: title || job?.title || 'Untitled job', score: report.score, report, ai: aiAdvice });
  }
  created(res, { id: saved ? String(saved._id) : null, report, ai: aiAdvice, aiError });
}

async function list(req, res) {
  const { limit, skip, page } = paginate(req.query);
  const filter = { userId: req.user._id };
  if (req.query.kind) filter.kind = req.query.kind;
  if (req.query.resumeId) filter.resumeId = req.query.resumeId;
  if (req.query.jobId) filter.jobId = req.query.jobId;
  const [items, total] = await Promise.all([
    Analysis.find(filter).sort({ createdAt: -1 }).skip(skip).limit(limit).select('kind resumeId resumeTitle versionId jobId jobTitle score createdAt'),
    Analysis.countDocuments(filter),
  ]);
  ok(res, items.map((a) => ({ id: String(a._id), kind: a.kind, resumeId: a.resumeId, resumeTitle: a.resumeTitle, versionId: a.versionId, jobId: a.jobId, jobTitle: a.jobTitle, score: a.score, createdAt: a.createdAt })), { total, page, limit });
}

async function get(req, res) {
  const a = await Analysis.findOne({ _id: req.params.id, userId: req.user._id });
  if (!a) throw ApiError.notFound('Report not found');
  ok(res, { id: String(a._id), kind: a.kind, resumeId: a.resumeId, resumeTitle: a.resumeTitle, versionId: a.versionId, jobId: a.jobId, jobTitle: a.jobTitle, score: a.score, report: a.report, ai: a.ai, createdAt: a.createdAt });
}

async function remove(req, res) {
  const r = await Analysis.deleteOne({ _id: req.params.id, userId: req.user._id });
  if (!r.deletedCount) throw ApiError.notFound('Report not found');
  ok(res, { deleted: true });
}

module.exports = { analyzeResume, matchJob, list, get, remove };
