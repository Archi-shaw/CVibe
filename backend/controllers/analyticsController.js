const Resume = require('../models/Resume');
const ResumeVersion = require('../models/ResumeVersion');
const JobApplication = require('../models/JobApplication');
const JobDescription = require('../models/JobDescription');
const Analysis = require('../models/Analysis');
const CoverLetter = require('../models/CoverLetter');
const Portfolio = require('../models/Portfolio');
const { ok } = require('../utils/respond');
const { summarizeOutcomes } = require('./resumeController');
const { categorizeJob } = require('../services/jobCategory');

const { STATUSES } = JobApplication;
const SUBMITTED = (a) => a.status !== 'saved';

function weekKey(d) {
  const x = new Date(d);
  const day = (x.getUTCDay() + 6) % 7;
  x.setUTCDate(x.getUTCDate() - day);
  return x.toISOString().slice(0, 10);
}

// All numbers derive from the user's saved records; new users get zeros and empty arrays.
async function overview(req, res) {
  const userId = req.user._id;
  const [resumeCount, versionCount, jobCount, letterCount, apps, matches, resumeAnalyses, portfolio] = await Promise.all([
    Resume.countDocuments({ userId }), ResumeVersion.countDocuments({ userId, auto: { $ne: true } }), JobDescription.countDocuments({ userId }), CoverLetter.countDocuments({ userId }),
    JobApplication.find({ userId }).select('status statusHistory appliedAt createdAt title company resumeVersionId resumeId').populate('resumeVersionId', 'name').populate('resumeId', 'title').lean(),
    Analysis.find({ userId, kind: 'match' }).select('score report.requiredSkills report.preferredSkills createdAt jobTitle').sort({ createdAt: -1 }).limit(200).lean(),
    Analysis.find({ userId, kind: 'resume' }).select('score createdAt resumeTitle').sort({ createdAt: 1 }).limit(200).lean(),
    Portfolio.findOne({ userId }).select('published views slug').lean(),
  ]);

  const byStatus = Object.fromEntries(STATUSES.map((s) => [s, 0]));
  apps.forEach((a) => { byStatus[a.status] += 1; });
  const submitted = apps.filter(SUBMITTED);
  const outcomes = summarizeOutcomes(apps);
  const rate = (n, d) => (d ? Math.round((n / d) * 1000) / 10 : null);

  // Weekly activity for the last 12 weeks.
  const weeks = [];
  const now = new Date();
  for (let i = 11; i >= 0; i--) weeks.push(weekKey(new Date(now.getTime() - i * 7 * 864e5)));
  const activity = weeks.map((w) => ({ week: w, applications: 0, analyses: 0 }));
  const idx = new Map(weeks.map((w, i) => [w, i]));
  submitted.forEach((a) => { const i = idx.get(weekKey(a.appliedAt || a.createdAt)); if (i != null) activity[i].applications += 1; });
  [...matches, ...resumeAnalyses].forEach((a) => { const i = idx.get(weekKey(a.createdAt)); if (i != null) activity[i].analyses += 1; });

  const categories = {};
  apps.forEach((a) => { const c = categorizeJob(a.title); categories[c] = (categories[c] || 0) + 1; });

  // Skill trends across saved match reports.
  const matched = {}; const missing = {};
  for (const m of matches) {
    for (const s of [...(m.report?.requiredSkills || []), ...(m.report?.preferredSkills || [])]) {
      if (s.status === 'matched') matched[s.skill] = (matched[s.skill] || 0) + 1;
      else if (s.status === 'missing') missing[s.skill] = (missing[s.skill] || 0) + 1;
    }
  }
  const top = (o, n = 10) => Object.entries(o).sort((a, b) => b[1] - a[1]).slice(0, n).map(([name, count]) => ({ name, count }));

  // Resume A/B: outcomes grouped by the resume version (or resume) used.
  const groups = new Map();
  for (const a of apps) {
    const key = a.resumeVersionId ? `v:${a.resumeVersionId._id}` : a.resumeId ? `r:${a.resumeId._id}` : null;
    if (!key) continue;
    const label = a.resumeVersionId ? `${a.resumeId?.title || 'Resume'} · ${a.resumeVersionId.name}` : `${a.resumeId.title} (no version)`;
    if (!groups.has(key)) groups.set(key, { key, label, apps: [] });
    groups.get(key).apps.push(a);
  }
  const resumeComparison = [...groups.values()].map((g) => {
    const o = summarizeOutcomes(g.apps);
    return { key: g.key, label: g.label, ...o, responseRate: rate(o.responses, o.submitted), interviewRate: rate(o.interviews, o.submitted), sampleNote: o.submitted < 10 ? 'Fewer than 10 applications — too few to draw conclusions.' : null };
  }).sort((a, b) => b.submitted - a.submitted);

  ok(res, {
    totals: { resumes: resumeCount, versions: versionCount, jobs: jobCount, coverLetters: letterCount, applications: apps.length, submitted: submitted.length, matchReports: matches.length, resumeReports: resumeAnalyses.length },
    applicationsByStatus: byStatus,
    funnel: { submitted: outcomes.submitted, responses: outcomes.responses, interviews: outcomes.interviews, offers: outcomes.offers, responseRate: rate(outcomes.responses, outcomes.submitted), interviewRate: rate(outcomes.interviews, outcomes.submitted), offerRate: rate(outcomes.offers, outcomes.submitted) },
    activity,
    jobCategories: Object.entries(categories).map(([name, count]) => ({ name, count })).sort((a, b) => b.count - a.count),
    topMatchedSkills: top(matched),
    topMissingSkills: top(missing),
    averageMatchScore: matches.length ? Math.round(matches.reduce((a, m) => a + m.score, 0) / matches.length) : null,
    resumeScoreHistory: resumeAnalyses.map((a) => ({ at: a.createdAt, score: a.score, resume: a.resumeTitle })),
    resumeComparison,
    portfolio: portfolio ? { published: portfolio.published, views: portfolio.views, slug: portfolio.slug } : null,
  });
}

module.exports = { overview };
