const Resume = require('../models/Resume');
const ApiError = require('../utils/ApiError');
const { migrateLegacyResume, scoreResume } = require('../utils/shared');

const LEGACY_FIELDS = ['thumbnailLinks', 'template', 'profileinfo', 'contactinfo', 'workexperience', 'education', 'skills', 'projects', 'certifications', 'languages', 'interest'];

// Plain object with only current-model fields (what the API exposes and snapshots store).
function serializeResume(doc) {
  const r = doc.toObject ? doc.toObject() : doc;
  return {
    id: String(r._id),
    title: r.title,
    templateId: r.templateId,
    style: r.style,
    personal: r.personal || {},
    summary: r.summary || '',
    sections: r.sections || [],
    targetRole: r.targetRole || '',
    source: r.source,
    lastScore: r.lastScore,
    createdAt: r.createdAt,
    updatedAt: r.updatedAt,
  };
}

function contentOf(doc) {
  const s = serializeResume(doc);
  return { title: s.title, templateId: s.templateId, style: s.style, personal: s.personal, summary: s.summary, sections: s.sections, targetRole: s.targetRole };
}

// Migrates pre-2.0 documents in place the first time they are read.
async function upgradeIfLegacy(doc) {
  const migrated = migrateLegacyResume(doc.toObject());
  if (!migrated) return doc;
  Object.assign(doc, migrated);
  for (const f of LEGACY_FIELDS) doc.set(f, undefined);
  await doc.save();
  return doc;
}

async function getOwnedResume(userId, id) {
  const doc = await Resume.findOne({ _id: id, userId });
  if (!doc) throw ApiError.notFound('Resume not found');
  return upgradeIfLegacy(doc);
}

function computeScore(content) {
  try { return scoreResume(content).score; } catch { return null; }
}

module.exports = { serializeResume, contentOf, getOwnedResume, upgradeIfLegacy, computeScore };
