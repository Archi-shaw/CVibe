// Transparent, deterministic resume quality score. Every point awarded or withheld maps to a
// named check with an explanation. See docs/SCORING.md for the methodology.
import { collectBullets, resumeToText, sectionsOfType, entryHasContent } from './resumeModel.js';
import { analyzeSentence, analyzeRepetition, analyzeSummary, STRONG_VERBS, words } from './writing.js';
import { extractSkills } from './skills.js';

export const SCORE_CATEGORIES = {
  completeness: { label: 'Completeness', weight: 20 },
  impact: { label: 'Impact & bullet quality', weight: 25 },
  language: { label: 'Language & clarity', weight: 20 },
  ats: { label: 'ATS readability', weight: 20 },
  skills: { label: 'Skills & evidence', weight: 15 },
};

const clamp01 = (n) => Math.max(0, Math.min(1, n));
const pct = (n) => Math.round(n * 100);

function check(category, id, label, ratio, points, why, suggestion, details) {
  const earned = Math.round(clamp01(ratio) * points * 10) / 10;
  return { category, id, label, ratio: clamp01(ratio), points, earned, passed: ratio >= 0.999, why, suggestion: ratio >= 0.999 ? '' : suggestion, details: details || null };
}

export function scoreResume(resume) {
  const checks = [];
  const p = resume?.personal || {};
  const text = resumeToText(resume);
  const wordCount = words(text).length;
  const bullets = collectBullets(resume);
  const experience = sectionsOfType(resume, 'experience').flatMap((s) => s.items.filter(entryHasContent));
  const projects = sectionsOfType(resume, 'projects').flatMap((s) => s.items.filter(entryHasContent));
  const education = sectionsOfType(resume, 'education').flatMap((s) => s.items.filter(entryHasContent));
  const skillEntries = sectionsOfType(resume, 'skills').flatMap((s) => s.items);
  const listedSkills = skillEntries.flatMap((e) => e.tags || []).map((t) => String(t).trim()).filter(Boolean);

  // --- Completeness (20)
  const contactFields = [p.fullName, p.email, p.phone || p.location].filter(Boolean).length;
  checks.push(check('completeness', 'contact', 'Name and contact details', contactFields / 3, 5,
    'Recruiters and ATS need your name, email, and a phone number or location to contact you.',
    'Add your full name, a professional email, and a phone number or city.'));
  checks.push(check('completeness', 'summary', 'Professional summary', resume?.summary?.trim() ? 1 : 0, 3,
    'A short summary frames your experience for the target role and is often the first thing read.',
    'Add a 2–4 sentence summary describing your focus area and strengths.'));
  checks.push(check('completeness', 'experience', 'Experience or projects', experience.length + projects.length >= 2 ? 1 : (experience.length + projects.length) / 2, 6,
    'Work experience or substantial projects are the main evidence of what you can do.',
    'Add at least two experience or project entries.'));
  checks.push(check('completeness', 'education', 'Education', education.length ? 1 : 0, 3,
    'Most job descriptions specify an education requirement that screeners verify.',
    'Add your degree, institution, and dates (or expected graduation).'));
  checks.push(check('completeness', 'skills-section', 'Skills section', listedSkills.length ? 1 : 0, 3,
    'A dedicated skills section is where ATS keyword searches look first.',
    'Add a skills section grouping your tools and technologies.'));

  // --- Impact (25)
  const bulletCount = bullets.length;
  const entriesNeedingBullets = [...experience, ...projects];
  const withBullets = entriesNeedingBullets.filter((e) => (e.bullets || []).some(Boolean)).length;
  checks.push(check('impact', 'bullets-present', 'Entries described with bullets', entriesNeedingBullets.length ? withBullets / entriesNeedingBullets.length : 0, 5,
    'Bullet points under each role or project are what show your contributions.',
    'Add 2–5 bullets to each experience and project entry.',
    { withBullets, total: entriesNeedingBullets.length }));
  const verbStarts = bullets.filter((b) => STRONG_VERBS.has((words(b.text)[0] || '').toLowerCase().replace(/[^a-z]/g, ''))).length;
  checks.push(check('impact', 'action-verbs', 'Bullets open with action verbs', bulletCount ? verbStarts / bulletCount / 0.8 : 0, 8,
    'Starting with a specific verb makes your contribution scannable. Target: 80% of bullets.',
    'Rewrite bullets to begin with what you did (e.g. “Designed”, “Reduced”).',
    { verbStarts, bulletCount, rate: bulletCount ? pct(verbStarts / bulletCount) : 0 }));
  const metric = bullets.filter((b) => /\d|%|\$/.test(b.text)).length;
  checks.push(check('impact', 'quantified', 'Bullets with measurable results', bulletCount ? metric / bulletCount / 0.4 : 0, 7,
    'Numbers (scale, time, %, users) let readers judge impact. Target: ~40% of bullets — only with real figures.',
    'Where you genuinely know them, add numbers such as users served, time saved, or performance change.',
    { quantified: metric, bulletCount, rate: bulletCount ? pct(metric / bulletCount) : 0 }));
  const goodLength = bullets.filter((b) => { const n = words(b.text).length; return n >= 8 && n <= 32; }).length;
  checks.push(check('impact', 'bullet-length', 'Bullet length (8–32 words)', bulletCount ? goodLength / bulletCount / 0.8 : 0, 5,
    'Very short bullets lack context; very long ones are skipped. Target: 80% within 8–32 words.',
    'Expand one-line fragments with what and why; trim bullets that run past two lines.',
    { inRange: goodLength, bulletCount }));

  // --- Language (20)
  const sentenceIssues = bullets.map((b) => ({ bullet: b, issues: analyzeSentence(b.text) }));
  const count = (type) => sentenceIssues.filter((x) => x.issues.some((i) => i.type === type)).length;
  const weak = count('weak-verb');
  const passive = count('passive');
  const generic = count('generic') + analyzeSummary(resume?.summary).filter((i) => i.type === 'generic').length;
  const pron = count('pronoun') + analyzeSummary(resume?.summary).filter((i) => i.type === 'pronoun').length;
  const repetition = analyzeRepetition(bullets);
  const lr = (n) => (bulletCount ? 1 - n / bulletCount : 1);
  checks.push(check('language', 'weak-phrases', 'No weak phrases (“responsible for”, “worked on”)', bulletCount ? lr(weak * 2) : 0, 6,
    'Weak openers describe duties instead of accomplishments.', 'Replace weak openers with specific verbs.', { count: weak }));
  checks.push(check('language', 'passive', 'Active voice', bulletCount ? lr(passive * 2) : 0, 4,
    'Passive voice hides who did the work.', 'Rewrite passive bullets with you as the subject.', { count: passive }));
  checks.push(check('language', 'generic', 'No generic buzzwords', generic === 0 ? 1 : Math.max(0, 1 - generic * 0.34), 4,
    'Unverifiable self-descriptions (“hard-working”, “team player”) are discounted by readers.', 'Show these qualities through concrete examples.', { count: generic }));
  checks.push(check('language', 'pronouns', 'No first-person pronouns', pron === 0 ? 1 : Math.max(0, 1 - pron * 0.25), 2,
    'Resume convention omits “I/my/we”.', 'Remove pronouns and start with the verb.', { count: pron }));
  checks.push(check('language', 'repetition', 'Varied wording', repetition.length === 0 ? 1 : Math.max(0, 1 - repetition.length * 0.25), 4,
    'Repeated verbs and phrases make a resume monotonous.', 'Vary verbs and merge near-duplicate bullets.', { findings: repetition.map((r) => r.message) }));

  // --- ATS readability (20)
  const lengthRatio = wordCount >= 250 && wordCount <= 900 ? 1 : wordCount < 250 ? wordCount / 250 : Math.max(0, 1 - (wordCount - 900) / 600);
  checks.push(check('ats', 'length', 'Appropriate length (250–900 words)', lengthRatio, 5,
    'Very short resumes lack keywords; very long ones are rarely read fully (roughly 1–2 pages).',
    wordCount < 250 ? 'Add more detail about your experience, projects, and skills.' : 'Trim older or less relevant content.',
    { wordCount }));
  const odd = (text.match(/[^\x20-\x7E -ɏ–—‘’“”•\n\t]/g) || []).length;
  checks.push(check('ats', 'characters', 'Plain characters (no emoji/symbols)', odd === 0 ? 1 : Math.max(0, 1 - odd / 10), 3,
    'Emoji and decorative symbols can be dropped or garbled by ATS parsers.', 'Remove emoji and special symbols from your content.', { count: odd }));
  const datedEntries = [...experience, ...education].filter((e) => e.startDate || e.endDate || e.current).length;
  const needDates = experience.length + education.length;
  checks.push(check('ats', 'dates', 'Dates on experience and education', needDates ? datedEntries / needDates : 0, 4,
    'ATS systems compute years of experience from dates; missing dates can count as zero.', 'Add start and end dates (month and year) to each entry.', { dated: datedEntries, total: needDates }));
  const headingCustom = (resume?.sections || []).filter((s) => s.type === 'custom' && s.visible !== false).length;
  checks.push(check('ats', 'headings', 'Standard section headings', headingCustom <= 1 ? 1 : Math.max(0, 1 - (headingCustom - 1) * 0.3), 3,
    'ATS parsers recognise conventional headings (Experience, Education, Skills). Many custom headings can be misfiled.', 'Prefer standard section types where they fit.', { customSections: headingCustom }));
  const emailOk = !p.email || /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(p.email);
  const urlOk = [p.website, p.linkedin, p.github].filter(Boolean).every((u) => /^(https?:\/\/)?[\w.-]+\.[a-z]{2,}(\/\S*)?$/i.test(u));
  checks.push(check('ats', 'contact-format', 'Valid contact formats', (emailOk ? 0.5 : 0) + (urlOk ? 0.5 : 0), 3,
    'Malformed emails or links can stop recruiters reaching you.', 'Check your email address and profile links.', { emailOk, urlOk }));
  checks.push(check('ats', 'single-column', 'Text-based, single-column layout', 1, 2,
    'All CVibe templates export selectable text in reading order, which ATS can parse.', ''));

  // --- Skills & evidence (15)
  const uniqueSkills = new Set(listedSkills.map((s) => s.toLowerCase()));
  checks.push(check('skills', 'skill-count', 'Enough listed skills (8+)', uniqueSkills.size / 8, 6,
    'Keyword searches match against your listed skills; too few limits discoverability.', 'List the tools, languages, and methods you can genuinely discuss in an interview.', { count: uniqueSkills.size }));
  const bodyText = bullets.map((b) => b.text).join('\n') + '\n' + projects.flatMap((p2) => p2.tags || []).join(', ');
  const bodySkills = extractSkills(bodyText);
  const listedKnown = [...extractSkills(listedSkills.join(', ')).keys()];
  const evidenced = listedKnown.filter((s) => bodySkills.has(s));
  checks.push(check('skills', 'skill-evidence', 'Listed skills backed by experience', listedKnown.length ? evidenced.length / listedKnown.length / 0.6 : 0, 9,
    'Skills that also appear in your experience or projects are more credible than a bare list. Target: 60%.',
    'Mention where you used your key skills inside experience or project bullets.',
    { evidenced, unevidenced: listedKnown.filter((s) => !bodySkills.has(s)) }));

  const categories = Object.entries(SCORE_CATEGORIES).map(([key, def]) => {
    const cs = checks.filter((c) => c.category === key);
    const earned = cs.reduce((a, c) => a + c.earned, 0);
    const possible = cs.reduce((a, c) => a + c.points, 0);
    return { key, label: def.label, earned: Math.round(earned * 10) / 10, possible, percent: possible ? Math.round((earned / possible) * 100) : 0 };
  });
  const total = Math.round(categories.reduce((a, c) => a + c.earned, 0));

  const atsIndicators = checks.filter((c) => c.category === 'ats').map((c) => ({ id: c.id, label: c.label, passed: c.passed }));

  const bulletFindings = sentenceIssues.filter((x) => x.issues.some((i) => i.severity === 'warning')).slice(0, 25).map((x) => ({
    text: x.bullet.text, section: x.bullet.sectionTitle, entry: x.bullet.entryTitle, sectionId: x.bullet.sectionId, entryId: x.bullet.entryId, bulletIndex: x.bullet.bulletIndex,
    issues: x.issues.filter((i) => i.severity === 'warning'),
  }));

  const missingSections = [];
  if (!resume?.summary?.trim()) missingSections.push('Summary');
  if (!experience.length) missingSections.push('Experience');
  if (!education.length) missingSections.push('Education');
  if (!projects.length) missingSections.push('Projects');
  if (!listedSkills.length) missingSections.push('Skills');

  return {
    score: total,
    maxScore: 100,
    grade: total >= 85 ? 'Excellent' : total >= 70 ? 'Strong' : total >= 50 ? 'Needs work' : 'Early draft',
    categories,
    checks,
    atsIndicators,
    strengths: checks.filter((c) => c.passed && c.points >= 4).map((c) => c.label),
    improvements: checks.filter((c) => !c.passed).sort((a, b) => (b.points - b.earned) - (a.points - a.earned)).map((c) => ({ id: c.id, label: c.label, lost: Math.round((c.points - c.earned) * 10) / 10, why: c.why, suggestion: c.suggestion })),
    bulletFindings,
    missingSections,
    stats: { wordCount, bulletCount, experienceCount: experience.length, projectCount: projects.length, skillCount: uniqueSkills.size },
    methodVersion: '1.0',
  };
}
