const { z } = require('zod');
const { untrusted, DATA_RULES } = require('../guard');

const entry = z.object({
  title: z.string(), subtitle: z.string(), location: z.string(),
  startDate: z.string(), endDate: z.string(), current: z.boolean(),
  url: z.string(), description: z.string(), bullets: z.array(z.string()), tags: z.array(z.string()),
});

const SECTION_ENUM = ['experience', 'education', 'projects', 'skills', 'certifications', 'achievements', 'publications', 'research', 'volunteer', 'extracurricular', 'languages', 'custom'];

const schema = z.object({
  personal: z.object({ fullName: z.string(), headline: z.string(), email: z.string(), phone: z.string(), location: z.string(), website: z.string(), linkedin: z.string(), github: z.string() }),
  summary: z.string(),
  sections: z.array(z.object({ type: z.enum(SECTION_ENUM), title: z.string(), items: z.array(entry) })),
});

const system = `You convert raw text extracted from a resume file into structured data. Copy content faithfully; do not rewrite, embellish, summarize or add anything. If a field is unknown use "" (or [] / false).
${DATA_RULES}`;

function build({ text }) {
  return `Structure this resume.
Rules:
- Dates as "YYYY-MM" when month and year are known, "YYYY" if only the year; current roles: current=true and endDate "".
- experience: title = role, subtitle = company. education: title = degree, subtitle = institution, description = GPA/honors.
- projects: title = project name, tags = technologies. skills: one item per category with title = category name and tags = skills.
- Keep every bullet point verbatim in "bullets".
- Anything that fits no standard type goes into a "custom" section with its original heading.

${untrusted('resume', text, 25000)}`;
}

module.exports = { schema, system, build, maxTokens: 12000, effort: 'low' };
