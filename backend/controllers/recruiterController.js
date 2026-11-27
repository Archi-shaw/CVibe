const User = require('../models/User');
const Portfolio = require('../models/Portfolio');
const Invitation = require('../models/Invitation');
const ApiError = require('../utils/ApiError');
const { ok, created, paginate } = require('../utils/respond');
const { escapeRegex } = require('../utils/sanitize');
const { serializePublic } = require('./portfolioController');
const { notify } = require('../services/notify');

// Candidates opted in to being seen by recruiters, so discovery and contact require an employer
// verified by an admin. Admins are exempt.
function requireVerifiedRecruiter(req, res, next) {
  if (req.user.role === 'admin' || req.user.recruiterProfile?.verificationStatus === 'verified') return next();
  throw new ApiError(403, 'RECRUITER_NOT_VERIFIED', 'Verify your employer to search for and contact candidates. Submit your company details on the Recruiter page.');
}

// Free email domains can never prove an employer on their own; shown to the reviewing admin.
const FREE_MAIL = new Set(['gmail.com', 'googlemail.com', 'yahoo.com', 'outlook.com', 'hotmail.com', 'live.com', 'icloud.com', 'me.com', 'aol.com', 'proton.me', 'protonmail.com', 'gmx.com', 'yandex.com', 'mail.com', 'zoho.com']);

function verificationSignals(user) {
  const emailDomain = String(user.email.split('@')[1] || '').toLowerCase();
  let siteDomain = '';
  try { siteDomain = new URL(user.recruiterProfile?.website || '').hostname.replace(/^www\./, '').toLowerCase(); } catch { /* no website */ }
  const freeEmail = FREE_MAIL.has(emailDomain);
  const domainMatch = Boolean(siteDomain) && !freeEmail && (emailDomain === siteDomain || emailDomain.endsWith(`.${siteDomain}`) || siteDomain.endsWith(`.${emailDomain}`));
  return { emailDomain, siteDomain, freeEmail, domainMatch };
}

async function requestVerification(req, res) {
  const rp = req.user.recruiterProfile;
  if (rp.verificationStatus === 'verified') throw ApiError.badRequest('Your employer is already verified.');
  Object.assign(rp, req.body, { verificationStatus: 'pending', verificationNote: '', verificationRequestedAt: new Date() });
  await req.user.save();
  const admins = await User.find({ role: 'admin' }).select('_id').limit(20);
  await Promise.all(admins.map((a) => notify(a._id, { type: 'admin', title: 'Recruiter verification request', body: `${req.user.name} (${rp.company}) asked to be verified.`, link: '/admin' })));
  ok(res, { user: req.user.toPublicJSON() });
}

// Candidates are discoverable only if they opted in AND published a portfolio. Only public
// portfolio fields are ever returned to recruiters.
async function discoverable() {
  const users = await User.find({ recruiterVisible: true, role: 'user', accountStatus: { $ne: 'suspended' } }).select('_id softSkills personality');
  const portfolios = await Portfolio.find({ userId: { $in: users.map((u) => u._id) }, published: true });
  return { users: new Map(users.map((u) => [String(u._id), u])), portfolios };
}

async function search(req, res) {
  const { limit, skip, page } = paginate(req.query, { defaultLimit: 20 });
  const { users, portfolios } = await discoverable();
  const q = String(req.query.q || '').trim();
  const skill = String(req.query.skill || '').trim();
  const location = String(req.query.location || '').trim();
  const matches = portfolios.filter((p) => {
    if (q) { const re = new RegExp(escapeRegex(q), 'i'); if (![p.displayName, p.headline, p.bio, ...p.skills].some((x) => re.test(x || ''))) return false; }
    if (skill && !p.skills.some((s) => s.toLowerCase() === skill.toLowerCase())) return false;
    if (location && !new RegExp(escapeRegex(location), 'i').test(p.location || '')) return false;
    return true;
  });
  const pageItems = matches.slice(skip, skip + limit).map((p) => ({ candidateId: String(p.userId), ...serializePublic(p, users.get(String(p.userId))) }));
  ok(res, pageItems, { total: matches.length, page, limit });
}

