const mongoose = require('mongoose');
const JobApplication = require('../models/JobApplication');
const Resume = require('../models/Resume');
const ResumeVersion = require('../models/ResumeVersion');
const CoverLetter = require('../models/CoverLetter');
const JobDescription = require('../models/JobDescription');
const ApiError = require('../utils/ApiError');
const { ok, created, paginate } = require('../utils/respond');
const { escapeRegex } = require('../utils/sanitize');
const { STATUSES } = JobApplication;

// Linked records must belong to the same user.
async function assertLinksOwned(userId, b) {
  const checks = [
    [b.resumeId, Resume, 'resume'], [b.coverLetterId, CoverLetter, 'cover letter'], [b.jobDescriptionId, JobDescription, 'job description'],
  ];
  for (const [id, Model, label] of checks) if (id && !(await Model.exists({ _id: id, userId }))) throw ApiError.badRequest(`Linked ${label} not found`);
  if (b.resumeVersionId) {
    const v = await ResumeVersion.findOne({ _id: b.resumeVersionId, userId });
    if (!v) throw ApiError.badRequest('Linked resume version not found');
    if (b.resumeId && String(v.resumeId) !== String(b.resumeId)) throw ApiError.badRequest('That version belongs to a different resume');
    if (!b.resumeId) b.resumeId = v.resumeId;
  }
}

const populate = (q) => q.populate('resumeId', 'title').populate('resumeVersionId', 'name').populate('coverLetterId', 'title');

function serialize(a) {
  const o = a.toObject ? a.toObject() : a;
  const ref = (x, f) => (x && typeof x === 'object' && x._id ? { id: String(x._id), [f]: x[f] } : x ? { id: String(x) } : null);
  return {
    id: String(o._id), company: o.company, title: o.title, status: o.status, jobDescriptionId: o.jobDescriptionId ? String(o.jobDescriptionId) : null,
    jobDescription: o.jobDescription, jobUrl: o.jobUrl, location: o.location, salaryMin: o.salaryMin, salaryMax: o.salaryMax, currency: o.currency,
    appliedAt: o.appliedAt, interviewAt: o.interviewAt, followUpAt: o.followUpAt, notes: o.notes, statusHistory: o.statusHistory,
    resume: ref(o.resumeId, 'title'), resumeVersion: ref(o.resumeVersionId, 'name'), coverLetter: ref(o.coverLetterId, 'title'),
    createdAt: o.createdAt, updatedAt: o.updatedAt,
  };
}

const SORTS = { updated: { updatedAt: -1 }, applied: { appliedAt: -1 }, company: { company: 1 }, interview: { interviewAt: 1 }, created: { createdAt: -1 } };

async function list(req, res) {
  const { limit, skip, page } = paginate(req.query, { defaultLimit: 200, maxLimit: 500 });
  const filter = { userId: req.user._id };
  if (req.query.status && STATUSES.includes(req.query.status)) filter.status = req.query.status;
  if (req.query.q) {
    const re = new RegExp(escapeRegex(req.query.q), 'i');
    filter.$or = [{ company: re }, { title: re }, { location: re }, { notes: re }];
  }
  if (req.query.resumeId && mongoose.isValidObjectId(req.query.resumeId)) filter.resumeId = req.query.resumeId;
  const [items, total] = await Promise.all([
    populate(JobApplication.find(filter).sort(SORTS[req.query.sort] || SORTS.updated).skip(skip).limit(limit)),
    JobApplication.countDocuments(filter),
  ]);
  ok(res, items.map(serialize), { total, page, limit });
}

async function create(req, res) {
  const b = req.body;
  if (b.jobDescriptionId) {
    const jd = await JobDescription.findOne({ _id: b.jobDescriptionId, userId: req.user._id });
    if (!jd) throw ApiError.badRequest('Linked job description not found');
    b.jobDescription = b.jobDescription || jd.text;
    b.jobUrl = b.jobUrl || jd.url;
    b.location = b.location || jd.location;
  }
  await assertLinksOwned(req.user._id, b);
  if (b.status !== 'saved' && !b.appliedAt) b.appliedAt = new Date();
  const app = await JobApplication.create({ ...b, userId: req.user._id, statusHistory: [{ status: b.status, at: new Date() }] });
  created(res, serialize(await populate(JobApplication.findById(app._id))));
}

async function getOwned(req) {
  const a = await JobApplication.findOne({ _id: req.params.id, userId: req.user._id });
  if (!a) throw ApiError.notFound('Application not found');
  return a;
}

async function get(req, res) {
  await getOwned(req);
  ok(res, serialize(await populate(JobApplication.findById(req.params.id))));
}

async function update(req, res) {
  const a = await getOwned(req);
  const b = req.body;
  await assertLinksOwned(req.user._id, { ...b, resumeId: b.resumeId !== undefined ? b.resumeId : a.resumeId });
  if (b.status && b.status !== a.status) {
    a.statusHistory.push({ status: b.status, at: new Date(), note: b.statusNote || '' });
    if (!a.appliedAt && b.status !== 'saved') a.appliedAt = new Date();
  }
  Object.assign(a, b);
  await a.save();
  ok(res, serialize(await populate(JobApplication.findById(a._id))));
}

async function remove(req, res) {
  const a = await getOwned(req);
  await a.deleteOne();
  ok(res, { deleted: true });
}

// Upcoming interviews and follow-ups (next N days, default 14).
async function upcoming(req, res) {
  const days = Math.min(90, Math.max(1, parseInt(req.query.days, 10) || 14));
  const now = new Date();
  const until = new Date(now.getTime() + days * 864e5);
  const [interviews, followUps] = await Promise.all([
    JobApplication.find({ userId: req.user._id, interviewAt: { $gte: new Date(now.getTime() - 3600e3), $lte: until }, status: { $nin: ['rejected', 'withdrawn'] } }).sort({ interviewAt: 1 }).limit(20),
    JobApplication.find({ userId: req.user._id, followUpAt: { $lte: until }, status: { $nin: ['rejected', 'withdrawn', 'offer'] } }).sort({ followUpAt: 1 }).limit(20),
  ]);
  ok(res, {
    interviews: interviews.map((a) => ({ id: String(a._id), company: a.company, title: a.title, at: a.interviewAt, status: a.status })),
    followUps: followUps.map((a) => ({ id: String(a._id), company: a.company, title: a.title, at: a.followUpAt, overdue: a.followUpAt < now, status: a.status })),
  });
}

module.exports = { list, create, get, update, remove, upcoming, serialize };
