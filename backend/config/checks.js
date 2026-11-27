// Configuration checks for a deployment, shared by server startup (problems are logged) and
// `npm run check:env` (a report before deploying). Pure functions of the env object and a few
// filesystem facts, so they are unit-tested. Messages name variables, never their values.
const PLACEHOLDER_SECRETS = ['replace-with-a-long-random-secret', 'change-me', 'changeme', 'secret'];
const isLocalUrl = (u) => /^(?:mongodb(?:\+srv)?|https?):\/\/(?:[^@/]*@)?(?:localhost|127\.0\.0\.1|\[::1\]|0\.0\.0\.0)(?:[:/]|$)/i.test(String(u || ''));

function productionChecks(env, { raw = process.env, frontendBuilt = true, pdf = { server: false, reason: null }, ocrAvailable = true, mailProblems = [] } = {}) {
  const errors = [];
  const warnings = [];
  const notes = [];

  if (!env.MONGODB_URL) errors.push('MONGODB_URL is not set.');
  if (!env.JWT_SECRET) errors.push('JWT_SECRET is not set.');
  else {
    if (env.JWT_SECRET.length < 32) errors.push('JWT_SECRET must be at least 32 characters.');
    if (PLACEHOLDER_SECRETS.includes(env.JWT_SECRET.toLowerCase())) errors.push('JWT_SECRET is still the example placeholder.');
  }
  if (!['lax', 'strict', 'none'].includes(env.COOKIE_SAMESITE)) errors.push('COOKIE_SAMESITE must be lax, strict or none.');
  if (env.COOKIE_SAMESITE === 'none' && !env.COOKIE_SECURE) errors.push('COOKIE_SAMESITE=none requires COOKIE_SECURE=true (browsers drop the cookie otherwise).');
  if (env.SERVE_FRONTEND && !frontendBuilt) errors.push('SERVE_FRONTEND=true but frontend/vite-project/dist is missing: run npm run build.');

  if (!env.isProd) warnings.push('NODE_ENV is not "production": secure cookies, HSTS and production error handling are off.');
  if (env.isProd && !env.COOKIE_SECURE) warnings.push('COOKIE_SECURE=false in production: the session cookie would be sent over plain HTTP.');
  if (isLocalUrl(env.MONGODB_URL) && env.isProd) warnings.push('MONGODB_URL points at this machine. Fine inside one container, but data is lost when it is replaced.');
  if (!raw.APP_URL) warnings.push('APP_URL is not set: password-reset and reminder links will point at http://localhost:5173.');
  else if (env.isProd && (isLocalUrl(env.APP_URL) || !/^https:\/\//i.test(env.APP_URL))) warnings.push('APP_URL should be the public https:// address of the app.');
  if (env.isProd && !env.TRUST_PROXY) warnings.push('TRUST_PROXY=0 behind a proxy (Render, Heroku) makes every client share one rate limit; set TRUST_PROXY=1.');
  if (!env.SERVE_FRONTEND && !raw.CORS_ORIGINS) warnings.push('CORS_ORIGINS is not set: a separately hosted frontend will be refused.');
  for (const k of ['RATE_LIMIT_API', 'RATE_LIMIT_AUTH', 'TEST_RATE_LIMITS', 'E2E_FAKES']) if (raw[k]) warnings.push(`${k} is set. It is meant for test environments only; unset it in production.`);

  if (!env.ANTHROPIC_API_KEY) notes.push('ANTHROPIC_API_KEY is not set: AI features are off (the rest of the app works).');
  else if (env.AI_DISABLED) notes.push('AI_DISABLED=true: AI features are off although a key is set.');
  if (env.ANTHROPIC_API_KEY && env.AI_BASE_URL !== 'https://api.anthropic.com') warnings.push('AI_BASE_URL is not the Anthropic API: prompts and the key go to that address.');
  if (!env.VOYAGE_API_KEY) notes.push('VOYAGE_API_KEY is not set: semantic responsibility alignment is left out of job matches.');
  else if (!raw.SEMANTIC_STRONG && !raw.SEMANTIC_PARTIAL) notes.push('SEMANTIC_STRONG/SEMANTIC_PARTIAL use the provisional defaults; calibrate with npm run eval:semantic.');

  if (!env.SMTP_HOST) notes.push('SMTP_HOST is not set: no password-reset, contact or reminder emails are sent.');
  else {
    for (const p of mailProblems) warnings.push(p);
    if (!raw.MAIL_FROM) warnings.push('MAIL_FROM is not set: mail would come from no-reply@cvibe.app, a domain you may not control.');
    if (!env.SMTP_TEST_TO) notes.push('SMTP_TEST_TO is not set: the admin test email is disabled.');
  }
  if (env.REMINDER_INTERVAL_MS === 0) notes.push('REMINDER_INTERVAL_MINUTES=0: the reminder sweep never runs.');

  if (!pdf.server) notes.push(`Server-side PDF export is off (${pdf.reason}) The editor falls back to browser printing.`);
  if (env.PDF_CHROME_NO_SANDBOX) notes.push('PDF_CHROME_NO_SANDBOX=true: Chrome runs without its sandbox (expected in the Docker image; rendering is offline with JavaScript disabled).');
  if (!ocrAvailable) notes.push('OCR is unavailable: scanned PDFs cannot be imported.');

  return { errors, warnings, notes };
}

// Which variables are set, without values. Non-secret settings show their value.
const SHOW_VALUE = new Set(['NODE_ENV', 'PORT', 'SERVE_FRONTEND', 'TRUST_PROXY', 'COOKIE_SAMESITE', 'COOKIE_SECURE', 'APP_URL', 'CORS_ORIGINS', 'AI_MODEL', 'AI_DISABLED', 'AI_REFUSAL_FALLBACK', 'AI_TIMEOUT_MS', 'AI_MAX_RETRIES', 'EMBEDDINGS_MODEL', 'EMBEDDINGS_DISABLED', 'SEMANTIC_STRONG', 'SEMANTIC_PARTIAL', 'SMTP_PORT', 'SMTP_SECURE', 'REMINDER_INTERVAL_MINUTES', 'OCR_ENABLED', 'OCR_MAX_PAGES', 'OCR_TIMEOUT_MS', 'OCR_CONCURRENCY', 'PDF_ENABLED', 'PDF_CHROME_PATH', 'PDF_CHROME_NO_SANDBOX', 'PDF_TIMEOUT_MS', 'PDF_CONCURRENCY', 'LOG_LEVEL', 'JWT_EXPIRES_IN']);
const VARIABLES = ['NODE_ENV', 'PORT', 'MONGODB_URL', 'JWT_SECRET', 'JWT_EXPIRES_IN', 'APP_URL', 'CORS_ORIGINS', 'COOKIE_SAMESITE', 'COOKIE_SECURE', 'TRUST_PROXY', 'SERVE_FRONTEND',
  'ANTHROPIC_API_KEY', 'AI_MODEL', 'AI_BASE_URL', 'AI_TIMEOUT_MS', 'AI_MAX_RETRIES', 'AI_REFUSAL_FALLBACK', 'AI_DISABLED',
  'VOYAGE_API_KEY', 'EMBEDDINGS_MODEL', 'EMBEDDINGS_TIMEOUT_MS', 'EMBEDDINGS_DISABLED', 'SEMANTIC_STRONG', 'SEMANTIC_PARTIAL',
  'SMTP_HOST', 'SMTP_PORT', 'SMTP_USER', 'SMTP_PASS', 'SMTP_SECURE', 'MAIL_FROM', 'CONTACT_INBOX', 'SMTP_TEST_TO', 'REMINDER_INTERVAL_MINUTES',
  'OCR_ENABLED', 'OCR_MAX_PAGES', 'OCR_TIMEOUT_MS', 'OCR_CONCURRENCY',
  'PDF_ENABLED', 'PDF_CHROME_PATH', 'PDF_CHROME_NO_SANDBOX', 'PDF_TIMEOUT_MS', 'PDF_CONCURRENCY', 'PDF_SSR_BUNDLE',
  'RATE_LIMIT_API', 'RATE_LIMIT_AUTH', 'LOG_LEVEL'];

function describeVariables(raw = process.env) {
  return VARIABLES.map((name) => {
    const v = raw[name];
    if (v == null || v === '') return { name, state: 'not set' };
    if (SHOW_VALUE.has(name)) return { name, state: 'set', value: v };
    if (name === 'MONGODB_URL') return { name, state: 'set', value: `${String(v).split(':')[0]}, ${isLocalUrl(v) ? 'local host' : 'remote host'}` };
    return { name, state: 'set' };
  });
}

module.exports = { productionChecks, describeVariables, isLocalUrl };
