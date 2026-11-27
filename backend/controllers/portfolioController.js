const Portfolio = require('../models/Portfolio');
const User = require('../models/User');
const ApiError = require('../utils/ApiError');
const { ok } = require('../utils/respond');
const { safeUrl } = require('../utils/sanitize');
const { getOwnedResume, contentOf } = require('../services/resumeService');
const { saveFile, deleteFile, setPublic, findFile } = require('../services/storage');
const { detectAllowed } = require('../utils/fileType');
const { makeId, sectionsOfType, formatRange, entryHasContent } = require('../utils/shared');
const { SLUG_RE } = require('../validators/misc');

const RESERVED = new Set(['admin', 'api', 'app', 'login', 'signup', 'register', 'dashboard', 'settings', 'about', 'contact', 'privacy', 'terms', 'features', 'pricing', 'help', 'support', 'cvibe', 'p', 'public', 'static', 'assets', 'www', 'mail', 'root']);

const fileUrl = (id) => (id ? `/api/files/${id}` : null);

function serializeOwner(p) {
  const o = p.toObject();
  return { ...o, id: String(o._id), _id: undefined, userId: undefined, avatarUrl: fileUrl(o.avatarFileId), projects: o.projects.map((x) => ({ ...x, imageUrl: fileUrl(x.imageFileId) })), publicPath: `/p/${o.slug}` };
}

function publicPersonality(x) {
  if (!x) return null;
  const big = x.bigFive || {};
  const traits = ['openness', 'conscientiousness', 'extraversion', 'agreeableness', 'neuroticism'].filter((k) => big[k] != null);
  const out = {
    selfReported: true,
    mbti: x.mbti?.code ? { code: x.mbti.code, source: x.mbti.source || '' } : null,
    bigFive: traits.length ? { scores: Object.fromEntries(traits.map((k) => [k, big[k]])), source: big.source || '' } : null,
    other: (x.other || []).map((o) => ({ name: o.name, result: o.result, source: o.source || '' })),
  };
  return out.mbti || out.bigFive || out.other.length ? out : null;
}

// Only explicitly public fields — never the user's account email unless showEmail is on.
function serializePublic(p, user) {
  return {
    slug: p.slug, templateId: p.templateId, accentColor: p.accentColor, displayName: p.displayName, headline: p.headline, bio: p.bio, location: p.location,
    avatarUrl: fileUrl(p.avatarFileId), email: p.showEmail ? p.contactEmail : null,
    links: { github: safeUrl(p.links?.github), linkedin: safeUrl(p.links?.linkedin), website: safeUrl(p.links?.website) },
    // Evidence and links stay private; only names and levels are public, and only when enabled.
    skills: p.skills, softSkills: p.showSoftSkills ? (user?.softSkills || []).map((s) => ({ name: s.name, level: s.level })) : [],
    personality: p.showPersonality ? publicPersonality(user?.personality) : null,
    projects: p.projects.map((x) => ({ id: x.id, name: x.name, description: x.description, url: safeUrl(x.url), repo: safeUrl(x.repo), technologies: x.technologies, imageUrl: fileUrl(x.imageFileId) })),
    experience: p.experience.map((x) => ({ id: x.id, role: x.role, organization: x.organization, period: x.period, summary: x.summary })),
    updatedAt: p.updatedAt,
  };
}

async function suggestSlug(name) {
  const base = String(name || 'me').toLowerCase().normalize('NFKD').replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '').slice(0, 30) || 'me';
  let slug = base.length >= 3 ? base : `${base}-cv`;
  for (let i = 0; i < 20; i++) {
    if (!RESERVED.has(slug) && !(await Portfolio.exists({ slug }))) return slug;
    slug = `${base}-${Math.random().toString(36).slice(2, 6)}`;
  }
  return `${base}-${Date.now().toString(36)}`;
}

async function getOrCreate(user) {
  let p = await Portfolio.findOne({ userId: user._id });
  if (!p) {
    p = await Portfolio.create({ userId: user._id, slug: await suggestSlug(user.name), displayName: user.name, headline: user.headline, bio: user.bio, location: user.location, contactEmail: user.email, links: user.links, avatarFileId: user.avatarFileId });
  }
  return p;
}

async function get(req, res) {
  ok(res, serializeOwner(await getOrCreate(req.user)));
}

