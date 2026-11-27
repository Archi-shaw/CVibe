// No data loss when the server is unreachable, empty states for new users, mobile layout and
// dark mode.
const { test, expect, signUp, allowHttp } = require('./fixtures');

test('edits made during a server outage are kept locally and can be restored', async ({ page }) => {
  await signUp(page, { name: 'Olive Offline' });
  await page.goto('/resumes');
  await page.getByRole('button', { name: /Create resume|New resume/ }).first().click();
  await page.getByPlaceholder('e.g. General SDE Resume').fill('Outage test');
  await page.getByRole('dialog').getByRole('button', { name: 'Create resume' }).click();
  await expect(page).toHaveURL(/\/resume\/[a-f0-9]{24}$/);

  // Simulate the API failing for saves only.
  allowHttp(page, /\/api\/resumes\/[a-f0-9]{24}$/, 503);
  await page.route(/\/api\/resumes\/[a-f0-9]{24}$/, (route) => (route.request().method() === 'PUT'
    ? route.fulfill({ status: 503, contentType: 'application/json', body: '{"error":{"code":"UNAVAILABLE","message":"down"}}' })
    : route.continue()));
  await page.getByLabel('Full name').fill('Olive Offline');
  await page.getByLabel('Professional summary').fill('Written while the server was down.');
  await expect(page.getByText(/not saved|Retry|Couldn.t save/i).first()).toBeVisible({ timeout: 15_000 });

  // The server comes back; reloading offers the locally kept edits.
  await page.unroute(/\/api\/resumes\/[a-f0-9]{24}$/);
  page.once('dialog', (d) => d.accept());
  await page.reload();
  await expect(page.getByText('Unsaved changes found')).toBeVisible();
  await page.getByRole('button', { name: 'Restore them' }).click();
  await expect(page.getByLabel('Full name')).toHaveValue('Olive Offline');
  await expect(page.getByLabel('Professional summary')).toHaveValue('Written while the server was down.');
});

test('new users see helpful empty states, not fake data', async ({ page }) => {
  await signUp(page, { name: 'Nina New' });
  await expect(page.getByText('Get set up')).toBeVisible();
  await page.goto('/applications');
  await expect(page.getByText('No applications yet')).toBeVisible();
  await page.goto('/analytics');
  await expect(page.getByText('Nothing to analyze yet')).toBeVisible();
});

test('mobile layouts have no horizontal scrolling and the menu works', async ({ page }) => {
  await page.setViewportSize({ width: 375, height: 812 });
  const noOverflow = async () => expect(await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth)).toBeLessThanOrEqual(1);
  await page.goto('/');
  await noOverflow();
  await signUp(page, { name: 'Milo Mobile' });
  await noOverflow();
  for (const path of ['/resumes', '/jobs', '/applications', '/portfolio', '/analytics', '/settings']) {
    await page.goto(path);
    await expect(page.locator('main')).toBeVisible();
    await noOverflow();
  }
  await page.getByRole('button', { name: 'Open menu' }).click();
  await page.getByRole('link', { name: 'Applications' }).click();
  await expect(page).toHaveURL(/\/applications$/);
});

test('dark mode follows the OS and the manual toggle persists', async ({ browser }) => {
  const ctx = await browser.newContext({ colorScheme: 'dark' });
  const page = await ctx.newPage();
  await page.goto('/');
  await expect(page.locator('html')).toHaveClass(/dark/);
  const bg = await page.evaluate(() => getComputedStyle(document.body).backgroundColor);
  const [r, g, b] = bg.match(/\d+/g).map(Number);
  expect((r + g + b) / 3).toBeLessThan(80);
  await ctx.close();

  const light = await browser.newContext({ colorScheme: 'light' });
  const p2 = await light.newPage();
  await signUp(p2, { name: 'Dana Dark' });
  await expect(p2.locator('html')).not.toHaveClass(/dark/);
  await p2.getByRole('button', { name: /Dana/ }).click();
  await p2.getByRole('menuitem', { name: 'Dark mode' }).click();
  await expect(p2.locator('html')).toHaveClass(/dark/);
  await p2.reload();
  await expect(p2.locator('html')).toHaveClass(/dark/);
  await light.close();
});
