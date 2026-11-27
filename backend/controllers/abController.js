// Resume A/B testing: compare two resume versions on the outcomes recorded for applications sent
// with each. All counts come from the user's own tracker data.
const mongoose = require('mongoose');
const ResumeVersion = require('../models/ResumeVersion');
const JobApplication = require('../models/JobApplication');
const ApiError = require('../utils/ApiError');
const { ok } = require('../utils/respond');
const ab = require('../services/abTesting');

async function versions(req, res) {
  const list = await ResumeVersion.find({ userId: req.user._id }).sort({ createdAt: -1 }).limit(300).select('name resumeId auto createdAt').populate('resumeId', 'title');
  const apps = await JobApplication.find({ userId: req.user._id, resumeVersionId: { $ne: null } }).select('resumeVersionId status statusHistory');
  const byVersion = new Map();
  for (const a of apps) {
    const k = String(a.resumeVersionId);
    const e = byVersion.get(k) || { linked: 0, submitted: 0 };
    e.linked += 1; if (ab.outcomeOf(a).submitted) e.submitted += 1;
    byVersion.set(k, e);
  }
  ok(res, list.map((v) => ({ id: String(v._id), name: v.name, auto: v.auto, resumeId: v.resumeId ? String(v.resumeId._id) : null, resumeTitle: v.resumeId?.title || '(deleted resume)', createdAt: v.createdAt, ...(byVersion.get(String(v._id)) || { linked: 0, submitted: 0 }) })));
}

const appRow = (a) => ({ id: String(a._id), company: a.company, title: a.title, status: a.status, appliedAt: a.appliedAt, stage: ab.outcomeOf(a).stage });

async function side(userId, versionId) {
  if (!mongoose.isValidObjectId(versionId)) throw ApiError.badRequest('Choose two saved resume versions');
  const v = await ResumeVersion.findOne({ _id: versionId, userId }).populate('resumeId', 'title');
  if (!v) throw ApiError.notFound('Version not found');
  const apps = await JobApplication.find({ userId, resumeVersionId: v._id }).sort({ appliedAt: -1, createdAt: -1 });
  return { version: { id: String(v._id), name: v.name, resumeId: v.resumeId ? String(v.resumeId._id) : null, resumeTitle: v.resumeId?.title || '', createdAt: v.createdAt }, ...ab.summarize(apps), applications: apps.map(appRow) };
}

async function compare(req, res) {
  const { a, b } = req.query;
  if (!a || !b || a === b) throw ApiError.badRequest('Choose two different resume versions');
  const [A, B] = await Promise.all([side(req.user._id, a), side(req.user._id, b)]);
  const unlinked = await JobApplication.find({ userId: req.user._id, resumeVersionId: null }).sort({ createdAt: -1 }).limit(100);
  ok(res, { a: A, b: B, test: ab.compare(A, B, { a: A.version.name, b: B.version.name }), unlinked: unlinked.filter((x) => ab.outcomeOf(x).submitted || x.status === 'saved').map(appRow) });
}

module.exports = { versions, compare };