async function candidate(req, res) {
  const user = await User.findOne({ _id: req.params.id, recruiterVisible: true, role: 'user', accountStatus: { $ne: 'suspended' } }).select('softSkills personality');
  const p = user && await Portfolio.findOne({ userId: user._id, published: true });
  if (!p) throw ApiError.notFound('Candidate not found or not visible to recruiters');
  ok(res, { candidateId: String(user._id), ...serializePublic(p, user) });
}

async function invite(req, res) {
  const { candidateId, company, role, message, proposedTime } = req.body;
  const user = await User.findOne({ _id: candidateId, recruiterVisible: true, role: 'user' });
  if (!user || !(await Portfolio.exists({ userId: user._id, published: true }))) throw ApiError.notFound('Candidate not found or not visible to recruiters');
  const recent = await Invitation.countDocuments({ recruiterId: req.user._id, createdAt: { $gt: new Date(Date.now() - 864e5) } });
  if (recent >= 30) throw new ApiError(429, 'RATE_LIMITED', 'Daily invitation limit reached.');
  const inv = await Invitation.create({ recruiterId: req.user._id, candidateId, company, role, message, proposedTime });
  await notify(candidateId, { type: 'invitation', title: `Interview invitation: ${role} at ${company}`, body: `${req.user.name} invited you to interview.`, link: '/invitations' });
  created(res, { id: String(inv._id), status: inv.status });
}

async function sentInvitations(req, res) {
  const items = await Invitation.find({ recruiterId: req.user._id }).sort({ createdAt: -1 }).limit(200).populate('candidateId', 'name');
  ok(res, items.map((i) => ({ id: String(i._id), candidate: i.candidateId?.name || 'Deleted user', candidateId: i.candidateId?._id ? String(i.candidateId._id) : null, company: i.company, role: i.role, message: i.message, proposedTime: i.proposedTime, status: i.status, response: i.response, createdAt: i.createdAt })));
}

// Candidate side.
async function myInvitations(req, res) {
  const items = await Invitation.find({ candidateId: req.user._id }).sort({ createdAt: -1 }).limit(200).populate('recruiterId', 'name role recruiterProfile');
  ok(res, items.map((i) => ({ id: String(i._id), recruiter: i.recruiterId?.name || 'Recruiter', recruiterCompany: i.recruiterId?.recruiterProfile?.company || '', recruiterVerified: i.recruiterId?.recruiterProfile?.verificationStatus === 'verified' || i.recruiterId?.role === 'admin', company: i.company, role: i.role, message: i.message, proposedTime: i.proposedTime, status: i.status, response: i.response, createdAt: i.createdAt })));
}

async function respond(req, res) {
  const inv = await Invitation.findOne({ _id: req.params.id, candidateId: req.user._id });
  if (!inv) throw ApiError.notFound('Invitation not found');
  if (inv.status !== 'pending') throw ApiError.badRequest('You already responded to this invitation');
  inv.status = req.body.status;
  inv.response = req.body.response || '';
  await inv.save();
  await notify(inv.recruiterId, { type: 'invitation-response', title: `${req.user.name} ${inv.status} your invitation`, body: inv.response.slice(0, 200), link: '/recruiter' });
  ok(res, { id: String(inv._id), status: inv.status });
}

// A candidate reports the recruiter behind an invitation they received (spam, harassment…).
async function reportInvitation(req, res) {
  const inv = await Invitation.findOne({ _id: req.params.id, candidateId: req.user._id });
  if (!inv) throw ApiError.notFound('Invitation not found');
  const recruiterUser = await User.findById(inv.recruiterId);
  if (!recruiterUser) throw ApiError.notFound('The recruiter account no longer exists');
  const { fileUserReport } = require('../services/moderation');
  ok(res, await fileUserReport(recruiterUser, { reporter: req.user, reason: req.body.reason, category: req.body.category || 'other', context: `invitation:${inv._id}` }));
}

module.exports = { search, candidate, invite, sentInvitations, myInvitations, respond, requireVerifiedRecruiter, requestVerification, verificationSignals, reportInvitation };
