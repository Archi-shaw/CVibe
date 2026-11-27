const Resume = require('../models/Resume');
const ResumeVersion = require('../models/ResumeVersion');
const Analysis = require('../models/Analysis');
const JobApplication = require('../models/JobApplication');
const ApiError = require('../utils/ApiError');
const { ok, created } = require('../utils/respond');
const { serializeResume, contentOf, getOwnedResume, upgradeIfLegacy, computeScore } = require('../services/resumeService');
const { blankResume, makeId, migrateLegacyResume, structuredDiff } = require('../utils/shared');
const { extractDocumentText, ocrWarnings } = require('../services/parsing/extractText');
const { renderResumePdf } = require('../services/pdf/renderer');
const { findFile, openDownload } = require('../services/storage');
const { parseResumeText } = require('../services/parsing/resumeParser');
const ai = require('../ai/provider');
const aiTasks = require('../ai/tasks');
const { diffResumes } = require('../utils/diff');
const logger = require('../utils/logger');

// Ensure every section/entry has an id (imported or AI data may not).
function withIds(sections = []) {
  return sections.map((s) => ({ ...s, id: s.id || makeId('s'), items: (s.items || []).map((e) => ({ ...e, id: e.id || makeId('e') })) }));
}

async function list(req, res) {
  const docs = await Resume.find({ userId: req.user._id }).sort({ updatedAt: -1 });
  const items = [];
  for (const d of docs) {
    const doc = d.schemaVersion >= 2 ? d : await upgradeIfLegacy(d);
    const s = serializeResume(doc);
    items.push({ id: s.id, title: s.title, templateId: s.templateId, accentColor: s.style?.accentColor, headline: s.personal?.headline, fullName: s.personal?.fullName, targetRole: s.targetRole, lastScore: s.lastScore, sectionCount: s.sections.length, updatedAt: s.updatedAt, createdAt: s.createdAt });
  }
  const versionCounts = await ResumeVersion.aggregate([{ $match: { userId: req.user._id } }, { $group: { _id: '$resumeId', n: { $sum: 1 } } }]);
  const vc = new Map(versionCounts.map((v) => [String(v._id), v.n]));
  ok(res, items.map((i) => ({ ...i, versionCount: vc.get(i.id) || 0 })));
}

async function create(req, res) {
  const base = blankResume(req.body.title);
  const data = { ...base, ...req.body, sections: withIds(req.body.sections || base.sections), style: { ...base.style, ...(req.body.style || {}) }, personal: { ...base.personal, ...(req.body.personal || {}) } };
  // New resumes default the contact block to the user's profile.
  if (!data.personal.fullName) data.personal.fullName = req.user.name;
  if (!data.personal.email) data.personal.email = req.user.email;
  const doc = await Resume.create({
    ...data,
    userId: req.user._id,
    source: req.body.sourceFileName ? { kind: 'import', fileName: req.body.sourceFileName, method: req.body.sourceMethod || 'heuristic' } : { kind: 'scratch' },
    lastScore: computeScore(data),
  });
  created(res, serializeResume(doc));
}

async function get(req, res) {
  ok(res, serializeResume(await getOwnedResume(req.user._id, req.params.id)));
}

async function update(req, res) {
  const doc = await getOwnedResume(req.user._id, req.params.id);
  const b = req.body;
  for (const k of ['title', 'templateId', 'summary', 'targetRole']) if (b[k] !== undefined) doc[k] = b[k];
  if (b.personal) doc.personal = { ...(doc.personal?.toObject?.() || {}), ...b.personal };
  if (b.style) doc.style = { ...(doc.style?.toObject?.() || {}), ...b.style };
  if (b.sections) doc.sections = withIds(b.sections);
  doc.lastScore = computeScore(contentOf(doc));
  await doc.save();
  ok(res, serializeResume(doc));
}

async function remove(req, res) {
  const doc = await getOwnedResume(req.user._id, req.params.id);
  await Promise.all([
    ResumeVersion.deleteMany({ resumeId: doc._id, userId: req.user._id }),
    Analysis.deleteMany({ resumeId: doc._id, userId: req.user._id }),
    JobApplication.updateMany({ resumeId: doc._id, userId: req.user._id }, { $set: { resumeId: null, resumeVersionId: null } }),
  ]);
  await doc.deleteOne();
  ok(res, { deleted: true });
}

async function duplicate(req, res) {
  const doc = await getOwnedResume(req.user._id, req.params.id);
  const content = contentOf(doc);
  const copy = await Resume.create({ ...content, title: `${content.title} (copy)`.slice(0, 120), userId: req.user._id, source: { kind: 'duplicate' }, lastScore: doc.lastScore });
  created(res, serializeResume(copy));
}

