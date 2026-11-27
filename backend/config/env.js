// Centralized environment configuration. Secrets come only from process.env.
const bool = (v, d = false) => (v == null || v === '' ? d : ['1', 'true', 'yes', 'on'].includes(String(v).toLowerCase()));
const int = (v, d) => (Number.isFinite(Number(v)) && v !== '' && v != null ? Number(v) : d);

const NODE_ENV = process.env.NODE_ENV || 'development';
const isProd = NODE_ENV === 'production';

const env = {
  NODE_ENV,
  isProd,
  isTest: NODE_ENV === 'test',
  PORT: int(process.env.PORT, 8000),
  MONGODB_URL: process.env.MONGODB_URL,
  JWT_SECRET: process.env.JWT_SECRET,
  JWT_EXPIRES_IN: process.env.JWT_EXPIRES_IN || '7d',
  APP_URL: (process.env.APP_URL || 'http://localhost:5173').replace(/\/$/, ''),
  CORS_ORIGINS: (process.env.CORS_ORIGINS || 'http://localhost:5173,https://cvibe.onrender.com').split(',').map((s) => s.trim()).filter(Boolean),
  COOKIE_SAMESITE: (process.env.COOKIE_SAMESITE || 'lax').toLowerCase(),
  COOKIE_SECURE: bool(process.env.COOKIE_SECURE, isProd),
  TRUST_PROXY: int(process.env.TRUST_PROXY, isProd ? 1 : 0),
  SERVE_FRONTEND: bool(process.env.SERVE_FRONTEND, false),
  // AI
  ANTHROPIC_API_KEY: process.env.ANTHROPIC_API_KEY || '',
  AI_MODEL: process.env.AI_MODEL || 'claude-opus-5-5',
  // Anthropic API endpoint. Deliberately not ANTHROPIC_BASE_URL, which developer tools set for their own proxies.
  AI_BASE_URL: process.env.AI_BASE_URL || 'https://api.anthropic.com',
  AI_TIMEOUT_MS: int(process.env.AI_TIMEOUT_MS, 90000),
  AI_MAX_RETRIES: int(process.env.AI_MAX_RETRIES, 2),
  AI_REFUSAL_FALLBACK: bool(process.env.AI_REFUSAL_FALLBACK, true),
  AI_DISABLED: bool(process.env.AI_DISABLED, false),
  // Embeddings (optional; Voyage AI). Enables semantic responsibility alignment in job matching.
  VOYAGE_API_KEY: process.env.VOYAGE_API_KEY || '',
  EMBEDDINGS_MODEL: process.env.EMBEDDINGS_MODEL || 'voyage-4-lite',
  EMBEDDINGS_TIMEOUT_MS: int(process.env.EMBEDDINGS_TIMEOUT_MS, 15000),
  EMBEDDINGS_DISABLED: bool(process.env.EMBEDDINGS_DISABLED, false),
  // Cosine-similarity cut-offs for "strong" and "partial" alignment. Provisional until calibrated
  // with `npm run eval:semantic` against the configured model.
  SEMANTIC_STRONG: Number(process.env.SEMANTIC_STRONG) || 0.6,
  SEMANTIC_PARTIAL: Number(process.env.SEMANTIC_PARTIAL) || 0.45,
  // OCR for scanned PDFs (Tesseract). Per job: at most OCR_MAX_PAGES pages and OCR_TIMEOUT_MS.
  OCR_ENABLED: bool(process.env.OCR_ENABLED, true),
  OCR_MAX_PAGES: int(process.env.OCR_MAX_PAGES, 5),
  OCR_TIMEOUT_MS: int(process.env.OCR_TIMEOUT_MS, 90000),
  OCR_CONCURRENCY: int(process.env.OCR_CONCURRENCY, 1),
  // Server-side PDF export (headless Chrome via playwright-core).
  PDF_ENABLED: bool(process.env.PDF_ENABLED, true),
  PDF_CHROME_PATH: process.env.PDF_CHROME_PATH || '',
  // For containers where Chrome's sandbox cannot start (no user namespaces, or running as root).
  // The Dockerfile sets it; rendering is offline with JavaScript disabled either way.
  PDF_CHROME_NO_SANDBOX: bool(process.env.PDF_CHROME_NO_SANDBOX, false),
  PDF_TIMEOUT_MS: int(process.env.PDF_TIMEOUT_MS, 20000),
  PDF_CONCURRENCY: int(process.env.PDF_CONCURRENCY, 2),
  PDF_SSR_BUNDLE: process.env.PDF_SSR_BUNDLE || '',
  // Email
  SMTP_HOST: process.env.SMTP_HOST || '',
  SMTP_PORT: int(process.env.SMTP_PORT, 587),
  SMTP_USER: process.env.SMTP_USER || '',
  SMTP_PASS: process.env.SMTP_PASS || '',
  SMTP_SECURE: bool(process.env.SMTP_SECURE, false),
  MAIL_FROM: process.env.MAIL_FROM || 'CVibe <no-reply@cvibe.app>',
  // The only address the admin "send test email" action and `npm run email:test` may send to.
  SMTP_TEST_TO: process.env.SMTP_TEST_TO || '',
  // How often the email reminder sweep runs (0 disables it). Only sends when SMTP is configured.
  REMINDER_INTERVAL_MS: int(process.env.REMINDER_INTERVAL_MINUTES, 60) * 60e3,
};

function assertEnv() {
  const missing = ['MONGODB_URL', 'JWT_SECRET'].filter((k) => !env[k]);
  if (missing.length) throw new Error(`Missing required environment variables: ${missing.join(', ')}`);
  if (env.isProd && env.JWT_SECRET.length < 32) throw new Error('JWT_SECRET must be at least 32 characters in production');
}

module.exports = { env, assertEnv };
