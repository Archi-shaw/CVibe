// End-to-end tests against the production build in single-service mode (the API serves the SPA,
// with CSP, secure cookies and rate limits on), using the locally installed Google Chrome.
//   npm install && npm run test:e2e        (needs a local MongoDB; see README → Testing)
const { defineConfig, devices } = require('@playwright/test');

const PORT = Number(process.env.E2E_PORT || 8090);
const BASE = `http://localhost:${PORT}`;
const MONGO = process.env.E2E_MONGODB_URL || 'mongodb://127.0.0.1:27017/cvibe_e2e';

module.exports = defineConfig({
  testDir: './e2e',
  fullyParallel: false,
  workers: 1,
  timeout: 60_000,
  expect: { timeout: 10_000 },
  reporter: [['list']],
  outputDir: 'e2e/.results',
  use: { baseURL: BASE, trace: 'retain-on-failure', screenshot: 'only-on-failure' },
  projects: [{ name: 'chrome', use: { ...devices['Desktop Chrome'], channel: 'chrome' } }],
  webServer: {
    command: 'npm run build && node e2e/start-server.js',
    url: `${BASE}/api/health`,
    reuseExistingServer: false,
    timeout: 180_000,
    stdout: 'ignore',
    env: {
      NODE_ENV: 'production',
      SERVE_FRONTEND: 'true',
      PORT: String(PORT),
      MONGODB_URL: MONGO,
      JWT_SECRET: 'e2e-only-secret-never-used-outside-local-tests-0123456789',
      APP_URL: BASE,
      CORS_ORIGINS: BASE,
      TRUST_PROXY: '0',
      ANTHROPIC_API_KEY: '',
      VOYAGE_API_KEY: '',
      SMTP_HOST: '',
      REMINDER_INTERVAL_MINUTES: '0',
      LOG_LEVEL: 'warn',
      E2E_FAKES: '1',
      // The suite signs up dozens of users and makes thousands of requests from one address;
      // production keeps the defaults (20 sign-in attempts per 15 minutes, 300 requests a minute).
      RATE_LIMIT_AUTH: '500',
      RATE_LIMIT_API: '5000',
      E2E_OUTBOX: require('path').join(__dirname, 'e2e', '.tmp', 'outbox.jsonl'),
    },
  },
});
