// Double-submit CSRF protection for cookie-authenticated requests. The token is stored in an
// HttpOnly cookie and handed to the SPA via GET /api/auth/csrf; mutating requests must echo it in
// the X-CSRF-Token header. Requests authenticated with a Bearer header are not CSRF-able.
const crypto = require('crypto');
const ApiError = require('../utils/ApiError');
const { cookieOptions } = require('./auth');

const CSRF_COOKIE = 'cvibe_csrf';
const SAFE = new Set(['GET', 'HEAD', 'OPTIONS']);

function issueCsrf(req, res) {
  let token = req.cookies?.[CSRF_COOKIE];
  if (!token || token.length !== 64) {
    token = crypto.randomBytes(32).toString('hex');
    res.cookie(CSRF_COOKIE, token, cookieOptions(30 * 24 * 3600 * 1000));
  }
  return token;
}

function csrfProtection(req, res, next) {
  if (SAFE.has(req.method)) return next();
  if (req.headers.authorization?.startsWith('Bearer ')) return next();
  const cookie = req.cookies?.[CSRF_COOKIE];
  const header = req.get('x-csrf-token');
  if (!cookie || !header || cookie.length !== header.length || !crypto.timingSafeEqual(Buffer.from(cookie), Buffer.from(header))) {
    throw new ApiError(403, 'CSRF_INVALID', 'Security token missing or invalid. Please refresh and try again.');
  }
  next();
}

module.exports = { issueCsrf, csrfProtection, CSRF_COOKIE };
