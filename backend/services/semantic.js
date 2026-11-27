// Semantic responsibility alignment: for each responsibility in a job posting, find the resume
// bullet with the most similar embedding. This catches paraphrases the keyword and skill checks
// miss ("Mentor junior engineers" vs "Coached three new hires"). Every item carries the closest
// bullet, its similarity and a plain-language reason, so the score stays explainable.
const { env } = require('../config/env');
const { sectionsOfType } = require('../utils/shared');
const { embedTexts, cosine, getEmbeddingProvider } = require('./embeddings');
const logger = require('../utils/logger');

const MAX_RESPONSIBILITIES = 15;
const MAX_EVIDENCE = 80;
// Only experience-like sections are evidence; the summary, contact details and skills lists are
// never sent to the embedding provider.
const EVIDENCE_SECTIONS = ['experience', 'projects', 'research', 'volunteer'];

const clip = (s, n) => String(s || '').replace(/\s+/g, ' ').trim().slice(0, n);

// Removes contact details that sometimes appear inside bullets before text leaves the server.
function redact(text) {
  return String(text || '')
    .replace(/[\w.+-]+@[\w-]+(\.[\w-]+)+/g, '[email]')
    .replace(/\b(?:https?:\/\/|www\.)\S+/gi, '[link]')
    .replace(/(?<![\w.])\+?\d[\d\s().-]{7,}\d(?![\w.])/g, (m) => (m.replace(/\D/g, '').length >= 9 ? '[phone]' : m));
}

function evidenceOf(resume) {
  const items = [];
  for (const type of EVIDENCE_SECTIONS) {
    for (const s of sectionsOfType(resume, type)) {
      for (const e of s.items) {
        const where = [e.title, e.subtitle].filter(Boolean).join(' · ') || s.title;
        for (const b of e.bullets || []) items.push({ text: clip(redact(b), 400), where });
        if (e.description && e.description.trim().length >= 20) items.push({ text: clip(redact(e.description), 400), where });
      }
    }
  }
  const seen = new Set();
  return items.filter((i) => i.text.length >= 12 && !seen.has(i.text) && seen.add(i.text)).slice(0, MAX_EVIDENCE);
}

const fmt = (x) => x.toFixed(2);

function reasonFor(status, best, { strong, partial }) {
  if (status === 'strong') return `The closest bullet scored ${fmt(best)}, at or above the strong-match threshold of ${fmt(strong)}.`;
  if (status === 'partial') return `The closest bullet scored ${fmt(best)}: related, but below the strong-match threshold of ${fmt(strong)}. Counts as half.`;
  return `The best similarity was ${fmt(best)}, below the partial-match threshold of ${fmt(partial)}, so no bullet clearly describes this.`;
}

// Pure scoring step, separated so it can be tested with known vectors.
function scoreAlignment(responsibilities, respVectors, evidence, evVectors, { strong = env.SEMANTIC_STRONG, partial = env.SEMANTIC_PARTIAL } = {}) {
  const thresholds = { strong, partial };
  const items = responsibilities.map((r, i) => {
    let best = -1; let bestIdx = -1;
    evVectors.forEach((v, j) => { const sim = cosine(respVectors[i], v); if (sim > best) { best = sim; bestIdx = j; } });
    const status = best >= strong ? 'strong' : best >= partial ? 'partial' : 'weak';
    const closest = bestIdx < 0 ? null : { text: evidence[bestIdx].text, where: evidence[bestIdx].where };
    return {
      responsibility: r,
      similarity: Math.round(best * 1000) / 1000,
      status,
      credit: status === 'strong' ? 1 : status === 'partial' ? 0.5 : 0,
      evidence: status === 'weak' ? null : closest,
      closest,
      reason: reasonFor(status, best, thresholds),
    };
  });
  const ratio = items.length ? items.reduce((a, i) => a + i.credit, 0) / items.length : null;
  return { ratio, items, thresholds };
}

// Returns null when embeddings are not configured or there is nothing to compare; returns
// { ratio: null, error } when the provider fails, so the deterministic score is unaffected.
async function alignResponsibilities(resume, requirements) {
  const p = getEmbeddingProvider();
  if (!p) return null;
  const responsibilities = (requirements?.responsibilities || []).map((r) => clip(r, 300)).filter((r) => r.length >= 12).slice(0, MAX_RESPONSIBILITIES);
  const evidence = evidenceOf(resume);
  if (!responsibilities.length || !evidence.length) return null;
  try {
    const [respVectors, evVectors] = await Promise.all([
      embedTexts(responsibilities, 'query'),
      embedTexts(evidence.map((e) => e.text), 'document'),
    ]);
    return { ...scoreAlignment(responsibilities, respVectors, evidence, evVectors), provider: p.name, model: p.model };
  } catch (err) {
    logger.warn('Semantic alignment failed', { code: err.code });
    return { ratio: null, items: [], provider: p.name, model: p.model, error: 'Semantic alignment is temporarily unavailable, so it was left out of this score.' };
  }
}

module.exports = { alignResponsibilities, scoreAlignment, evidenceOf, redact, EVIDENCE_SECTIONS };
