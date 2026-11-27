const { z } = require('zod');
const { untrusted, DATA_RULES, FACT_RULES } = require('../guard');

const STYLES = ['professional', 'impact', 'achievement', 'concise', 'technical', 'leadership'];

const schema = z.object({
  variants: z.array(z.object({ style: z.enum(STYLES), text: z.string(), why: z.string() })),
  missingInfo: z.array(z.string()),
});

const system = `You help candidates write strong, truthful resume bullet points.
${DATA_RULES}
${FACT_RULES}
Each bullet: one sentence, starts with a strong past-tense action verb (present tense only if the role is current), 12-30 words, no first-person pronouns, no buzzwords.
For the "leadership" style, only describe leadership that the input actually supports; if none is described, write the bullet around ownership or collaboration that IS described and say so in "why".`;

function build({ jobTitle, company, description, responsibilities, technologies, achievements, styles, current }) {
  const wanted = (styles && styles.length ? styles : STYLES).join(', ');
  return `Write one bullet for each of these styles: ${wanted}.
"why" explains in one sentence what makes that version stronger than the original description.
"missingInfo" lists 1-3 facts the user could add to make the bullets stronger (e.g. "the number of users", "what changed after the migration") — questions, not invented answers.
The role is ${current ? 'current (present tense allowed)' : 'past (use past tense)'}.

${untrusted('user_input', [
    `Job title: ${jobTitle || '(not given)'}`,
    `Company / industry: ${company || '(not given)'}`,
    `What they worked on: ${description || '(not given)'}`,
    `Responsibilities: ${responsibilities || '(not given)'}`,
    `Technologies: ${technologies || '(not given)'}`,
    `Known outcomes / achievements: ${achievements || '(none given — do not invent any)'}`,
  ].join('\n'), 6000)}`;
}

module.exports = { schema, system, build, STYLES, maxTokens: 3000, effort: 'low' };
