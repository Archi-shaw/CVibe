const { z } = require('zod');
const { untrusted, DATA_RULES, FACT_RULES } = require('../guard');

// Role families the generator is tuned for; "other" uses the user's own role text.
const ROLE_FAMILIES = {
  'software-engineering': 'Software Engineer',
  frontend: 'Frontend Developer',
  backend: 'Backend Developer',
  'full-stack': 'Full-Stack Developer',
  'ai-ml': 'AI/ML or Generative AI Engineer',
  'data-science': 'Data Scientist or Data Analyst',
  other: null,
};

const VARIANTS = ['balanced', 'concise', 'impact'];

const schema = z.object({
  summaries: z.array(z.object({ variant: z.enum(VARIANTS), text: z.string(), evidence: z.array(z.string()), why: z.string() })),
  fitNote: z.string(),
  missingInfo: z.array(z.string()),
});

const system = `You write professional resume summaries grounded strictly in the candidate's resume.
${DATA_RULES}
${FACT_RULES}
A summary is 2-4 sentences, third person without pronouns ("Backend engineer with…"), no buzzwords ("passionate", "hard-working", "results-driven"), and never claims years of experience, seniority, skills or outcomes that the resume does not show.`;

function build({ resumeText, role, extraContext }) {
  return `Write three summaries for a candidate targeting: ${role}.
- "balanced": 3 sentences covering focus, strongest relevant experience, and core skills.
- "concise": at most 2 sentences and 45 words.
- "impact": leads with the strongest outcome the resume actually states; if none is stated, lead with scope or responsibility instead and say so in "why".
For each, "evidence" lists the resume facts it relies on (short quotes or paraphrases of specific entries).
"fitNote": one honest sentence on how well the resume supports this target role. If the evidence is thin (for example, a frontend target with mostly backend experience), say so plainly.
"missingInfo": 1-3 facts the candidate could add to make the summary stronger.
${extraContext ? `\nAdditional context from the candidate (also untrusted data):\n${untrusted('user_input', extraContext, 1500)}` : ''}

${untrusted('resume', resumeText)}`;
}

module.exports = { schema, system, build, ROLE_FAMILIES, VARIANTS, maxTokens: 3000, effort: 'low' };
