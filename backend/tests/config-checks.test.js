// Deployment configuration checks (backend/config/checks.js): what blocks a production start, what
// only warns, and that the report never contains secret values.
const { test } = require('node:test');
const assert = require('node:assert/strict');
const { productionChecks, describeVariables, isLocalUrl } = require('../config/checks');

const SECRET = 'x'.repeat(48);
const base = (over = {}) => ({
  isProd: true, MONGODB_URL: 'mongodb+srv://u:p@cluster0.example.net/cvibe', JWT_SECRET: SECRET, COOKIE_SAMESITE: 'lax', COOKIE_SECURE: true,
  SERVE_FRONTEND: true, APP_URL: 'https://cvibe.example.com', TRUST_PROXY: 1, ANTHROPIC_API_KEY: '', AI_BASE_URL: 'https://api.anthropic.com',
  VOYAGE_API_KEY: '', SMTP_HOST: '', SMTP_TEST_TO: '', REMINDER_INTERVAL_MS: 3600e3, PDF_CHROME_NO_SANDBOX: false, ...over,
});
const raw = { APP_URL: 'https://cvibe.example.com' };
const ok = { raw, frontendBuilt: true, pdf: { server: true }, ocrAvailable: true, mailProblems: [] };

test('a complete production configuration has no errors or warnings', () => {
  const r = productionChecks(base(), ok);
  assert.deepEqual(r.errors, []);
  assert.deepEqual(r.warnings, []);
  assert.ok(r.notes.some((n) => /ANTHROPIC_API_KEY is not set/.test(n)));
});

test('blocking errors: placeholder or short secret, broken cookie settings, missing build', () => {
  assert.match(productionChecks(base({ JWT_SECRET: 'replace-with-a-long-random-secret' }), ok).errors.join(' '), /placeholder/);
  assert.match(productionChecks(base({ JWT_SECRET: 'short' }), ok).errors.join(' '), /at least 32/);
  assert.match(productionChecks(base({ COOKIE_SAMESITE: 'none', COOKIE_SECURE: false }), ok).errors.join(' '), /requires COOKIE_SECURE/);
  assert.match(productionChecks(base({ COOKIE_SAMESITE: 'sometimes' }), ok).errors.join(' '), /lax, strict or none/);
  assert.match(productionChecks(base(), { ...ok, frontendBuilt: false }).errors.join(' '), /npm run build/);
  assert.match(productionChecks(base({ MONGODB_URL: '' }), ok).errors.join(' '), /MONGODB_URL/);
});

test('warnings: proxy, public URL, test-only switches, AI endpoint, sender address', () => {
  const w = (env, r = raw) => productionChecks(base(env), { ...ok, raw: r }).warnings.join(' ');
  assert.match(w({ TRUST_PROXY: 0 }), /TRUST_PROXY=1/);
  assert.match(w({ APP_URL: 'http://localhost:5173' }, { APP_URL: 'http://localhost:5173' }), /public https/);
  assert.match(w({}, {}), /APP_URL is not set/);
  assert.match(w({}, { ...raw, RATE_LIMIT_API: '5000', E2E_FAKES: '1' }), /RATE_LIMIT_API is set.*E2E_FAKES is set/);
  assert.match(w({ ANTHROPIC_API_KEY: 'k', AI_BASE_URL: 'https://proxy.example' }), /AI_BASE_URL/);
  assert.match(w({ SMTP_HOST: 'smtp.example.com' }), /MAIL_FROM is not set/);
  assert.match(w({ MONGODB_URL: 'mongodb://127.0.0.1:27017/cvibe' }), /points at this machine/);
});

test('no Chrome is a note (browser printing still works), not an error', () => {
  const r = productionChecks(base(), { ...ok, pdf: { server: false, reason: 'No Chrome or Chromium was found on the server (set PDF_CHROME_PATH).' } });
  assert.deepEqual(r.errors, []);
  assert.ok(r.notes.some((n) => /falls back to browser printing/.test(n)));
});

test('the variable report never prints secrets', () => {
  const env = { MONGODB_URL: 'mongodb+srv://admin:hunter2@cluster0.example.net/cvibe', JWT_SECRET: SECRET, ANTHROPIC_API_KEY: 'sk-ant-abc', SMTP_PASS: 'pw-123', SMTP_USER: 'mailer@example.com', SMTP_TEST_TO: 'me@example.com', NODE_ENV: 'production' };
  const out = JSON.stringify(describeVariables(env));
  for (const secret of ['hunter2', 'admin', SECRET, 'sk-ant-abc', 'pw-123', 'mailer@example.com', 'me@example.com']) assert.ok(!out.includes(secret), `leaked ${secret}`);
  const byName = Object.fromEntries(describeVariables(env).map((v) => [v.name, v]));
  assert.equal(byName.MONGODB_URL.value, 'mongodb+srv, remote host');
  assert.equal(byName.NODE_ENV.value, 'production');
  assert.equal(byName.VOYAGE_API_KEY.state, 'not set');
  assert.ok(isLocalUrl('mongodb://127.0.0.1:27017/x') && !isLocalUrl('mongodb+srv://u:p@cluster0.example.net'));
});
