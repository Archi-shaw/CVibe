// Journeys B and C: moving applications on the board (mouse, keyboard, touch, failures), comparing
// resume versions, the A/B comparison, and an interview reminder email end to end.
const fs = require('fs');
const { test, expect, signUp, signIn, pageApi, apiClient, setRole, allowHttp, uniqueEmail, PASSWORD } = require('./fixtures');

const card = (page, id) => page.locator(`[data-app-id="${id}"]`);
const inColumn = (page, status, id) => page.locator(`[data-status="${status}"] [data-app-id="${id}"]`);

async function mouseDrag(page, id, status) {
  // Measure after any scrolling, so the press lands on the card itself.
  const col = page.locator(`[data-status="${status}"]`);
  await col.scrollIntoViewIfNeeded();
  await card(page, id).scrollIntoViewIfNeeded();
  const from = await card(page, id).boundingBox();
  const to = await col.boundingBox();
  await page.mouse.move(from.x + from.width / 2, from.y + from.height / 2);
  await page.mouse.down();
  await page.mouse.move(to.x + to.width / 2, to.y + 60, { steps: 12 });
  await page.mouse.up();
}

test('board drag and drop: Saved → Applied → Interview → Offer, persisted with history; failures revert', async ({ page }) => {
  // Wide enough to show all eight columns at once.
  await page.setViewportSize({ width: 2560, height: 900 });
  await signUp(page, { name: 'Dana Drag' });
  const api = await pageApi(page);
  const a = await api.post('/api/applications', { company: 'Dragco', title: 'Engineer', status: 'saved' });
  await page.goto('/applications');
  await expect(inColumn(page, 'saved', a.id)).toBeVisible();

  for (const [to, label] of [['applied', 'Applied'], ['interview', 'Interview'], ['offer', 'Offer']]) {
    const saved = page.waitForResponse((r) => r.url().endsWith(`/api/applications/${a.id}`) && r.request().method() === 'PATCH' && r.ok());
    await mouseDrag(page, a.id, to);
    await saved;
    await expect(inColumn(page, to, a.id)).toBeVisible();
    await expect(page.getByText(`Moved to ${label}`).first()).toBeVisible();
  }

  await page.reload();
  await expect(inColumn(page, 'offer', a.id)).toBeVisible();
  await card(page, a.id).click();
  const history = page.getByRole('dialog').locator('ol li');
  await expect(history).toHaveCount(4);
  await expect(history.first()).toContainText('Offer');
  await page.keyboard.press('Escape');

  // A failed save puts the card back where it was and says so.
  allowHttp(page, new RegExp(`/api/applications/${a.id}$`), 500);
  await page.route(`**/api/applications/${a.id}`, (route) => (route.request().method() === 'PATCH' ? route.fulfill({ status: 500, contentType: 'application/json', body: '{"error":{"code":"INTERNAL","message":"Something went wrong on our side."}}' }) : route.continue()));
  await mouseDrag(page, a.id, 'rejected');
  await expect(page.getByText(/Couldn.t move Dragco/)).toBeVisible();
  await expect(inColumn(page, 'offer', a.id)).toBeVisible();
  await page.unroute(`**/api/applications/${a.id}`);
  expect((await api.get(`/api/applications/${a.id}`)).status).toBe('offer');
});

test('keyboard moves with Alt + arrow keys, and touch drag after a long press', async ({ page, browser, context }) => {
  await signUp(page, { name: 'Kim Keys' });
  const api = await pageApi(page);
  const a = await api.post('/api/applications', { company: 'Keyco', title: 'Engineer', status: 'applied' });
  await page.goto('/applications');
  await card(page, a.id).focus();
  await page.keyboard.press('Alt+ArrowRight');
  await expect(inColumn(page, 'assessment', a.id)).toBeVisible();
  await expect(card(page, a.id)).toBeFocused();
  await page.keyboard.press('Alt+ArrowLeft');
  await expect(inColumn(page, 'applied', a.id)).toBeVisible();

  // Touch: hold the card, then drag it to the next column (Chrome's touch input via CDP).
  const touchCtx = await browser.newContext({ hasTouch: true, storageState: await context.storageState() });
  const tp = await touchCtx.newPage();
  await tp.goto('/applications');
  const from = await card(tp, a.id).boundingBox();
  const to = await tp.locator('[data-status="assessment"]').boundingBox();
  const cdp = await tp.context().newCDPSession(tp);
  const at = (x, y) => [{ x: Math.round(x), y: Math.round(y), id: 1 }];
  await cdp.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: at(from.x + from.width / 2, from.y + from.height / 2) });
  await tp.waitForTimeout(450);
  for (let i = 1; i <= 10; i++) await cdp.send('Input.dispatchTouchEvent', { type: 'touchMove', touchPoints: at(from.x + from.width / 2 + ((to.x + to.width / 2) - (from.x + from.width / 2)) * (i / 10), from.y + 30) });
  await cdp.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] });
  await expect(inColumn(tp, 'assessment', a.id)).toBeVisible();
  await touchCtx.close();
  expect((await api.get(`/api/applications/${a.id}`)).status).toBe('assessment');
});

