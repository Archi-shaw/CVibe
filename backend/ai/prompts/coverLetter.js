const { z } = require('zod');
const { untrusted, DATA_RULES, FACT_RULES } = require('../guard');

const TONES = {
  formal: 'formal and traditional, polished business language',
  professional: 'professional, warm and direct',
  confident: 'confident and assertive without arrogance',
  enthusiastic: 'enthusiastic and energetic while staying credible',
  concise: 'concise — under 220 words total, three short paragraphs',
};

const schema = z.object({
  greeting: z.string(),
  paragraphs: z.array(z.string()),
  closing: z.string(),
  signature: z.string(),
});

const system = `You write personalized cover letters grounded strictly in the candidate's resume and the target job.
${DATA_RULES}
${FACT_RULES}
Never claim the candidate has worked for, been referred by, or spoken with the hiring company unless the resume says so. Do not invent knowledge about the company beyond what the job description states.`;

function build({ resumeText, jobText, company, position, tone, candidateName, section, existing }) {
  const toneText = TONES[tone] || TONES.professional;
  const sectionInstr = section
    ? `Rewrite ONLY the "${section}" part of the existing letter below, keeping everything else identical. Return the full letter.\n${untrusted('notes', existing, 8000)}`
    : 'Write the full letter: greeting, 3-4 body paragraphs (opening hook tied to the role, 1-2 paragraphs mapping the candidate\'s real experience to the top requirements, closing with a call to action), closing line, signature.';
  return `Position: ${position || '(not specified)'}
Company: ${company || '(not specified)'}
Tone: ${toneText}
Candidate name for signature: ${candidateName || '(use the name from the resume)'}
${sectionInstr}

${untrusted('resume', resumeText, 12000)}

${untrusted('job_description', jobText || '(no job description provided — keep the letter focused on the position title)', 12000)}`;
}

module.exports = { schema, system, build, TONES, maxTokens: 4000, effort: 'medium' };
