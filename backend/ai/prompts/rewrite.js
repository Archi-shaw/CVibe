const { z } = require('zod');
const { untrusted, DATA_RULES, FACT_RULES } = require('../guard');

const MODES = {
  rewrite: 'Rewrite it for overall quality: clearer, more specific wording and stronger verbs, with exactly the same facts.',
  clarity: 'Improve clarity: simpler sentence structure, no ambiguity, every fact kept.',
  concise: 'Make it concise: remove filler and redundancy while keeping every fact, name and number.',
  impact: 'Improve impact: lead with the purpose or result that the text itself states. Never add a result, metric or scope that is not stated; if none is stated, sharpen the action instead.',
  tone: 'Change the tone as requested without changing any facts.',
  grammar: 'Fix grammar, spelling and punctuation only. Change as little as possible and keep the wording otherwise.',
  verbs: 'Replace weak, vague or repeated verbs with stronger, accurate action verbs. Keep everything else.',
};

const TONES = {
  professional: 'professional and direct',
  confident: 'confident and assertive, without exaggeration',
  formal: 'formal and polished',
  friendly: 'warm and approachable, still professional',
};

const schema = z.object({
  text: z.string(),
  changes: z.array(z.string()),
  verbSuggestions: z.array(z.object({ weak: z.string(), stronger: z.array(z.string()) })),
});

const system = `You edit resume and cover-letter text on request.
${DATA_RULES}
${FACT_RULES}
Return the edited text in "text", list each meaningful change with a short reason in "changes", and fill "verbSuggestions" only in verb mode (otherwise return an empty array).
Keep the same language and roughly the same form: a bullet stays one bullet, a paragraph stays a paragraph. Do not add first-person pronouns to bullets.`;

function build({ text, mode, tone, context }) {
  const instr = mode === 'tone' ? `${MODES.tone} Target tone: ${TONES[tone] || TONES.professional}.` : MODES[mode];
  const where = context?.section ? `The text is from the "${context.section}" part of a resume${context.role ? ` for a ${context.role} role` : ''}.` : '';
  return `${instr}
${where}

${untrusted('user_input', text, 3000)}`;
}

module.exports = { schema, system, build, MODES: Object.keys(MODES), TONES: Object.keys(TONES), maxTokens: 2000, effort: 'low' };
