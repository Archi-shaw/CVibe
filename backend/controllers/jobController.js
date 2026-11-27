const JobDescription = require('../models/JobDescription');
const Analysis = require('../models/Analysis');
const ApiError = require('../utils/ApiError');
const { ok, created, paginate } = require('../utils/respond');
const { parseJobDescription, mergeRequirements } = require('../utils/shared');
const { extractDocumentText, ocrWarnings } = require('../services/parsing/extractText');
const { categorizeJob } = require('../services/jobCategory');
const { escapeRegex } = require('../utils/sanitize');
const ai = require('../ai/provider');
const aiTasks = require('../ai/tasks');
const logger = require('../utils/logger');

const serialize = (j) => ({ id: String(j._id), title: j.title, company: j.company, location: j.location, url: j.url, text: j.text, requirements: j.requirements, category: j.category, createdAt: j.createdAt, updatedAt: j.updatedAt });

// Heuristic extraction always runs; AI enrichment is added when requested and configured.
async function analyzeRequirements(text, title, useAI) {
  const heuristic = parseJobDescription(text, { title });
  if (!useAI) return { requirements: heuristic, aiError: null };
  if (!ai.isConfigured()) return { requirements: heuristic, aiError: 'AI extraction is not configured; showing built-in extraction only.' };
  try {
    const out = await aiTasks.extractJob({ text, title });
    return { requirements: mergeRequirements(heuristic, out), aiError: null };
  } catch (err) {
    logger.warn('AI job extraction failed', { code: err.code });
    return { requirements: heuristic, aiError: `${err.message} Showing built-in extraction only.` };
  }
}

async function getOwnedJob(userId, id) {
  const j = await JobDescription.findOne({ _id: id, userId });
  if (!j) throw ApiError.notFound('Job description not found');
  return j;
}

async function list(req, res) {
  const { limit, skip, page } = paginate(req.query, { defaultLimit: 50 });
  const filter = { userId: req.user._id };
  if (req.query.q) filter.$or = [{ title: new RegExp(escapeRegex(req.query.q), 'i') }, { company: new RegExp(escapeRegex(req.query.q), 'i') }];
  const [items, total] = await Promise.all([JobDescription.find(filter).sort({ updatedAt: -1 }).skip(skip).limit(limit), JobDescription.countDocuments(filter)]);
  const lastScores = await Analysis.aggregate([{ $match: { userId: req.user._id, kind: 'match', jobId: { $in: items.map((i) => i._id) } } }, { $sort: { createdAt: -1 } }, { $group: { _id: '$jobId', score: { $first: '$score' }, at: { $first: '$createdAt' } } }]);
  const sm = new Map(lastScores.map((s) => [String(s._id), s]));
  ok(res, items.map((j) => ({ ...serialize(j), text: undefined, lastMatch: sm.get(String(j._id)) ? { score: sm.get(String(j._id)).score, at: sm.get(String(j._id)).at } : null })), { total, page, limit });
}

async function create(req, res) {
  const { requirements, aiError } = await analyzeRequirements(req.body.text, req.body.title, req.query.ai === 'true');
  const job = await JobDescription.create({ ...req.body, userId: req.user._id, requirements, category: categorizeJob(req.body.title, req.body.text) });
  created(res, { ...serialize(job), aiError });
}

async function get(req, res) {
  ok(res, serialize(await getOwnedJob(req.user._id, req.params.id)));
}

async function update(req, res) {
  const job = await getOwnedJob(req.user._id, req.params.id);
  const textChanged = req.body.text !== undefined && req.body.text !== job.text;
  Object.assign(job, req.body);
  let aiError = null;
  if (textChanged || req.query.reextract === 'true') {
    ({ requirements: job.requirements, aiError } = await analyzeRequirements(job.text, job.title, req.query.ai === 'true'));
  }
  job.category = categorizeJob(job.title, job.text);
  await job.save();
  ok(res, { ...serialize(job), aiError });
}

async function remove(req, res) {
  const job = await getOwnedJob(req.user._id, req.params.id);
  await Analysis.updateMany({ userId: req.user._id, jobId: job._id }, { $set: { jobId: null } });
  await job.deleteOne();
  ok(res, { deleted: true });
}

async function extractText(req, res) {
  const { text, type, ocr } = await extractDocumentText(req.file);
  ok(res, { text, fileType: type, fileName: req.file.originalname, ocr, warnings: ocrWarnings(ocr) });
}

// Preview extraction without saving.
async function preview(req, res) {
  const { requirements, aiError } = await analyzeRequirements(req.body.text, req.body.title, req.query.ai === 'true');
  ok(res, { requirements, aiError });
}

module.exports = { list, create, get, update, remove, extractText, preview, getOwnedJob, serialize };
