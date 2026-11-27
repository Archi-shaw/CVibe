const { z } = require('./common');
const { SECTION_TYPE_KEYS, TEMPLATE_IDS } = require('../utils/shared');

const s = (max) => z.string().max(max).optional().default('');
const entry = z.object({
  id: z.string().min(1).max(64),
  title: s(300), subtitle: s(300), location: s(150),
  startDate: s(20), endDate: s(20), current: z.boolean().optional().default(false),
  url: s(500), description: s(3000),
  bullets: z.array(z.string().max(1000)).max(30).optional().default([]),
  tags: z.array(z.string().max(80)).max(80).optional().default([]),
  kind: s(30),
});
const section = z.object({
  id: z.string().min(1).max(64),
  type: z.enum(SECTION_TYPE_KEYS),
  title: s(80),
  visible: z.boolean().optional().default(true),
  items: z.array(entry).max(50).optional().default([]),
});
const personal = z.object({
  fullName: s(120), headline: s(160), email: s(254), phone: s(40), location: s(120),
  website: s(300), linkedin: s(300), github: s(300), photoUrl: s(500),
}).partial();
const style = z.object({
  accentColor: z.string().regex(/^#[0-9a-fA-F]{6}$/).optional(),
  fontFamily: z.enum(['sans', 'serif']).optional(),
  density: z.enum(['comfortable', 'compact']).optional(),
  pageSize: z.enum(['A4', 'Letter']).optional(),
  showPhoto: z.boolean().optional(),
});

const content = z.object({
  title: z.string().trim().min(1).max(120),
  templateId: z.enum(TEMPLATE_IDS),
  style,
  personal,
  summary: z.string().max(3000),
  sections: z.array(section).max(30),
  targetRole: z.string().max(120),
});

module.exports = {
  create: content.partial().extend({ title: z.string().trim().min(1, 'Title is required').max(120) }).extend({ sourceFileName: z.string().max(200).optional(), sourceMethod: z.string().max(30).optional() }),
  update: content.partial(),
  version: z.object({ name: z.string().trim().min(1, 'Version name is required').max(120), note: z.string().max(500).optional().default('') }),
  content,
};
