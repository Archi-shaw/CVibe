const { z } = require('zod');
const { untrusted, DATA_RULES, FACT_RULES } = require('../guard');

const schema = z.object({
  summarySuggestion: z.string(),
  bulletImprovements: z.array(z.object({ original: z.string(), suggestion: z.string(), reason: z.string() })),
  talkingPoints: z.array(z.string()),
});

const system = `You help a candidate tailor their existing resume to a specific job without misrepresenting their experience.
${DATA_RULES}
${FACT_RULES}
Only reword existing content to surface relevant experience and mirror the job's terminology where it is accurate. Never add a skill the resume does not show.`;

function build({ resumeText, jobText, matched, missing }) {
  return `A deterministic matcher found these required skills present: ${matched.join(', ') || 'none'}; missing: ${missing.join(', ') || 'none'}.
Suggest: (1) a tailored 2-3 sentence summary using only facts from the resume; (2) up to 5 improvements to existing bullets (quote the original exactly) that better surface relevant experience; (3) up to 4 honest interview talking points about how to address the missing requirements.

${untrusted('resume', resumeText, 12000)}

${untrusted('job_description', jobText, 12000)}`;
}

module.exports = { schema, system, build, maxTokens: 4000, effort: 'medium' };