// The user's own uploaded photo as a data URL, so the offline PDF renderer can show it. Anything
// else (another user's file, an external URL) is dropped rather than fetched.
async function embeddablePhoto(userId, photoUrl) {
  const m = /^\/api\/files\/([a-f0-9]{24})$/.exec(String(photoUrl || ''));
  if (!m) return '';
  const file = await findFile(m[1]);
  if (!file || file.metadata?.ownerId !== String(userId) || file.length > 3 * 1024 * 1024) return '';
  const type = file.metadata?.contentType || '';
  if (!/^image\/(png|jpeg|webp)$/.test(type)) return '';
  const chunks = [];
  await new Promise((resolve, reject) => openDownload(file._id).on('data', (d) => chunks.push(d)).on('end', resolve).on('error', reject));
  return `data:${type};base64,${Buffer.concat(chunks).toString('base64')}`;
}

const pdfName = (title) => (String(title || 'resume').normalize('NFKD').replace(/[^\w\s-]/g, '').trim().replace(/[\s-]+/g, '-').slice(0, 80) || 'resume');

// Server-rendered PDF of the draft, or of a saved version (?version=<id>).
async function exportPdf(req, res) {
  const resume = await getOwnedResume(req.user._id, req.params.id);
  let content = contentOf(resume);
  let name = resume.title;
  if (req.query.version) {
    const v = await ResumeVersion.findOne({ _id: req.query.version, resumeId: resume._id, userId: req.user._id });
    if (!v) throw ApiError.notFound('Version not found');
    content = v.snapshot; name = `${resume.title} - ${v.name}`;
  }
  const personal = { ...(content.personal || {}) };
  personal.photoUrl = content.style?.showPhoto ? await embeddablePhoto(req.user._id, personal.photoUrl) : '';
  const pdf = await renderResumePdf({ ...content, personal }, { title: name });
  const file = `${pdfName(name)}.pdf`;
  res.setHeader('Content-Type', 'application/pdf');
  res.setHeader('Content-Disposition', `${req.query.disposition === 'inline' ? 'inline' : 'attachment'}; filename="${file}"; filename*=UTF-8''${encodeURIComponent(file)}`);
  res.setHeader('Cache-Control', 'no-store');
  res.setHeader('Content-Length', pdf.length);
  // A CSP with object-src 'none' stops Chrome's built-in PDF viewer, so the inline preview would be
  // blank. CSP adds nothing to a binary PDF; framing stays same-origin only (X-Frame-Options).
  res.removeHeader('Content-Security-Policy');
  res.setHeader('X-Frame-Options', 'SAMEORIGIN');
  res.end(pdf);
}

// Parse an uploaded PDF/DOCX into structured data for review. Nothing is persisted here.
async function parseUpload(req, res) {
  const { text, type, ocr } = await extractDocumentText(req.file);
  const useAI = String(req.query.ai || req.body?.ai || '') === 'true';
  const heuristic = parseResumeText(text);
  let parsed = heuristic;
  let method = 'heuristic';
  let aiError = null;
  if (useAI) {
    if (!ai.isConfigured()) {
      aiError = 'AI parsing is not configured on this server; used the built-in parser instead.';
    } else {
      try {
        const out = await aiTasks.structureResume({ text });
        parsed = { personal: { ...heuristic.personal, ...Object.fromEntries(Object.entries(out.personal).filter(([, v]) => v)) }, summary: out.summary || heuristic.summary, sections: withIds(out.sections), warnings: [] };
        method = 'ai';
      } catch (err) {
        logger.warn('AI resume parse failed; falling back', { code: err.code });
        aiError = `${err.message} Used the built-in parser instead.`;
      }
    }
  }
  ok(res, { fileName: req.file.originalname, fileType: type, method, aiError, text, ocr, parsed: { ...parsed, sections: withIds(parsed.sections) }, warnings: [...ocrWarnings(ocr), ...(parsed.warnings || [])] });
}

// ---- Versions (immutable snapshots) ----
async function listVersions(req, res) {
  const resume = await getOwnedResume(req.user._id, req.params.id);
  const versions = await ResumeVersion.find({ resumeId: resume._id, userId: req.user._id }).sort({ createdAt: -1 }).select('-snapshot');
  const usage = await JobApplication.aggregate([{ $match: { userId: req.user._id, resumeVersionId: { $in: versions.map((v) => v._id) } } }, { $group: { _id: '$resumeVersionId', n: { $sum: 1 } } }]);
  const um = new Map(usage.map((u) => [String(u._id), u.n]));
  ok(res, versions.map((v) => ({ id: String(v._id), name: v.name, note: v.note, auto: v.auto, score: v.score, createdAt: v.createdAt, applicationCount: um.get(String(v._id)) || 0 })));
}

