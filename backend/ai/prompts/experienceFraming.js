const { z } = require('zod');
const { untrusted, DATA_RULES, FACT_RULES } = require('../guard');

const KINDS = { 'career-break': 'a career break', freelance: 'freelance work', 'open-source': 'open-source contributions', 'side-project': 'a personal project', 'self-study': 'independent learning', volunteer: 'volunteering' };

const schema = z.object({
  entryTitle: z.string(),
  entrySubtitle: z.string(),
  bullets: z.array(z.string()),
  guidance: z.string(),
});

const system = `You help candidates present non-traditional experience (career breaks, freelancing, open source, side projects, self-study, volunteering) honestly and professionally on a resume.
${DATA_RULES}
${FACT_RULES}
For career breaks, be matter-of-fact; the user decides how much to disclose. Never imply paid employment where there was none.`;

function build({ kind, description, startDate, endDate }) {
  return `Type: ${KINDS[kind] || kind}
Period: ${startDate || '?'} to ${endDate || '?'}
Suggest a resume entry title and subtitle, 2-4 bullets grounded in what the user described, and one or two sentences of guidance on presenting it (e.g. how to mention it in an interview).

${untrusted('user_input', description, 4000)}`;
}

module.exports = { schema, system, build, KINDS, maxTokens: 2000, effort: 'low' };
