const jwt = require('jsonwebtoken');
const User = require('../models/User');
const ApiError = require('../utils/ApiError');
const { env } = require('../config/env');

const SESSION_COOKIE = 'cvibe_session';

function cookieOptions(maxAgeMs) {
  return {
    httpOnly: true,
    secure: env.COOKIE_SECURE || env.COOKIE_SAMESITE === 'none',
    sameSite: env.COOKIE_SAMESITE,
    path: '/',
    ...(maxAgeMs ? { maxAge: maxAgeMs } : {}),
  };
}

function signSession(user) {
  return jwt.sign({ sub: String(user._id), tv: user.tokenVersion || 0 }, env.JWT_SECRET, { expiresIn: env.JWT_EXPIRES_IN });
}

function setSessionCookie(res, user) {
  res.cookie(SESSION_COOKIE, signSession(user), cookieOptions(7 * 24 * 3600 * 1000));
}

function clearSessionCookie(res) {
  res.clearCookie(SESSION_COOKIE, cookieOptions());
}

function readToken(req) {
  const h = req.headers.authorization;
  if (h && h.startsWith('Bearer ')) return { token: h.slice(7), via: 'bearer' };
  if (req.cookies?.[SESSION_COOKIE]) return { token: req.cookies[SESSION_COOKIE], via: 'cookie' };
  return null;
}

async function resolveUser(req) {
  const t = readToken(req);
  if (!t) return null;
  let payload;
  try {
    payload = jwt.verify(t.token, env.JWT_SECRET);
  } catch {
    return null;
  }
  const user = await User.findById(payload.sub);
  if (!user || (user.tokenVersion || 0) !== (payload.tv || 0)) return null;
  if (user.accountStatus === 'suspended') return null;
  req.authVia = t.via;
  return user;
}

// Requires a valid session; attaches req.user.
async function protect(req, res, next) {
  const user = await resolveUser(req);
  if (!user) {
    if (req.cookies?.[SESSION_COOKIE]) clearSessionCookie(res);
    throw ApiError.unauthorized('Your session has expired. Please sign in again.');
  }
  req.user = user;
  next();
}

// Attaches req.user when a valid session exists, but never rejects.
async function optionalAuth(req, res, next) {
  req.user = await resolveUser(req);
  next();
}

const requireRole = (...roles) => (req, res, next) => {
  if (!req.user || !roles.includes(req.user.role)) throw ApiError.forbidden();
  next();
};

module.exports = { protect, optionalAuth, requireRole, setSessionCookie, clearSessionCookie, SESSION_COOKIE, cookieOptions };
