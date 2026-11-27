const { z } = require('zod');
const { untrusted, DATA_RULES } = require('../guard');

const schema = z.object({
  title: z.string(),
  company: z.string(),
  requiredSkills: z.array(z.string()),
  preferredSkills: z.array(z.string()),
  softSkills: z.array(z.string()),
  experienceYears: z.number().nullable(),
  education: z.string(),
  responsibilities: z.array(z.string()),
  domainTerms: z.array(z.string()),
});

const system = `You extract structured hiring requirements from job descriptions. Be literal: include only requirements actually stated in the text. Use short canonical skill names (e.g. "PostgreSQL", "React", "Kubernetes").
${DATA_RULES}`;

function build({ text, title }) {
  return `Extract the requirements from this job posting${title ? ` (title given by the user: ${title})` : ''}.
- requiredSkills: concrete tools/technologies/methods stated as required.
- preferredSkills: ones stated as preferred / nice-to-have / bonus.
- softSkills: interpersonal skills mentioned.
- experienceYears: minimum years required, or null if not stated.
- education: stated education requirement, or "" if none.
- responsibilities: up to 10 short responsibility statements.
- domainTerms: up to 12 domain-specific terms or phrases (e.g. "payments", "distributed systems") that are not tools.
Use "" for unknown title/company.

${untrusted('job_description', text, 20000)}`;
}

module.exports = { schema, system, build, maxTokens: 3000, effort: 'low' };
