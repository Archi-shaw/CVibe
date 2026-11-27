const crypto = require('crypto');
const bcrypt = require('bcrypt');
const User = require('../models/User');
const ApiError = require('../utils/ApiError');
const { ok, created } = require('../utils/respond');
const { setSessionCookie, clearSessionCookie } = require('../middlewares/auth');
const { issueCsrf } = require('../middlewares/csrf');
const { sendMail, errorCode } = require('../services/mailer');
const { env } = require('../config/env');
const logger = require('../utils/logger');

const BCRYPT_ROUNDS = 12;
// Pre-computed hash so login timing is similar whether or not the email exists.
const DUMMY_HASH = bcrypt.hashSync('not-a-real-password-0', 10);

const sha256 = (s) => crypto.createHash('sha256').update(s).digest('hex');

async function csrf(req, res) {
  ok(res, { csrfToken: issueCsrf(req, res) });
}

async function register(req, res) {
  const { name, email, password, accountType, company } = req.body;
  if (await User.exists({ email })) throw ApiError.conflict('An account with this email already exists');
  const user = await User.create({
    name, email,
    password: await bcrypt.hash(password, BCRYPT_ROUNDS),
    role: accountType === 'recruiter' ? 'recruiter' : 'user',
    recruiterProfile: accountType === 'recruiter' ? { company } : undefined,
    lastLoginAt: new Date(),
  });
  setSessionCookie(res, user);
  created(res, { user: user.toPublicJSON() });
}

async function login(req, res) {
  const { email, password } = req.body;
  const user = await User.findOne({ email }).select('+password');
  const valid = await bcrypt.compare(password, user ? user.password : DUMMY_HASH);
  if (!user || !valid) throw ApiError.unauthorized('Invalid email or password');
  if (user.accountStatus === 'suspended') throw new ApiError(403, 'ACCOUNT_SUSPENDED', 'This account has been suspended. Contact support if you think this is a mistake.');
  user.lastLoginAt = new Date();
  await user.save();
  setSessionCookie(res, user);
  ok(res, { user: user.toPublicJSON() });
}

async function logout(req, res) {
  clearSessionCookie(res);
  ok(res, { loggedOut: true });
}

// Invalidates every existing session token for this user.
async function logoutAll(req, res) {
  req.user.tokenVersion = (req.user.tokenVersion || 0) + 1;
  await req.user.save();
  clearSessionCookie(res);
  ok(res, { loggedOut: true });
}

async function me(req, res) {
  ok(res, { user: req.user.toPublicJSON() });
}

async function forgotPassword(req, res) {
  const user = await User.findOne({ email: req.body.email });
  if (user) {
    const token = crypto.randomBytes(32).toString('hex');
    user.resetPasswordTokenHash = sha256(token);
    user.resetPasswordExpires = new Date(Date.now() + 60 * 60 * 1000);
    await user.save();
    const link = `${env.APP_URL}/reset-password?token=${token}`;
    try {
      await sendMail({ to: user.email, subject: 'Reset your CVibe password', text: `Hi ${user.name},\n\nUse the link below to reset your password. It expires in 1 hour.\n\n${link}\n\nIf you did not request this, you can ignore this email.` });
    } catch (err) {
      logger.error('Password reset email failed', { code: errorCode(err) });
    }
  }
  // Same response whether or not the account exists (prevents account enumeration).
  ok(res, { message: 'If an account exists for that email, a reset link has been sent.' });
}

async function resetPassword(req, res) {
  const user = await User.findOne({ resetPasswordTokenHash: sha256(req.body.token), resetPasswordExpires: { $gt: new Date() } }).select('+resetPasswordTokenHash +resetPasswordExpires');
  if (!user) throw ApiError.badRequest('This reset link is invalid or has expired. Please request a new one.');
  user.password = await bcrypt.hash(req.body.password, BCRYPT_ROUNDS);
  user.resetPasswordTokenHash = null;
  user.resetPasswordExpires = null;
  user.tokenVersion = (user.tokenVersion || 0) + 1;
  await user.save();
  ok(res, { message: 'Password updated. You can now sign in.' });
}

async function changePassword(req, res) {
  const user = await User.findById(req.user._id).select('+password');
  if (!(await bcrypt.compare(req.body.currentPassword, user.password))) throw ApiError.badRequest('Current password is incorrect');
  user.password = await bcrypt.hash(req.body.newPassword, BCRYPT_ROUNDS);
  user.tokenVersion = (user.tokenVersion || 0) + 1;
  await user.save();
  setSessionCookie(res, user);
  ok(res, { message: 'Password changed. Other sessions have been signed out.' });
}

module.exports = { csrf, register, login, logout, logoutAll, me, forgotPassword, resetPassword, changePassword };
