const { z } = require('zod');
const { untrusted, DATA_RULES, FACT_RULES } = require('../guard');

const priority = z.enum(['high', 'medium', 'low']);

const schema = z.object({
  overview: z.string(),
  strengths: z.array(z.object({ point: z.string(), why: z.string() })),
  weaknesses: z.array(z.object({ point: z.string(), why: z.string(), fix: z.string() })),
  missingInformation: z.array(z.object({ item: z.string(), why: z.string() })),
  summaryFeedback: z.object({ assessment: z.string(), suggestions: z.array(z.string()) }),
  experienceFeedback: z.array(z.object({ entry: z.string(), feedback: z.string() })),
  projectFeedback: z.array(z.object({ entry: z.string(), feedback: z.string() })),
  rewrites: z.array(z.object({ original: z.string(), improved: z.string(), reason: z.string() })),
  recommendations: z.array(z.object({ priority, action: z.string(), why: z.string() })),
});

const system = `You are an experienced technical recruiter and resume coach reviewing a candidate's resume.
Give specific, actionable, honest qualitative feedback. Every point must explain why it matters.
${DATA_RULES}
${FACT_RULES}
Rewrites must keep the original meaning and facts; you may only restructure, tighten wording, and choose stronger verbs.
"Missing information" means details a reader would expect but cannot find (for example dates, the scale of a project, the outcome of a change). Ask for them; never supply them.`;

function build({ resumeText, targetRole, heuristicSummary }) {
  return `Review the resume below${targetRole ? ` for a candidate targeting: ${targetRole}` : ''}.
Entries are labeled like [experience#1] or [projects#2]; refer to entries by their title in "entry".
A deterministic checker already scored structure and wording; its top findings are listed so you can focus on what it cannot judge (clarity, relevance, narrative, credibility):
${heuristicSummary || '(none)'}

${untrusted('resume', resumeText)}

Return:
- overview: two or three sentences.
- strengths: 3-5. weaknesses: 3-6, each with a concrete fix.
- missingInformation: 2-6 specific facts that are absent and would strengthen the resume.
- summaryFeedback: assess the professional summary (or its absence) with 1-3 suggestions.
- experienceFeedback: one item per experience entry (at most 6). projectFeedback: one item per project entry (at most 4); empty if there are none.
- rewrites: up to 6 of the weakest bullets; quote "original" exactly.
- recommendations: 3-6 actions ordered by priority.`;
}

module.exports = { schema, system, build, maxTokens: 8000, effort: 'medium' };
