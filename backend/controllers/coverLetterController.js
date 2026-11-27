const CoverLetter = require('../models/CoverLetter');
const Resume = require('../models/Resume');
const JobDescription = require('../models/JobDescription');
const JobApplication = require('../models/JobApplication');
const ApiError = require('../utils/ApiError');
const { ok, created } = require('../utils/respond');

const serialize = (c) => ({ id: String(c._id), title: c.title, resumeId: c.resumeId ? String(c.resumeId) : null, jobDescriptionId: c.jobDescriptionId ? String(c.jobDescriptionId) : null, company: c.company, position: c.position, tone: c.tone, content: c.content, generated: c.generated, createdAt: c.createdAt, updatedAt: c.updatedAt });

async function assertLinks(userId, b) {
  if (b.resumeId && !(await Resume.exists({ _id: b.resumeId, userId }))) throw ApiError.badRequest('Linked resume not found');
  if (b.jobDescriptionId && !(await JobDescription.exists({ _id: b.jobDescriptionId, userId }))) throw ApiError.badRequest('Linked job description not found');
}

async function list(req, res) {
  const items = await CoverLetter.find({ userId: req.user._id }).sort({ updatedAt: -1 });
  ok(res, items.map((c) => ({ ...serialize(c), content: undefined, preview: c.content.slice(0, 180) })));
}

async function create(req, res) {
  await assertLinks(req.user._id, req.body);
  const c = await CoverLetter.create({ ...req.body, userId: req.user._id, generated: Boolean(req.body.generated) });
  created(res, serialize(c));
}

async function getOwned(req) {
  const c = await CoverLetter.findOne({ _id: req.params.id, userId: req.user._id });
  if (!c) throw ApiError.notFound('Cover letter not found');
  return c;
}

async function get(req, res) { ok(res, serialize(await getOwned(req))); }

async function update(req, res) {
  const c = await getOwned(req);
  await assertLinks(req.user._id, req.body);
  Object.assign(c, req.body);
  await c.save();
  ok(res, serialize(c));
}

async function duplicate(req, res) {
  const c = await getOwned(req);
  const copy = await CoverLetter.create({ ...serialize(c), id: undefined, _id: undefined, title: `${c.title} (copy)`.slice(0, 160), userId: req.user._id });
  created(res, serialize(copy));
}

async function remove(req, res) {
  const c = await getOwned(req);
  await JobApplication.updateMany({ userId: req.user._id, coverLetterId: c._id }, { $set: { coverLetterId: null } });
  await c.deleteOne();
  ok(res, { deleted: true });
}

module.exports = { list, create, get, update, duplicate, remove };