async function update(req, res) {
  const p = await getOrCreate(req.user);
  const b = req.body;
  if (b.slug && b.slug !== p.slug) {
    if (RESERVED.has(b.slug)) throw ApiError.badRequest('That URL is reserved. Please choose another.');
    if (await Portfolio.exists({ slug: b.slug, _id: { $ne: p._id } })) throw ApiError.conflict('That URL is already taken');
  }
  if (b.projects) {
    // Only keep image references to files this user owns.
    for (const proj of b.projects) {
      if (proj.imageFileId) {
        const f = await findFile(proj.imageFileId);
        if (!f || f.metadata?.ownerId !== String(req.user._id)) proj.imageFileId = null;
      }
    }
  }
  Object.assign(p, b);
  await p.save();
  ok(res, serializeOwner(p));
}

async function checkSlug(req, res) {
  const slug = String(req.query.slug || '').toLowerCase();
  if (!SLUG_RE.test(slug)) return ok(res, { slug, available: false, reason: 'Use 3–40 lowercase letters, numbers or hyphens.' });
  if (RESERVED.has(slug)) return ok(res, { slug, available: false, reason: 'This URL is reserved.' });
  const taken = await Portfolio.exists({ slug, userId: { $ne: req.user._id } });
  ok(res, { slug, available: !taken, reason: taken ? 'Already taken.' : '' });
}

// Prefill portfolio content from a resume (overwrites content fields, keeps slug/settings).
async function generateFromResume(req, res) {
  const p = await getOrCreate(req.user);
  const r = contentOf(await getOwnedResume(req.user._id, req.params.resumeId));
  const per = r.personal || {};
  p.displayName = per.fullName || p.displayName;
  p.headline = per.headline || p.headline;
  p.bio = r.summary || p.bio;
  p.location = per.location || p.location;
  p.links = { github: per.github || p.links?.github || '', linkedin: per.linkedin || p.links?.linkedin || '', website: per.website || p.links?.website || '' };
  p.skills = [...new Set(sectionsOfType(r, 'skills').filter((s) => !/interest/i.test(s.title)).flatMap((s) => s.items.flatMap((e) => e.tags || [])))].slice(0, 60);
  p.projects = sectionsOfType(r, 'projects').flatMap((s) => s.items.filter(entryHasContent)).slice(0, 24).map((e) => ({
    id: makeId('pp'), name: e.title, description: [e.description, ...(e.bullets || [])].filter(Boolean).join(' ').slice(0, 1500), url: e.url, repo: '', technologies: (e.tags || []).slice(0, 20), imageFileId: null,
  }));
  p.experience = sectionsOfType(r, 'experience').flatMap((s) => s.items.filter(entryHasContent)).slice(0, 20).map((e) => ({
    id: makeId('px'), role: e.title, organization: e.subtitle, period: formatRange(e), summary: (e.bullets || []).slice(0, 2).join(' ').slice(0, 1000),
  }));
  p.sourceResumeId = req.params.resumeId;
  await p.save();
  ok(res, serializeOwner(p));
}

async function setPublished(req, res, publish) {
  const p = await getOrCreate(req.user);
  if (publish && !p.displayName.trim()) throw ApiError.badRequest('Add a display name before publishing.');
  p.published = publish;
  if (publish) p.publishedAt = new Date();
  await p.save();
  await Promise.all([setPublic(p.avatarFileId, publish), ...p.projects.map((x) => setPublic(x.imageFileId, publish))]);
  ok(res, serializeOwner(p));
}

async function uploadImage(req, res) {
  if (!req.file) throw ApiError.badRequest('No image uploaded');
  const check = detectAllowed(req.file, ['png', 'jpeg', 'webp']);
  if (!check.ok) throw ApiError.unsupported('Images must be PNG, JPEG or WebP.');
  const p = await getOrCreate(req.user);
  const id = await saveFile(req.file.buffer, { filename: `portfolio.${check.type}`, contentType: check.mime, ownerId: req.user._id, kind: 'portfolio-image', isPublic: p.published });
  if (req.query.target === 'avatar') {
    if (p.avatarFileId && String(p.avatarFileId) !== String(req.user.avatarFileId)) await deleteFile(p.avatarFileId);
    p.avatarFileId = id;
    await p.save();
  }
  ok(res, { fileId: String(id), url: fileUrl(id) });
}

async function getPublic(req, res) {
  const p = await Portfolio.findOne({ slug: String(req.params.slug).toLowerCase(), published: true });
  if (!p) throw ApiError.notFound('Portfolio not found');
  Portfolio.updateOne({ _id: p._id }, { $inc: { views: 1 } }, { timestamps: false }).catch(() => {});
  const user = p.showSoftSkills || p.showPersonality ? await User.findById(p.userId).select('softSkills personality') : null;
  ok(res, serializePublic(p, user));
}

module.exports = { get, update, checkSlug, generateFromResume, setPublished, uploadImage, getPublic, serializePublic };
