// Resume content as the AI sees it: structured (sections, labeled entries, dates, bullets, skills)
// so feedback can point at specific entries, and privacy-reduced: email, phone, location, profile
// links and entry URLs are never sent. The name is included only when a task needs it (signing a
// cover letter).
const { visibleSections, entryHasContent, formatRange } = require('../utils/shared');

const clean = (s) => String(s || '').replace(/\s+/g, ' ').trim();

function resumeForAI(resume, { includeName = false } = {}) {
  if (!resume) return '';
  const out = [];
  const p = resume.personal || {};
  if (includeName && p.fullName) out.push(`CANDIDATE NAME: ${clean(p.fullName)}`);
  if (p.headline) out.push(`HEADLINE: ${clean(p.headline)}`);
  if (resume.targetRole) out.push(`TARGET ROLE: ${clean(resume.targetRole)}`);
  out.push('', 'SUMMARY:', clean(resume.summary) || '(none written)');
  for (const section of visibleSections(resume)) {
    const items = section.items.filter(entryHasContent);
    if (!items.length) continue;
    out.push('', `== ${clean(section.title).toUpperCase()} (type: ${section.type}) ==`);
    items.forEach((e, i) => {
      if (section.type === 'skills') {
        out.push(`${e.title ? `${clean(e.title)}: ` : ''}${(e.tags || []).map(clean).join(', ')}`);
        return;
      }
      const head = [clean(e.title), clean(e.subtitle)].filter(Boolean).join(' | ');
      const meta = [formatRange(e), e.kind && e.kind !== 'job' ? `kind: ${e.kind}` : ''].filter(Boolean).join(' · ');
      out.push(`[${section.type}#${i + 1}] ${head || '(untitled)'}${meta ? ` (${meta})` : ''}`);
      if (e.description) out.push(`  description: ${clean(e.description)}`);
      for (const b of e.bullets || []) if (clean(b)) out.push(`  - ${clean(b)}`);
      if (e.tags?.length) out.push(`  technologies: ${e.tags.map(clean).join(', ')}`);
    });
  }
  return out.join('\n').trim();
}

module.exports = { resumeForAI };
