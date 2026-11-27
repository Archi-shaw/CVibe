// Shared E2E helpers. Every test fails if the page logs a console error, throws, gets a 5xx, or
// gets a 4xx that the test did not declare with allowHttp().
const { test: base, expect, request } = require('@playwright/test');
const { execFileSync } = require('child_process');
const path = require('path');

let seq = 0;
const uniqueEmail = (prefix = 'user') => `${prefix}.${Date.now()}.${seq += 1}@example.com`;
const PASSWORD = 'E2e-passw0rd';

const allowed = new WeakMap();
// Declares an expected error response, e.g. allowHttp(page, /\/api\/auth\/login$/, 401).
const allowHttp = (page, urlRe, status) => allowed.get(page).push({ urlRe, status });

const test = base.extend({
  page: async ({ page }, use) => {
    const problems = [];
    allowed.set(page, []);
    page.on('console', (m) => {
      // The browser logs every 4xx/5xx fetch; those are judged by the response listener below.
      if (m.type() === 'error' && !/^Failed to load resource: the server responded with a status of \d{3}/.test(m.text())) problems.push(`console: ${m.text()}`);
    });
    page.on('pageerror', (e) => problems.push(`pageerror: ${e.message}`));
    page.on('response', (r) => {
      const st = r.status();
      if (st < 400) return;
      if (allowed.get(page).some((a) => a.status === st && a.urlRe.test(r.url()))) return;
      problems.push(`HTTP ${st} ${r.request().method()} ${r.url()}`);
    });
    await use(page);
    expect(problems, 'no console errors, page errors or unexpected HTTP errors').toEqual([]);
  },
});

async function signUp(page, { name = 'E2E User', email = uniqueEmail(), password = PASSWORD, recruiter = false, company = 'Hire Co' } = {}) {
  await page.goto('/signup');
  if (recruiter) await page.getByRole('radio', { name: 'Recruiter' }).click();
  await page.getByLabel('Full name').fill(name);
  await page.getByLabel('Email address').fill(email);
  await page.getByLabel('Password', { exact: true }).fill(password);
  if (recruiter) await page.getByLabel('Company').fill(company);
  await page.getByRole('checkbox').check();
  await page.getByRole('button', { name: 'Create account' }).click();
  await expect(page).toHaveURL(recruiter ? /\/recruiter$/ : /\/dashboard$/);
  return { name, email, password };
}

// API client that behaves like the SPA (cookie session + CSRF header), for fast test setup.
async function apiClient(baseURL) {
  const ctx = await request.newContext({ baseURL });
  const token = (await (await ctx.get('/api/auth/csrf')).json()).data.csrfToken;
  const send = (method) => async (url, data) => {
    const res = await ctx[method](url, { data, headers: { 'X-CSRF-Token': token } });
    if (!res.ok()) throw new Error(`${method.toUpperCase()} ${url} → ${res.status()} ${await res.text()}`);
    return (await res.json()).data;
  };
  return { ctx, get: async (url) => (await (await ctx.get(url)).json()).data, post: send('post'), put: send('put'), patch: send('patch') };
}

// API calls as the user signed in to `page` (same cookies, plus the CSRF header), for fast setup.
async function pageApi(page) {
  const token = (await (await page.request.get('/api/auth/csrf')).json()).data.csrfToken;
  const send = (method) => async (url, data) => {
    const res = await page.request[method](url, { data, headers: { 'X-CSRF-Token': token } });
    if (!res.ok()) throw new Error(`${method.toUpperCase()} ${url} → ${res.status()} ${await res.text()}`);
    return (await res.json()).data;
  };
  return { get: async (url) => (await (await page.request.get(url)).json()).data, post: send('post'), put: send('put'), patch: send('patch') };
}

// Signs a fresh browser context in with the UI (used for second users such as admins).
async function signIn(browser, email, options = {}) {
  const ctx = await browser.newContext(options);
  const page = await ctx.newPage();
  await page.goto('/login');
  await page.getByLabel('Email address').fill(email);
  await page.getByLabel('Password', { exact: true }).fill(PASSWORD);
  await page.getByRole('button', { name: 'Sign in' }).click();
  await page.waitForURL(/\/(dashboard|recruiter)$/);
  return { ctx, page };
}

// Promotes an account with the real admin bootstrap script.
function setRole(email, role) {
  execFileSync('node', [path.join(__dirname, '..', 'backend', 'scripts', 'set-role.js'), email, role], {
    env: { ...process.env, MONGODB_URL: process.env.E2E_MONGODB_URL || 'mongodb://127.0.0.1:27017/cvibe_e2e' },
    stdio: 'pipe',
  });
}

module.exports = { test, expect, signUp, signIn, apiClient, pageApi, setRole, allowHttp, uniqueEmail, PASSWORD };