async function createVersion(req, res) {
  const resume = await getOwnedResume(req.user._id, req.params.id);
  const snapshot = contentOf(resume);
  const v = await ResumeVersion.create({ userId: req.user._id, resumeId: resume._id, name: req.body.name, note: req.body.note, snapshot, score: computeScore(snapshot) });
  created(res, { id: String(v._id), name: v.name, note: v.note, score: v.score, createdAt: v.createdAt });
}

async function getOwnedVersion(req) {
  const v = await ResumeVersion.findOne({ _id: req.params.versionId, resumeId: req.params.id, userId: req.user._id });
  if (!v) throw ApiError.notFound('Version not found');
  return v;
}

async function getVersion(req, res) {
  const v = await getOwnedVersion(req);
  ok(res, { id: String(v._id), name: v.name, note: v.note, score: v.score, createdAt: v.createdAt, snapshot: v.snapshot });
}

async function restoreVersion(req, res) {
  const resume = await getOwnedResume(req.user._id, req.params.id);
  const v = await getOwnedVersion(req);
  // Safety net: snapshot the current state before overwriting it.
  const current = contentOf(resume);
  await ResumeVersion.create({ userId: req.user._id, resumeId: resume._id, name: `Auto-backup before restoring “${v.name}”`.slice(0, 120), auto: true, snapshot: current, score: computeScore(current) });
  const snap = migrateLegacyResume(v.snapshot) || v.snapshot;
  for (const k of ['templateId', 'style', 'personal', 'summary', 'sections', 'targetRole']) if (snap[k] !== undefined) resume[k] = snap[k];
  resume.lastScore = computeScore(contentOf(resume));
  await resume.save();
  ok(res, serializeResume(resume));
}

async function duplicateVersion(req, res) {
  const v = await getOwnedVersion(req);
  const snap = v.snapshot;
  const copy = await Resume.create({ ...snap, title: `${v.name}`.slice(0, 120), userId: req.user._id, source: { kind: 'version' }, lastScore: v.score });
  created(res, serializeResume(copy));
}

async function deleteVersion(req, res) {
  const v = await getOwnedVersion(req);
  await JobApplication.updateMany({ userId: req.user._id, resumeVersionId: v._id }, { $set: { resumeVersionId: null } });
  await v.deleteOne();
  ok(res, { deleted: true });
}

// Compare two versions (or a version and the current resume: id "current").
async function compareVersions(req, res) {
  const resume = await getOwnedResume(req.user._id, req.params.id);
  const load = async (vid) => {
    if (!vid || vid === 'current') return { id: 'current', label: 'Current draft', snapshot: contentOf(resume), createdAt: resume.createdAt, updatedAt: resume.updatedAt };
    const v = await ResumeVersion.findOne({ _id: vid, resumeId: resume._id, userId: req.user._id });
    if (!v) throw ApiError.notFound('Version not found');
    // Versions are immutable, so "last updated" is when the snapshot was taken.
    return { id: String(v._id), label: v.name, note: v.note, snapshot: v.snapshot, createdAt: v.createdAt, updatedAt: v.createdAt };
  };
  const [a, b] = await Promise.all([load(req.query.a), load(req.query.b || 'current')]);
  const outcomes = async (vid) => {
    if (!vid || vid === 'current') return null;
    const apps = await JobApplication.find({ userId: req.user._id, resumeVersionId: vid }).select('status statusHistory');
    return summarizeOutcomes(apps);
  };
  const side = async (x, vid) => ({ id: x.id, label: x.label, note: x.note || '', score: computeScore(x.snapshot), createdAt: x.createdAt || null, updatedAt: x.updatedAt || null, outcomes: await outcomes(vid) });
  ok(res, {
    a: await side(a, req.query.a),
    b: await side(b, req.query.b),
    diff: diffResumes(a.snapshot, b.snapshot),
    structured: structuredDiff(a.snapshot, b.snapshot),
  });
}

const RESPONDED = new Set(['assessment', 'interview', 'shortlisted', 'offer', 'rejected']);
const INTERVIEWED = new Set(['interview', 'shortlisted', 'offer']);
function summarizeOutcomes(apps) {
  const reached = (a, set) => set.has(a.status) || (a.statusHistory || []).some((h) => set.has(h.status));
  const submitted = apps.filter((a) => a.status !== 'saved').length;
  return { submitted, responses: apps.filter((a) => reached(a, RESPONDED)).length, interviews: apps.filter((a) => reached(a, INTERVIEWED)).length, offers: apps.filter((a) => reached(a, new Set(['offer']))).length };
}

module.exports = { list, create, get, update, remove, duplicate, parseUpload, listVersions, createVersion, getVersion, restoreVersion, duplicateVersion, deleteVersion, compareVersions, summarizeOutcomes, exportPdf };
