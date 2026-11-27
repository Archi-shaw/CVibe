// Outgoing email through Nodemailer (SMTP). Credentials come only from the environment and are
// never logged; SMTP errors are reduced to a short code before they are stored or logged.
const nodemailer = require('nodemailer');
const { env } = require('../config/env');
const logger = require('../utils/logger');

let transport;
let override = null;
const isConfigured = () => Boolean(override || env.SMTP_HOST);
// Tests inject a nodemailer transport (e.g. { jsonTransport: true }); pass null to reset.
function setTransportForTests(t) { override = t ? nodemailer.createTransport(t) : null; }

function getTransport() {
  if (!transport) {
    transport = nodemailer.createTransport({
      host: env.SMTP_HOST, port: env.SMTP_PORT, secure: env.SMTP_SECURE,
      auth: env.SMTP_USER ? { user: env.SMTP_USER, pass: env.SMTP_PASS } : undefined,
      // Never let a slow or silent SMTP server hang a request or the reminder sweep.
      connectionTimeout: 10_000, greetingTimeout: 10_000, socketTimeout: 20_000,
    });
  }
  return transport;
}

// Configuration problems that would make delivery fail or misbehave, checked without connecting.
function validateConfig() {
  if (!env.SMTP_HOST) return [];
  const problems = [];
  if (!Number.isInteger(env.SMTP_PORT) || env.SMTP_PORT < 1 || env.SMTP_PORT > 65535) problems.push('SMTP_PORT is not a valid port number.');
  if (env.SMTP_PORT === 465 && !env.SMTP_SECURE) problems.push('Port 465 normally needs SMTP_SECURE=true (implicit TLS).');
  if (env.SMTP_PORT === 587 && env.SMTP_SECURE) problems.push('Port 587 normally uses STARTTLS, so SMTP_SECURE should be false.');
  if (env.SMTP_USER && !env.SMTP_PASS) problems.push('SMTP_USER is set but SMTP_PASS is empty.');
  if (!/<[^@\s]+@[^@\s]+>|^[^@\s<>]+@[^@\s<>]+$/.test(env.MAIL_FROM)) problems.push('MAIL_FROM is not a valid sender address (e.g. "CVibe <no-reply@example.com>").');
  return problems;
}

// A short, credential-free description of an SMTP failure ("EAUTH", "ECONNREFUSED", "550").
function errorCode(err) {
  if (!err) return 'UNKNOWN';
  if (err.responseCode) return `SMTP_${err.responseCode}`;
  return String(err.code || err.name || 'SMTP_ERROR').replace(/[^A-Z0-9_]/gi, '').slice(0, 40) || 'SMTP_ERROR';
}

// Opens a connection and authenticates without sending anything.
async function verifyConnection() {
  if (!isConfigured()) return { ok: false, error: 'NOT_CONFIGURED' };
  try {
    await (override || getTransport()).verify();
    return { ok: true };
  } catch (err) {
    return { ok: false, error: errorCode(err) };
  }
}

// Returns the transport result if sent, false if not. Without SMTP, dev/test servers log the
// message body (never in production).
async function sendMail({ to, subject, text }) {
  if (!isConfigured()) {
    if (!env.isProd) logger.info('mail.dev (SMTP not configured)', { to, subject, text });
    else logger.warn('mail.skipped: SMTP not configured', { subject });
    return false;
  }
  return (override || getTransport()).sendMail({ from: env.MAIL_FROM, to, subject, text });
}

module.exports = { sendMail, isConfigured, setTransportForTests, verifyConnection, validateConfig, errorCode };
