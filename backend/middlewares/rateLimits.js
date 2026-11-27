const { rateLimit, ipKeyGenerator } = require('express-rate-limit');
const { env } = require('../config/env');

const handler = (req, res, next, options) => {
  res.status(options.statusCode).json({ error: { code: 'RATE_LIMITED', message: options.message } });
};

const make = (opts) => rateLimit({ standardHeaders: 'draft-7', legacyHeaders: false, handler, skip: () => env.isTest && !process.env.TEST_RATE_LIMITS, ...opts });

const userOrIp = (req) => (req.user ? `u:${req.user._id}` : ipKeyGenerator(req.ip));

module.exports = {
  apiLimiter: make({ windowMs: 60 * 1000, limit: 300, message: 'Too many requests. Please slow down.' }),
  // RATE_LIMIT_AUTH exists for test environments that sign up many users from one address.
  authLimiter: make({ windowMs: 15 * 60 * 1000, limit: Number(process.env.RATE_LIMIT_AUTH) || 20, message: 'Too many attempts. Please wait 15 minutes and try again.' }),
  passwordResetLimiter: make({ windowMs: 60 * 60 * 1000, limit: 5, message: 'Too many reset requests. Please try again later.' }),
  aiLimiter: make({ windowMs: 10 * 60 * 1000, limit: 40, keyGenerator: userOrIp, message: 'AI request limit reached. Please wait a few minutes.' }),
  uploadLimiter: make({ windowMs: 10 * 60 * 1000, limit: 30, keyGenerator: userOrIp, message: 'Too many uploads. Please wait a few minutes.' }),
  publicLimiter: make({ windowMs: 60 * 1000, limit: 120, message: 'Too many requests.' }),
  exportLimiter: make({ windowMs: 10 * 60 * 1000, limit: 30, keyGenerator: userOrIp, message: 'PDF export limit reached. Please wait a few minutes.' }),
  contactLimiter: make({ windowMs: 60 * 60 * 1000, limit: 5, message: 'Too many messages. Please try again later.' }),
};
