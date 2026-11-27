// Job-description parsing and explainable resume ↔ job matching. Fully deterministic; an optional
// AI pass may enrich extracted requirements, but the score itself is always computed here.
import { extractSkills, canonicalSkill, skillGroup, findSkill, explicitlyRelated } from './skills.js';
import { resumeToText, sectionsOfType, collectBullets, entryHasContent } from './resumeModel.js';

const STOP = new Set(`a about above across after again against all also am an and any are as at be because been before being below between both but by can could did do does doing down during each either etc few for from further had has have having he her here hers him his how i if in into is it its itself just least less let like made make many may me might more most must my no nor not of off on once only or other our ours out over own per please same she should so some such than that the their theirs them then there these they this those through to too under until up upon us very via was we were what when where which while who whom why will with within without would you your yours able ability across work working team teams role company candidate candidates experience experiences years year strong excellent good great new using use used including include includes plus well across within looking join help ensure skills skill knowledge understanding required requirements preferred qualifications responsibilities responsibility opportunity environment day based level etc. related relevant equivalent minimum demonstrated proven familiarity familiar hands-on best practices world class you'll we're we'll it's build builds building built design designs designing develop develops developing development engineer engineers engineering own owns improve improves collaborate collaborating partner partners work works deliver delivers drive drives support supports ensure ensuring manage manages write writes maintain maintains create creates implement implements job position hiring hire apply applicants role's company's people person day-to-day api apis tool tools service services solution solutions`.split(/\s+/));

