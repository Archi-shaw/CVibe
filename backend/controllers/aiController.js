const ai = require('../ai/provider');
const aiTasks = require('../ai/tasks');
const { ok } = require('../utils/respond');
const { getOwnedResume, contentOf } = require('../services/resumeService');
const { getOwnedJob } = require('./jobController');
const { resumeForAI } = require('../ai/resumeContext');
const ResumeVersion = require('../models/ResumeVersion');
const ApiError = require('../utils/ApiError');
const { embeddingStatus } = require('../services/embeddings');
const { isConfigured: mailConfigured } = require('../services/mailer');
const { status: pdfStatus } = require('../services/pdf/renderer');
const { isAvailable: ocrAvailable } = require('../services/parsing/ocr');

function status(req, res) {
  ok(res, { ...ai.status(), embeddings: embeddingStatus() });
}

function capabilities(req, res) {
  ok(res, { ai: ai.status(), embeddings: embeddingStatus(), email: { configured: mailConfigured() }, pdf: pdfStatus(), ocr: { available: ocrAvailable() } });
}

async function bullets(req, res) {
  ok(res, await aiTasks.generateBullets(req.body));
}

async function frameExperience(req, res) {
  ok(res, await aiTasks.frameExperience(req.body));
}

async function coverLetter(req, res) {
  const { resumeId, jobId, jobText, company, position, tone, section, existing } = req.body;
  const resume = await getOwnedResume(req.user._id, resumeId);
  let jt = jobText || '';
  let comp = company; let pos = position;
  if (jobId) {
    const job = await getOwnedJob(req.user._id, jobId);
    jt = job.text; comp = comp || job.company; pos = pos || job.title;
  }
  if (section && !existing) throw ApiError.badRequest('Existing letter text is required to regenerate a section');
  const content = contentOf(resume);
  const out = await aiTasks.writeCoverLetter({ resumeText: resumeForAI(content, { includeName: true }), jobText: jt, company: comp, position: pos, tone, candidateName: content.personal?.fullName || req.user.name, section, existing });
  ok(res, { ...out, company: comp || '', position: pos || '' });
}

// Resume content for AI: the owned resume, or one of its immutable versions.
async function ownedContent(req, resumeId, versionId) {
  const resume = await getOwnedResume(req.user._id, resumeId);
  if (!versionId) return contentOf(resume);
  const v = await ResumeVersion.findOne({ _id: versionId, resumeId: resume._id, userId: req.user._id });
  if (!v) throw ApiError.notFound('Version not found');
  return v.snapshot;
}

async function summary(req, res) {
  const { resumeId, versionId, roleFamily, customRole, extraContext } = req.body;
  if (roleFamily === 'other' && !customRole) throw ApiError.badRequest('Describe the role you are targeting');
  const content = await ownedContent(req, resumeId, versionId);
  ok(res, await aiTasks.generateSummary({ resumeText: resumeForAI(content), roleFamily, customRole, extraContext }));
}

async function rewrite(req, res) {
  ok(res, await aiTasks.rewriteText(req.body));
}

module.exports = { status, capabilities, bullets, frameExperience, coverLetter, summary, rewrite };
