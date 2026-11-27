const { z } = require('zod');
const mongoose = require('mongoose');

const objectId = z.string().refine((v) => mongoose.isValidObjectId(v), 'Invalid id');
const optionalId = z.union([objectId, z.literal(''), z.null()]).optional().transform((v) => v || null);
const text = (max) => z.string().max(max).optional().default('');
const url = z.string().max(500).optional().default('').refine((v) => !v || /^(https?:\/\/)?[^\s<>"']+\.[^\s<>"']+$/i.test(v), 'Invalid URL');
const optionalDate = z.union([z.string(), z.null()]).optional().transform((v, ctx) => {
  if (!v) return null;
  const d = new Date(v);
  if (Number.isNaN(d.getTime())) { ctx.addIssue({ code: 'custom', message: 'Invalid date' }); return z.NEVER; }
  return d;
});

module.exports = { z, objectId, optionalId, text, url, optionalDate };