const HEADING_RULES = [
  ['preferred', /(preferred|nice[\s-]to[\s-]have|bonus|pluses|a plus|desired|good to have)/i],
  ['required', /(requirements|required|qualifications|must[\s-]have|what you('|’)ll need|what we('|’)re looking for|you have|who you are|minimum|basic qualifications|skills)/i],
  ['responsibilities', /(responsibilit|what you('|’)ll do|the role|your role|duties|day[\s-]to[\s-]day|you will|in this role)/i],
  ['about', /(about (us|the company|the team)|who we are|our mission|company overview)/i],
  ['benefits', /(benefits|perks|what we offer|compensation|salary|equal opportunity|eeo)/i],
];

function classifyHeading(line) {
  const l = line.trim();
  if (l.length > 70 || l.split(/\s+/).length > 9) return null;
  const looksLikeHeading = /:$/.test(l) || /^[A-Z][A-Za-z'’\s/&-]+$/.test(l) || /^#+\s/.test(l) || l === l.toUpperCase();
  if (!looksLikeHeading) return null;
  for (const [kind, re] of HEADING_RULES) if (re.test(l)) return kind;
  return null;
}

const isBulletLine = (l) => /^\s*([•\-*–·▪●◦]|\d+[.)])\s+/.test(l);
const stripBullet = (l) => l.replace(/^\s*([•\-*–·▪●◦]|\d+[.)])\s+/, '').trim();

export function splitJobSections(text) {
  const lines = String(text || '').split(/\r?\n/);
  const sections = { required: [], preferred: [], responsibilities: [], about: [], benefits: [], other: [] };
  let current = 'other';
  for (const raw of lines) {
    const line = raw.trim();
    if (!line) continue;
    const kind = classifyHeading(line.replace(/^#+\s*/, ''));
    if (kind) { current = kind; continue; }
    // "Heading: content" on one line.
    const inline = /^([A-Za-z][A-Za-z'’\s/&-]{2,40}):\s+(.+)$/.exec(line);
    const inlineKind = inline && classifyHeading(`${inline[1]}:`);
    if (inlineKind) { current = inlineKind; sections[current].push(stripBullet(inline[2])); continue; }
    // Inline preferred markers inside a requirements list.
    if ((current === 'required' || current === 'other') && /(preferred|nice to have|is a plus|bonus|a plus)\b/i.test(line)) {
      sections.preferred.push(stripBullet(line));
      continue;
    }
    sections[current].push(stripBullet(line));
  }
  return sections;
}

export function stem(w) {
  return w.toLowerCase().replace(/(ies)$/, 'y').replace(/(ing|ed|es|s)$/, '').replace(/[^a-z0-9+#]/g, '');
}

function tokenize(text) {
  return String(text || '').toLowerCase().replace(/[^a-z0-9+#.\s/-]/g, ' ').split(/[\s/]+/).map((w) => w.replace(/^[.-]+|[.-]+$/g, '')).filter(Boolean);
}

// Salient non-skill keywords (1–2 word phrases) by frequency and position in requirements.
export function extractKeywords(text, { exclude = [], limit = 20 } = {}) {
  const ex = new Set(exclude.map((e) => e.toLowerCase()));
  const tokens = tokenize(text);
  const counts = new Map();
  const add = (k, w) => counts.set(k, (counts.get(k) || 0) + w);
  for (let i = 0; i < tokens.length; i++) {
    const t = tokens[i];
    if (STOP.has(t) || t.length < 3 || /^\d+$/.test(t)) continue;
    add(t, 1);
    const n = tokens[i + 1];
    if (n && !STOP.has(n) && n.length >= 3 && !/^\d+$/.test(n)) add(`${t} ${n}`, 1.5);
  }
  const skillish = (k) => ex.has(k) || findSkill(k) || k.split(' ').some((p) => ex.has(p));
  return [...counts.entries()]
    .filter(([k, c]) => c >= 2 && !skillish(k))
    .sort((a, b) => b[1] - a[1])
    .reduce((acc, [k]) => {
      // Skip unigrams already covered by a chosen bigram, and vice versa.
      if (acc.some((x) => x.includes(k) || k.includes(x))) return acc;
      acc.push(k);
      return acc;
    }, [])
    .slice(0, limit);
}

const DEGREE_LEVELS = [
  [4, /\b(ph\.?\s?d|doctorate|doctoral)\b/i, 'PhD'],
  [3, /\b(master'?s?|m\.?s\.?c?|m\.?tech|mba|m\.?eng|m\.?a\.)\b/i, "Master's"],
  [2, /\b(bachelor'?s?|b\.?s\.?c?|b\.?tech|b\.?e\.?|b\.?eng|b\.?a\.|undergraduate degree|4-year degree|college degree|degree in)\b/i, "Bachelor's"],
  [1, /\b(associate'?s? degree|diploma|high school)\b/i, 'Diploma'],
];

export function degreeLevel(text) {
  for (const [lvl, re, label] of DEGREE_LEVELS) if (re.test(text || '')) return { level: lvl, label };
  return null;
}

const YEARS_RE = /(\d{1,2})\s*(?:\+|plus)?\s*(?:(?:-|–|to)\s*\d{1,2}\s*\+?\s*)?(?:years?|yrs?)\b/i;

// Skill-specific year requirements such as "5+ years with Python" or "Python (3+ years)". Skills
// joined by "or" are alternatives; otherwise each listed skill is expected.
export function extractSkillYears(lines) {
  const out = [];
  for (const line of lines) {
    for (const clause of String(line).split(/;|\.\s/)) {
      const m = YEARS_RE.exec(clause);
      if (!m) continue;
      const years = Number(m[1]);
      if (!(years > 0 && years < 30)) continue;
      const after = clause.slice(m.index + m[0].length);
      const before = clause.slice(0, m.index);
      let scope = after;
      let skills = [...extractSkills(after).keys()];
      if (!skills.length && before.trim().split(/\s+/).length <= 6) { scope = before; skills = [...extractSkills(before).keys()]; }
      if (!skills.length || skills.length > 6) continue;
      out.push({ skills, years, mode: skills.length > 1 && /\bor\b/i.test(scope) ? 'any' : 'all', text: String(line).trim().slice(0, 200) });
    }
  }
  return out.slice(0, 10);
}

export function parseJobDescription(text, { title = '' } = {}) {
  const src = String(text || '');
  const sec = splitJobSections(src);
  const reqText = [...sec.required, ...sec.other].join('\n');
  const prefText = sec.preferred.join('\n');
  const respText = sec.responsibilities.join('\n');
  const all = [title, src].join('\n');

  const reqSkills = extractSkills(reqText + '\n' + respText);
  const prefSkills = extractSkills(prefText);
  const allSkills = extractSkills(all);
  // Anything mentioned only in benefits/about is ignored.
  const required = [...reqSkills.keys()];
  const preferred = [...prefSkills.keys()].filter((s) => !reqSkills.has(s));
  if (!required.length && !preferred.length) required.push(...allSkills.keys());

  const soft = [...extractSkills(all, { soft: true }).keys()];

  let experienceYears = null;
  let experienceYearsSource = null;
  const yrs = [...src.matchAll(/(\d{1,2})\s*(?:\+|plus)?\s*(?:-|–|to)?\s*(\d{1,2})?\s*\+?\s*(?:years?|yrs?)(?:\s+of)?(?:\s+\w+){0,4}?\s+(?:experience|exp\b)/gi)];
  if (yrs.length) {
    const mins = yrs.map((m) => Number(m[1])).filter((n) => n > 0 && n < 30);
    if (mins.length) { experienceYears = Math.min(...mins); experienceYearsSource = 'statement'; }
  }
  if (experienceYears == null) {
    // Within a requirements section, "5+ years with Python" states experience even without the word.
    const reqYrs = [...reqText.matchAll(/(\d{1,2})\s*\+?\s*(?:-|–|to)?\s*(?:\d{1,2})?\s*\+?\s*(?:years?|yrs?)\b/gi)].map((m) => Number(m[1])).filter((n) => n > 0 && n < 30);
    if (reqYrs.length) { experienceYears = Math.min(...reqYrs); experienceYearsSource = 'requirement-line'; }
  }
  const skillYears = extractSkillYears([...sec.required, ...sec.other, ...sec.responsibilities]);
  const edu = degreeLevel(reqText) || degreeLevel(src);
  const fields = [];
  if (/computer science|\bcs\b/i.test(src)) fields.push('Computer Science');
  if (/engineering/i.test(src) && /degree/i.test(src)) fields.push('Engineering');
  if (/mathematics|statistics/i.test(src) && /degree/i.test(src)) fields.push('Mathematics / Statistics');

  const responsibilities = (sec.responsibilities.length ? sec.responsibilities : src.split(/\r?\n/).filter(isBulletLine).map(stripBullet)).filter((l) => l.split(/\s+/).length >= 4).slice(0, 15);

  const keywords = extractKeywords([reqText, respText, title].join('\n'), { exclude: [...allSkills.keys(), ...soft], limit: 18 });

  return {
    title: title || null,
    requiredSkills: required,
    preferredSkills: preferred,
    softSkills: soft,
    experienceYears,
    experienceYearsSource,
    skillYears,
    education: edu ? { level: edu.level, label: edu.label, fields } : null,
    responsibilities,
    keywords,
    method: 'heuristic',
  };
}

// Merge AI-extracted requirements with heuristic ones; canonicalizes skill names.
export function mergeRequirements(heuristic, ai) {
  if (!ai) return heuristic;
  const canon = (list) => [...new Set((list || []).map(canonicalSkill).filter(Boolean))];
  const required = canon([...(heuristic.requiredSkills || []), ...(ai.requiredSkills || [])]);
  const preferred = canon([...(heuristic.preferredSkills || []), ...(ai.preferredSkills || [])]).filter((s) => !required.includes(s));
  return {
    ...heuristic,
    requiredSkills: required,
    preferredSkills: preferred,
    softSkills: canon([...(heuristic.softSkills || []), ...(ai.softSkills || [])]),
    experienceYears: heuristic.experienceYears ?? (Number.isFinite(ai.experienceYears) ? ai.experienceYears : null),
    responsibilities: heuristic.responsibilities?.length ? heuristic.responsibilities : (ai.responsibilities || []).slice(0, 15),
    keywords: [...new Set([...(heuristic.keywords || []), ...(ai.domainTerms || []).map((k) => k.toLowerCase())])].slice(0, 25),
    method: 'heuristic+ai',
  };
}

function monthsBetween(a, b) {
  const pa = /^(\d{4})(?:-(\d{2}))?/.exec(a || '');
  const pb = /^(\d{4})(?:-(\d{2}))?/.exec(b || '');
  if (!pa || !pb) return null;
  return (Number(pb[1]) - Number(pa[1])) * 12 + (Number(pb[2] || 1) - Number(pa[2] || 1));
}

// Total professional experience in years, merging overlapping date ranges. Career breaks and
// self-study are excluded. Returns null if no entry has usable dates.
// Dated professional entries (career breaks and self-study excluded) as [startMonth, endMonth].
function datedEntries(resume, now) {
  const today = `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}`;
  const out = [];
  for (const s of sectionsOfType(resume, 'experience')) {
    for (const e of s.items) {
      if (['career-break', 'self-study'].includes(e.kind)) continue;
      const end = e.current ? today : e.endDate;
      const m = monthsBetween(e.startDate, end);
      if (m == null || m < 0) continue;
      const start = /^(\d{4})(?:-(\d{2}))?/.exec(e.startDate);
      const sIdx = Number(start[1]) * 12 + Number(start[2] || 1);
      out.push({ entry: e, range: [sIdx, sIdx + Math.max(m, 1)] });
    }
  }
  return out;
}

// Total length of the union of month ranges, in years (one decimal).
function mergedYears(ranges) {
  if (!ranges.length) return 0;
  const sorted = [...ranges].sort((x, y) => x[0] - y[0]);
  let total = 0;
  let [cs, ce] = sorted[0];
  for (const [s, e] of sorted.slice(1)) {
    if (s <= ce) ce = Math.max(ce, e);
    else { total += ce - cs; cs = s; ce = e; }
  }
  total += ce - cs;
  return Math.round((total / 12) * 10) / 10;
}

export function estimateExperienceYears(resume, now = new Date()) {
  const dated = datedEntries(resume, now);
  return dated.length ? mergedYears(dated.map((d) => d.range)) : null;
}

// Years of dated experience in entries that mention a skill (title, description, bullets or tags).
// Returns null when the resume has no dated experience at all.
export function estimateSkillYears(resume, skill, now = new Date()) {
  const dated = datedEntries(resume, now);
  if (!dated.length) return null;
  const canonical = canonicalSkill(skill);
  const known = Boolean(findSkill(canonical));
  const literal = new RegExp(`\\b${canonical.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}\\b`, 'i');
  const ranges = dated.filter(({ entry: e }) => {
    const t = [e.title, e.subtitle, e.description, (e.tags || []).join(', '), ...(e.bullets || [])].join('\n');
    return known ? extractSkills(t).has(canonical) : literal.test(t);
  }).map((d) => d.range);
  return mergedYears(ranges);
}

function assessSkillYears(reqs, resume, now) {
  return (reqs || []).map((r) => {
    const estimates = r.skills.map((skill) => ({ skill, years: estimateSkillYears(resume, skill, now) }));
    if (estimates.every((e) => e.years == null)) {
      return { ...r, estimates, ratio: null, status: 'unknown', note: 'Your experience entries have no usable dates, so years per skill could not be estimated.' };
    }
    const ratios = estimates.map((e) => Math.min(1, (e.years || 0) / r.years));
    const ratio = r.mode === 'any' ? Math.max(...ratios) : ratios.reduce((a, x) => a + x, 0) / ratios.length;
    const shown = estimates.map((e) => `${e.skill}: about ${e.years || 0} years`).join('; ');
    const joiner = r.mode === 'any' ? ' or ' : ' and ';
    const met = ratio >= 1;
    return {
      ...r, estimates, ratio: Math.round(ratio * 100) / 100, status: met ? 'met' : 'gap',
      note: met
        ? `Asks for ${r.years}+ years with ${r.skills.join(joiner)}. Dated roles that mention it: ${shown}.`
        : `Asks for ${r.years}+ years with ${r.skills.join(joiner)}. Dated roles that mention it: ${shown}. Only roles that name the skill count, so mention it in every role where you used it.`,
    };
  });
}

function resumeEvidence(resume) {
  const skillsText = sectionsOfType(resume, 'skills').flatMap((s) => s.items).map((e) => `${e.title}: ${(e.tags || []).join(', ')}`).join('\n');
  const body = [
    resume?.summary || '',
    ...collectBullets(resume).map((b) => b.text),
    ...['experience', 'projects', 'research', 'volunteer', 'extracurricular', 'custom'].flatMap((t) => sectionsOfType(resume, t).flatMap((s) => s.items.map((e) => [e.title, e.subtitle, e.description, (e.tags || []).join(', ')].join(' ')))),
  ].join('\n');
  return { inSkills: extractSkills(skillsText), inBody: extractSkills(body), fullText: resumeToText(resume), skillsText, body };
}

// Groups too broad for partial credit (knowing JavaScript says little about Python).
const NO_PARTIAL_GROUPS = new Set(['lang', 'web-basics', 'vcs', 'os', 'office', 'shell', 'sql']);

// "responsibilities" applies only when the server supplies embedding-based alignment; otherwise the
// remaining weights renormalize exactly as before.
const WEIGHTS = { required: 50, preferred: 15, keywords: 20, experience: 10, education: 5, responsibilities: 15 };

function assessSkills(list, ev) {
  const resumeSkills = new Set([...ev.inSkills.keys(), ...ev.inBody.keys()]);
  const items = list.map((name) => {
    const canonical = canonicalSkill(name);
    const inSkills = ev.inSkills.has(canonical);
    const inBody = ev.inBody.has(canonical);
    let rawFound = false;
    if (!inSkills && !inBody && !findSkill(canonical)) {
      // Unknown to the taxonomy: fall back to literal phrase search.
      rawFound = new RegExp(`\\b${canonical.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}\\b`, 'i').test(ev.fullText);
    }
    if (inSkills || inBody || rawFound) {
      return { skill: canonical, status: 'matched', credit: 1, evidence: inBody ? 'experience' : inSkills ? 'skills-list' : 'text', note: inBody ? 'Demonstrated in your experience or projects.' : 'Listed, but not shown in any experience or project bullet.' };
    }
    const group = skillGroup(canonical);
    const family = group && !NO_PARTIAL_GROUPS.has(group) ? [...resumeSkills].filter((s) => s !== canonical && skillGroup(s) === group) : [];
    const builds = [...resumeSkills].filter((s) => !family.includes(s) && explicitlyRelated(s, canonical));
    const related = [...family, ...builds];
    if (related.length) {
      return { skill: canonical, status: 'partial', credit: 0.5, related, evidence: null, note: `Related experience: ${related.join(', ')} (${family.length ? 'same family' : 'closely related'}). Counts as half credit.` };
    }
    return { skill: canonical, status: 'missing', credit: 0, evidence: null, note: 'Not found in your resume.' };
  });
  const credit = items.reduce((a, i) => a + i.credit, 0);
  return { items, ratio: items.length ? credit / items.length : null };
}

// `semantic` (optional) is the server's embedding-based alignment of job responsibilities with
// resume bullets: { ratio, items, provider, model }. It is never estimated here.
export function matchResumeToJob(resume, job, now = new Date(), { semantic = null } = {}) {
  const ev = resumeEvidence(resume);
  const req = assessSkills(job.requiredSkills || [], ev);
  const pref = assessSkills(job.preferredSkills || [], ev);

  const resumeStems = new Set(tokenize(ev.fullText).map(stem));
  const kwItems = (job.keywords || []).map((k) => {
    const parts = k.split(/\s+/).map(stem).filter(Boolean);
    const hit = parts.filter((p) => resumeStems.has(p)).length;
    const status = hit === parts.length ? 'matched' : hit > 0 && parts.length > 1 ? 'partial' : 'missing';
    return { keyword: k, status, credit: status === 'matched' ? 1 : status === 'partial' ? 0.5 : 0 };
  });
  const kwRatio = kwItems.length ? kwItems.reduce((a, i) => a + i.credit, 0) / kwItems.length : null;

  const years = estimateExperienceYears(resume, now);
  let expRatio = null;
  let experience = { required: job.experienceYears ?? null, estimated: years, status: 'unknown', note: '' };
  if (job.experienceYears) {
    if (years == null) {
      experience = { ...experience, status: 'unknown', note: 'Your experience entries have no usable dates, so years of experience could not be estimated.' };
    } else {
      expRatio = Math.min(1, years / job.experienceYears);
      const gap = Math.round((job.experienceYears - years) * 10) / 10;
      experience = { ...experience, status: gap <= 0 ? 'met' : 'gap', gap: gap > 0 ? gap : 0, note: gap <= 0 ? `About ${years} years of dated experience meets the ${job.experienceYears}+ year requirement.` : `About ${years} years of dated experience vs. ${job.experienceYears}+ requested (gap ≈ ${gap} years). Internships, projects, or research may still be relevant—make them visible.` };
    }
  }
  // Skill-specific years ("5+ years with Python") are averaged with the overall check. When the
  // overall number was read from those same skill lines, only the skill-specific check counts.
  const skillYears = assessSkillYears(job.skillYears, resume, now);
  experience.skills = skillYears;
  if (skillYears.length && job.experienceYearsSource === 'requirement-line') {
    // The only years requirement is skill-specific, so the total is context, not a pass/fail check.
    experience.scope = 'skills';
    experience.note = years == null ? '' : `About ${years} years of dated experience in total. The years requirement here is tied to specific skills:`;
    experience.status = 'unknown';
    delete experience.gap;
  }
  const expParts = [
    ...(expRatio != null && !(skillYears.length && job.experienceYearsSource === 'requirement-line') ? [expRatio] : []),
    ...skillYears.filter((s) => s.ratio != null).map((s) => s.ratio),
  ];
  if (expParts.length) expRatio = expParts.reduce((a, x) => a + x, 0) / expParts.length;
  if (skillYears.some((s) => s.status === 'gap') && experience.status !== 'gap') experience.status = 'gap';
  if (experience.status === 'unknown' && skillYears.some((s) => s.status === 'met')) experience.status = 'met';

  let eduRatio = null;
  let education = { required: job.education?.label || null, status: 'unknown', note: '' };
  if (job.education?.level) {
    const levels = sectionsOfType(resume, 'education').flatMap((s) => s.items.filter(entryHasContent)).map((e) => degreeLevel(`${e.title} ${e.description}`)?.level || 0);
    const best = levels.length ? Math.max(...levels) : 0;
    eduRatio = best >= job.education.level ? 1 : best > 0 ? 0.5 : 0;
    education = { ...education, status: eduRatio === 1 ? 'met' : best > 0 ? 'partial' : 'missing', note: eduRatio === 1 ? 'Your education meets the stated level.' : best > 0 ? 'Your listed degree is below the stated level; many postings accept equivalent experience.' : 'No degree detected in your education section. If you have one, make the degree name explicit.' };
  }

  const parts = [
    ['required', req.ratio, 'Required skills'],
    ['preferred', pref.ratio, 'Preferred skills'],
    ['keywords', kwRatio, 'Job keywords'],
    ['experience', expRatio, 'Experience level'],
    ['education', eduRatio, 'Education'],
    ['responsibilities', semantic && Number.isFinite(semantic.ratio) ? semantic.ratio : null, 'Responsibility alignment (semantic)'],
  ];
  const active = parts.filter(([, r]) => r != null);
  const weightSum = active.reduce((a, [k]) => a + WEIGHTS[k], 0) || 1;
  const breakdown = parts.map(([k, r, label]) => ({
    key: k, label, weight: WEIGHTS[k], applied: r != null, effectiveWeight: r != null ? Math.round((WEIGHTS[k] / weightSum) * 1000) / 10 : 0,
    ratio: r, percent: r != null ? Math.round(r * 100) : null,
  }));
  const score = Math.round(active.reduce((a, [k, r]) => a + (WEIGHTS[k] / weightSum) * r, 0) * 100);

  // Recommend existing projects that best cover the job's skills/keywords.
  const jobTerms = new Set([...(job.requiredSkills || []), ...(job.preferredSkills || [])].map((s) => s.toLowerCase()));
  const kwStems = (job.keywords || []).flatMap((k) => k.split(/\s+/).map(stem));
  const projects = sectionsOfType(resume, 'projects').flatMap((s) => s.items.filter(entryHasContent)).map((p) => {
    const t = [p.title, p.subtitle, p.description, (p.tags || []).join(', '), ...(p.bullets || [])].join('\n');
    const skills = [...extractSkills(t).keys()].filter((s) => jobTerms.has(s.toLowerCase()));
    const stems = new Set(tokenize(t).map(stem));
    const kw = [...new Set(kwStems.filter((k) => stems.has(k)))];
    return { id: p.id, title: p.title, matchedSkills: skills, matchedKeywords: kw.slice(0, 6), relevance: skills.length * 2 + kw.length };
  }).filter((p) => p.relevance > 0).sort((a, b) => b.relevance - a.relevance).slice(0, 3)
    .map((p) => ({ ...p, reason: `Uses ${[...p.matchedSkills].join(', ') || 'related concepts'} from the job description — consider placing it higher or expanding its bullets.` }));

  const softFound = extractSkills(ev.fullText, { soft: true });
  const suggestions = [];
  for (const i of req.items.filter((x) => x.status === 'missing')) {
    suggestions.push({ type: 'missing-required', priority: 'high', text: `“${i.skill}” is required. If you have used it, add it to your skills and describe where. If not, treat it as a learning gap rather than adding it.` });
  }
  for (const i of req.items.filter((x) => x.status === 'partial')) {
    suggestions.push({ type: 'partial', priority: 'medium', text: `You list ${i.related.join(', ')}, which is related to the required “${i.skill}”. If you have any direct exposure to ${i.skill}, say so explicitly; otherwise emphasize the transferable experience.` });
  }
  for (const i of [...req.items, ...pref.items].filter((x) => x.status === 'matched' && x.evidence === 'skills-list')) {
    suggestions.push({ type: 'evidence', priority: 'medium', text: `“${i.skill}” appears only in your skills list. Add a bullet showing how you applied it.` });
  }
  for (const s of skillYears.filter((x) => x.status === 'gap')) {
    suggestions.push({ type: 'skill-years', priority: 'medium', text: `${s.note}` });
  }
  for (const r of (semantic?.items || []).filter((x) => x.status === 'weak').slice(0, 3)) {
    suggestions.push({ type: 'responsibility', priority: 'low', text: `No bullet closely describes “${r.responsibility}”. If you have done this, add a bullet that says so in your own words.` });
  }
  const missingKw = kwItems.filter((k) => k.status === 'missing').map((k) => k.keyword).slice(0, 6);
  if (missingKw.length) {
    suggestions.push({ type: 'keywords', priority: 'low', text: `The posting emphasizes: ${missingKw.join(', ')}. Where these accurately describe your work, use the same wording.` });
  }
  if (job.title && !new RegExp(job.title.split(/\s+/)[0].replace(/[^a-z]/gi, ''), 'i').test(`${resume?.personal?.headline || ''} ${resume?.summary || ''}`)) {
    suggestions.push({ type: 'summary', priority: 'low', text: `Tailor your headline or summary toward the “${job.title}” role.` });
  }

  return {
    score,
    breakdown,
    requiredSkills: req.items,
    preferredSkills: pref.items,
    keywords: kwItems,
    matchedKeywords: kwItems.filter((k) => k.status === 'matched').map((k) => k.keyword),
    missingKeywords: kwItems.filter((k) => k.status === 'missing').map((k) => k.keyword),
    softSkills: (job.softSkills || []).map((s) => ({ skill: s, present: softFound.has(s) })),
    experience,
    education,
    semantic: semantic ? { applied: Number.isFinite(semantic.ratio), provider: semantic.provider, model: semantic.model, items: semantic.items || [], thresholds: semantic.thresholds || null, error: semantic.error || null } : null,
    projectRecommendations: projects,
    suggestions,
    disclaimer: 'This compatibility score reflects how well your resume text covers the requirements extracted from this posting. It is not a prediction of whether an ATS or recruiter will accept or reject your application.',
    methodVersion: '1.1',
  };
}