test('version comparison: structured differences, and linking a version to an application', async ({ page }) => {
  await signUp(page, { name: 'Vera Versions' });
  const api = await pageApi(page);
  const r = await api.post('/api/resumes', { title: 'Main', summary: 'Backend engineer building APIs.', sections: [
    { id: 's1', type: 'experience', title: 'Experience', items: [{ id: 'e1', title: 'Engineer', subtitle: 'Acme', bullets: ['Built the billing API'] }] },
    { id: 's2', type: 'skills', title: 'Skills', items: [{ id: 'k1', title: 'Tech', tags: ['Node.js', 'Docker'] }] },
  ] });
  await api.post(`/api/resumes/${r.id}/versions`, { name: 'Before tailoring' });
  await api.put(`/api/resumes/${r.id}`, { summary: 'Senior backend engineer building payment APIs.', sections: [
    { id: 's1', type: 'experience', title: 'Experience', items: [{ id: 'e1', title: 'Engineer', subtitle: 'Acme', bullets: ['Built the billing API', 'Led the migration to Kubernetes'] }] },
    { id: 's2', type: 'skills', title: 'Skills', items: [{ id: 'k1', title: 'Tech', tags: ['Node.js', 'Kubernetes'] }] },
  ] });
  await page.goto(`/resume/${r.id}/versions`);
  await page.getByRole('button', { name: 'Compare' }).click();
  await expect(page.getByText('+ Kubernetes')).toBeVisible();
  await expect(page.locator('span', { hasText: /^Docker$/ }).first()).toHaveClass(/line-through/);
  await expect(page.getByText('+ Led the migration to Kubernetes')).toBeVisible();
  await expect(page.getByText('Senior backend', { exact: true })).toBeVisible();
  await expect(page.getByText(/Saved .* \(versions never change\)/)).toBeVisible();
  await expect(page.getByText(/^Full text diff/)).toBeVisible();

  await page.getByRole('button', { name: 'Use Before tailoring in an application' }).click();
  const dialog = page.getByRole('dialog');
  await dialog.getByLabel('Company').fill('Globex');
  await dialog.getByLabel('Job title').fill('Backend Engineer');
  await dialog.getByRole('button', { name: 'Add application' }).click();
  await expect(page.getByText('Application linked to “Before tailoring”')).toBeVisible();
  await expect(page.getByRole('row', { name: /Before tailoring/ })).toContainText('1 application');
});

test('A/B testing: real counts, an honest verdict, and linking unassigned applications', async ({ page }) => {
  await signUp(page, { name: 'Abe Testing' });
  const api = await pageApi(page);
  const r = await api.post('/api/resumes', { title: 'Main' });
  const vA = await api.post(`/api/resumes/${r.id}/versions`, { name: 'Version A' });
  const vB = await api.post(`/api/resumes/${r.id}/versions`, { name: 'Version B' });
  const mk = async (v, statuses) => { const x = await api.post('/api/applications', { company: `Co ${Math.random().toString(36).slice(2, 6)}`, title: 'Dev', status: 'saved', ...(v ? { resumeVersionId: v } : {}) }); for (const st of statuses) await api.patch(`/api/applications/${x.id}`, { status: st }); return x; };
  await mk(vA.id, ['applied', 'interview']);
  await mk(vA.id, ['applied', 'rejected']);
  await mk(vB.id, ['applied']);
  const loose = await mk(null, ['applied']);
  await page.goto('/ab-testing');
  await page.getByLabel('Version A').selectOption(vA.id);
  await page.getByLabel('Version B').selectOption(vB.id);
  await expect(page.getByText('Not enough data', { exact: true })).toBeVisible();
  await expect(page.getByText(/Version A has 2 and Version B has 1 submitted applications/)).toBeVisible();
  await expect(page.getByRole('row', { name: /^Submitted/ })).toContainText(/2\s*1/);
  await page.locator('li', { hasText: loose.company }).getByRole('button', { name: 'Sent with B' }).click();
  await expect(page.getByText(`Linked ${loose.company} to “Version B”`)).toBeVisible();
  await expect(page.getByRole('row', { name: /^Submitted/ })).toContainText(/2\s*2/);
});

test('reminders: opt in, schedule an interview, and the email arrives (Journey B)', async ({ page, browser, baseURL }) => {
  const { email } = await signUp(page, { name: 'Remy Reminder' });
  await page.goto('/settings');
  await page.getByRole('switch', { name: /Email me reminders/ }).click();
  await page.getByLabel('Remind me about interviews').selectOption('2');
  await page.getByRole('button', { name: 'Save reminder settings' }).click();
  await expect(page.getByText('Reminder settings saved')).toBeVisible();
  const api = await pageApi(page);
  await api.post('/api/applications', { company: 'Remindly', title: 'Platform Engineer', status: 'interview', interviewAt: new Date(Date.now() + 90 * 60e3).toISOString() });

  const adminEmail = uniqueEmail('admin');
  const adm = await apiClient(baseURL);
  await adm.post('/api/auth/register', { name: 'Ada Admin', email: adminEmail, password: PASSWORD });
  setRole(adminEmail, 'admin');
  const { ctx, page: admin } = await signIn(browser, adminEmail);
  await admin.goto('/admin');
  await admin.getByRole('tab', { name: 'Email' }).click();
  await expect(admin.getByText('SMTP is configured')).toBeVisible();
  await admin.getByRole('button', { name: 'Run reminder sweep now' }).click();
  await expect(admin.getByText(/\d+ reminder\(s\) sent/)).toBeVisible();
  await ctx.close();
  await adm.ctx.dispose();

  const outbox = fs.readFileSync(process.env.E2E_OUTBOX || require('path').join(__dirname, '.tmp', 'outbox.jsonl'), 'utf8').trim().split('\n').filter(Boolean).map((l) => JSON.parse(l));
  const mail = outbox.find((m) => m.to === email);
  expect(mail.subject).toBe('Interview reminder: Remindly');
  expect(mail.text).toMatch(/Interview: Platform Engineer at Remindly/);
  await page.reload();
  await expect(page.getByText('Recent reminder emails')).toBeVisible();
});
