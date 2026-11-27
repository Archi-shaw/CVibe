// High-level AI tasks used by controllers. Each validates output and flags numbers and technologies
// that the user's own input does not support, so invented claims are surfaced, never silently kept.
const { generateJSON } = require('./provider');
const { unsupportedNumbers, unsupportedSkills } = require('./guard');
const resumeFeedback = require('./prompts/resumeFeedback');
const jobExtract = require('./prompts/jobExtract');
const bullets = require('./prompts/bullets');
const coverLetter = require('./prompts/coverLetter');
const resumeParse = require('./prompts/resumeParse');
const matchAdvice = require('./prompts/matchAdvice');
const experienceFraming = require('./prompts/experienceFraming');
const summary = require('./prompts/summary');
const rewrite = require('./prompts/rewrite');
const { analyzeSentence } = require('../utils/shared');

const run = (task, mod, input) => generateJSON({ task, system: mod.system, prompt: mod.build(input), schema: mod.schema, maxTokens: mod.maxTokens, effort: mod.effort });

const flags = (text, evidence) => ({ unverifiedNumbers: unsupportedNumbers(text, evidence), unverifiedSkills: unsupportedSkills(text, evidence) });

async function reviewResume({ resumeText, targetRole, heuristicSummary }) {
  const out = await run('resume-feedback', resumeFeedback, { resumeText, targetRole, heuristicSummary });
  out.rewrites = out.rewrites.map((r) => ({ ...r, ...flags(r.improved, resumeText) }));
  return out;
}

// Professional summaries for a role family ("frontend", "ai-ml", …) or a custom role.
async function generateSummary({ resumeText, roleFamily, customRole, extraContext }) {
  const role = summary.ROLE_FAMILIES[roleFamily] || customRole || 'the role the resume points to';
  const out = await run('summary', summary, { resumeText, role, extraContext });
  const evidence = `${resumeText} ${extraContext || ''}`;
  out.summaries = out.summaries.map((x) => ({ ...x, ...flags(x.text, evidence) }));
  return { ...out, role };
}

// Rewrites a piece of text in one mode. The deterministic writing analyzer re-checks the result,
// so remaining weak verbs, passive voice or filler are reported even after the AI edit.
async function rewriteText({ text, mode, tone, context }) {
  const out = await run(`rewrite:${mode}`, rewrite, { text, mode, tone, context });
  const remainingIssues = analyzeSentence(out.text, { isBullet: context?.kind !== 'paragraph' }).map((i) => i.message || i.type);
  return { ...out, mode, ...flags(out.text, text), remainingIssues };
}

const extractJob = ({ text, title }) => run('job-extract', jobExtract, { text, title });

async function generateBullets(input) {
  const out = await run('bullets', bullets, input);
  const source = Object.values(input).join(' ');
  out.variants = out.variants.map((v) => ({ ...v, unverifiedNumbers: unsupportedNumbers(v.text, source), unverifiedSkills: unsupportedSkills(v.text, source) }));
  return out;
}

async function writeCoverLetter(input) {
  const out = await run(`cover-letter${input.section ? ':' + input.section : ''}`, coverLetter, input);
  const text = [out.greeting, ...out.paragraphs, out.closing, out.signature].filter(Boolean).join('\n\n');
  // Skills are checked against the resume only: naming a job requirement the resume never shows is
  // exactly the claim the candidate must verify.
  return { text, unverifiedNumbers: unsupportedNumbers(text, `${input.resumeText} ${input.jobText} ${input.existing || ''}`), unverifiedSkills: unsupportedSkills(text, `${input.resumeText} ${input.existing || ''}`) };
}

const structureResume = ({ text }) => run('resume-parse', resumeParse, { text });

async function tailorAdvice(input) {
  const out = await run('match-advice', matchAdvice, input);
  out.bulletImprovements = out.bulletImprovements.map((b) => ({ ...b, unverifiedNumbers: unsupportedNumbers(b.suggestion, input.resumeText), unverifiedSkills: unsupportedSkills(b.suggestion, input.resumeText) }));
  return out;
}

async function frameExperience(input) {
  const out = await run('experience-framing', experienceFraming, input);
  out.unverifiedNumbers = unsupportedNumbers(out.bullets.join(' '), input.description);
  out.unverifiedSkills = unsupportedSkills(out.bullets.join(' '), input.description);
  return out;
}

module.exports = {
  reviewResume, extractJob, generateBullets, writeCoverLetter, structureResume, tailorAdvice, frameExperience, generateSummary, rewriteText,
  BULLET_STYLES: bullets.STYLES, TONES: Object.keys(coverLetter.TONES), FRAMING_KINDS: Object.keys(experienceFraming.KINDS),
  ROLE_FAMILIES: Object.keys(summary.ROLE_FAMILIES), REWRITE_MODES: rewrite.MODES, REWRITE_TONES: rewrite.TONES,
};
