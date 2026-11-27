const { test, expect, signUp, apiClient, allowHttp, uniqueEmail, PASSWORD } = require('./fixtures');

test('protected pages redirect to sign-in and return there afterwards', async ({ page, baseURL }) => {
  const email = uniqueEmail('returning');
  const c = await apiClient(baseURL);
  await c.post('/api/auth/register', { name: 'Rhea Return', email, password: PASSWORD });
  await c.ctx.dispose();
  await page.goto('/applications');
  await expect(page).toHaveURL(/\/login/);
  await page.getByLabel('Email address').fill(email);
  await page.getByLabel('Password', { exact: true }).fill(PASSWORD);
  await page.getByRole('button', { name: 'Sign in' }).click();
  await expect(page).toHaveURL(/\/applications$/);
});

test('sign up, session persists across reload, sign out, sign back in', async ({ page, context }) => {
  const { email } = await signUp(page, { name: 'Avery Auth' });
  await expect(page.getByText('Avery', { exact: false }).first()).toBeVisible();

  // Session cookie is HttpOnly, SameSite=Lax and Secure (production mode), and invisible to JS.
  const cookie = (await context.cookies()).find((c) => c.name === 'cvibe_session');
  expect(cookie).toMatchObject({ httpOnly: true, sameSite: 'Lax', secure: true });
  expect(await page.evaluate(() => document.cookie)).not.toContain('cvibe_session');

  await page.reload();
  await expect(page).toHaveURL(/\/dashboard$/);

  await page.getByRole('button', { name: /Avery/ }).click();
  await page.getByRole('menuitem', { name: 'Sign out' }).click();
  await expect(page).toHaveURL(/\/login/);
  await page.goto('/dashboard');
  await expect(page).toHaveURL(/\/login/);

  await page.getByLabel('Email address').fill(email);
  allowHttp(page, /\/api\/auth\/login$/, 401);
  await page.getByLabel('Password', { exact: true }).fill('wrong-password-1');
  await page.getByRole('button', { name: 'Sign in' }).click();
  await expect(page.getByRole('alert')).toContainText('Invalid email or password');
  await page.getByLabel('Password', { exact: true }).fill(PASSWORD);
  await page.getByRole('button', { name: 'Sign in' }).click();
  await expect(page).toHaveURL(/\/dashboard$/);
});

test('mutating API calls without the CSRF token are rejected', async ({ page }) => {
  await signUp(page);
  const res = await page.request.post('/api/resumes', { data: { title: 'No token' } });
  expect(res.status()).toBe(403);
  expect((await res.json()).error.code).toBe('CSRF_INVALID');
});

test('production security headers are set on the SPA', async ({ page }) => {
  const res = await page.goto('/');
  const h = res.headers();
  expect(h['content-security-policy']).toContain("default-src 'self'");
  expect(h['strict-transport-security']).toBeTruthy();
  expect(h['x-content-type-options']).toBe('nosniff');
  expect(h['x-powered-by']).toBeUndefined();
  const spa = await page.request.get('/some/deep/link');
  expect(spa.status()).toBe(200);
  const indexHtml = await spa.text();
  expect(indexHtml).toContain('<div id="root">');
  expect(spa.headers()['cache-control']).not.toContain('immutable');
  // Fingerprinted build assets are cached for a year; a missing asset is a 404, not the SPA page.
  const asset = /src="(\/assets\/[^"]+\.js)"/.exec(indexHtml)[1];
  const js = await page.request.get(asset);
  expect(js.status()).toBe(200);
  expect(js.headers()['cache-control']).toContain('immutable');
  expect((await page.request.get('/assets/missing-file.js')).status()).toBe(404);
  // Unknown API paths answer with JSON (401 before sign-in, so route names aren't revealed), never the SPA.
  const unknown = await page.request.get('/api/does-not-exist');
  expect(unknown.status()).toBe(401);
  expect((await unknown.json()).error.code).toBe('UNAUTHORIZED');
});
