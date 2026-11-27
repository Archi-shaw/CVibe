// The core product workflow, in order, as one signed-in user:
// import → review → edit + autosave → templates → PDF export → job match → track → status history
// → analytics → portfolio publish → anonymous public page.
const fs = require('fs');
const path = require('path');
const { test, expect, signUp } = require('./fixtures');
const { makePdf, SAMPLE_RESUME_LINES } = require('../backend/tests/fixtures');

test.describe.configure({ mode: 'serial' });

const JD = `Senior Full Stack Engineer
Responsibilities:
- Build React dashboards and Node.js services for analytics customers
- Own REST APIs end to end, from design to production
Requirements:
- 3+ years of professional software experience
- Strong React, Node.js and PostgreSQL skills
- Experience with Kubernetes
Nice to have:
- GraphQL`;

let cookies;
let resumeUrl;
let slug;

test.beforeEach(async ({ context }) => { if (cookies) await context.addCookies(cookies); });

const preview = (page) => page.getByTestId('resume-preview').locator('.cv');
const resumeSaved = (page) => page.waitForResponse((r) => /\/api\/resumes\/[a-f0-9]{24}$/.test(r.url()) && r.request().method() === 'PUT' && r.ok());

test('import a PDF, review the extraction, create the resume', async ({ page, context }) => {
  await signUp(page, { name: 'Jordan Rivera' });
  cookies = await context.cookies();
  const file = test.info().outputPath('jordan-rivera.pdf');
  fs.writeFileSync(file, makePdf(SAMPLE_RESUME_LINES));

  await page.goto('/resumes/import');
  await page.locator('input[type=file]').setInputFiles(file);
  await expect(page.getByRole('heading', { name: 'Review extracted information' })).toBeVisible();
  await page.getByRole('button', { name: 'Create resume' }).click();
  await expect(page).toHaveURL(/\/resume\/[a-f0-9]{24}$/);
  resumeUrl = page.url();

  const cv = preview(page);
  for (const text of ['Jordan Rivera', 'jordan.rivera@example.com', 'Acme Analytics', 'Built React dashboards used by 2,000 analysts', 'University of Texas', 'PostgreSQL']) {
    await expect(cv).toContainText(text);
  }
});

test('editor autosaves and the data survives a reload', async ({ page }) => {
  await page.goto(resumeUrl);
  const saved = resumeSaved(page);
  await page.getByLabel('Headline').fill('Full Stack Engineer · React & Node.js');
  await page.getByLabel('Professional summary').fill('Full stack developer who builds React dashboards and Node.js APIs for analytics teams.');
  await saved;
  await page.reload();
  await expect(page.getByLabel('Headline')).toHaveValue('Full Stack Engineer · React & Node.js');
  await expect(preview(page)).toContainText('builds React dashboards and Node.js APIs');
});

test('the three templates are genuinely different and render the same content', async ({ page }) => {
  await page.goto(resumeUrl);
  await page.getByRole('tab', { name: 'Design' }).click();
  const looks = {};
  for (const [name, cls] of [['Modern Technical', 't-modern'], ['Academic / Research', 't-academic'], ['Minimal Professional', 't-minimal']]) {
    const saved = resumeSaved(page);
    await page.getByRole('button', { name: new RegExp(name.replace('/', '\\/')) }).click();
    await saved;
    const cv = preview(page);
    await expect(cv).toHaveClass(new RegExp(cls));
    for (const text of ['Jordan Rivera', 'Acme Analytics', 'University of Texas', 'CVibe']) await expect(cv).toContainText(text);
    looks[cls] = await cv.evaluate((el) => {
      const name = getComputedStyle(el.querySelector('.cv-name'));
      const header = el.querySelector('header');
      const heading = getComputedStyle(el.querySelector('.cv-heading'));
      return { font: name.fontFamily, nameAlign: getComputedStyle(header).textAlign, headerBorder: getComputedStyle(header).borderLeftWidth, headingCase: heading.textTransform, headingVariant: heading.fontVariantCaps };
    });
  }
  expect(looks['t-academic'].font).toMatch(/Georgia|Times/);
  expect(looks['t-academic'].nameAlign).toBe('center');
  expect(looks['t-academic'].headingVariant).toBe('small-caps');
  expect(parseFloat(looks['t-modern'].headerBorder)).toBeGreaterThan(0);
  expect(looks['t-minimal'].headingCase).toBe('uppercase');
  expect(new Set(Object.values(looks).map((l) => JSON.stringify(l))).size).toBe(3);
});

test('PDF export: the printed document is one A4 page of selectable text', async ({ page, browser }) => {
  // react-to-print prints from an iframe (srcdoc). Capture the document it hands to print().
  await page.addInitScript(() => {
    window.print = function capturePrint() { window.top.__printedHtml = document.documentElement.outerHTML; };
  });
  await page.goto(resumeUrl);
  await page.getByRole('button', { name: 'Print / Save as PDF' }).click();
  const html = await (await page.waitForFunction(() => window.top.__printedHtml)).jsonValue();
  expect(html).toContain('@page { size: A4');

  const printer = await browser.newPage();
  await printer.goto('/');
  await printer.setContent(html, { waitUntil: 'networkidle' });
  const pdf = await printer.pdf({ preferCSSPageSize: true, printBackground: true });
  await printer.close();
  fs.writeFileSync(test.info().outputPath('export.pdf'), pdf);

  const { PDFParse } = require(path.join(__dirname, '..', 'backend', 'node_modules', 'pdf-parse'));
  const parser = new PDFParse({ data: new Uint8Array(pdf) });
  const result = await parser.getText();
  await parser.destroy();
  expect(result.total).toBe(1);
  const text = result.text.replace(/\s+/g, ' ');
  for (const t of ['Jordan Rivera', 'Full Stack Engineer', 'Acme Analytics', 'Built React dashboards used by 2,000 analysts', 'University of Texas']) expect(text).toContain(t);
  // Reading order: name first, then the summary, then experience.
  expect(text.indexOf('Jordan Rivera')).toBeLessThan(text.indexOf('Acme Analytics'));
});

test('job match: requirements are extracted and the report explains the score', async ({ page }) => {
  await page.goto('/jobs');
  await page.getByRole('button', { name: 'Add job description' }).first().click();
  const form = page.getByRole('dialog');
  await form.getByLabel('Job title').fill('Senior Full Stack Engineer');
  await form.getByLabel('Company').fill('Globex');
  await form.getByLabel('Job description').fill(JD);
  await form.getByRole('button', { name: /Save job/ }).click();
  await expect(page.getByText('Job saved')).toBeVisible();

  await page.getByRole('button', { name: 'Run match' }).click();
  const report = page.locator('main');
  await expect(report.getByRole('heading', { name: 'Required skills' })).toBeVisible();
  const row = (skill) => report.locator('li', { hasText: skill }).first();
  await expect(row('Node.js')).toContainText('Present');
  await expect(row('PostgreSQL')).toContainText('Present');
  await expect(row('Kubernetes')).toContainText('Missing');
  await expect(report.getByText(/not a prediction/)).toBeVisible();
  await expect(report.getByText(/Kubernetes” is required/)).toBeVisible();
  // The E2E server runs a stand-in embedding model (e2e/fake-providers.js), so the semantic
  // section renders: supported and weak responsibilities, each with a similarity and a reason.
  const sem = report.locator('.card', { has: page.getByRole('heading', { name: /Responsibility alignment/ }) });
  await expect(sem).toContainText('fake-embeddings');
  await expect(sem.getByText(/^Supported \(\d+\)$/)).toBeVisible();
  await expect(sem.getByText(/^Missing or weakly supported \(\d+\)$/)).toBeVisible();
  await expect(sem.getByText(/similarity \d\.\d\d/).first()).toBeVisible();
  await expect(sem.getByText(/threshold of 0\.\d\d/).first()).toBeVisible();
});

test('track the application, move it through statuses with history', async ({ page }) => {
  await page.goto('/jobs');
  await page.getByRole('button', { name: /Senior Full Stack Engineer/ }).first().click();
  await page.getByRole('button', { name: 'Run match' }).click();
  await page.getByRole('button', { name: 'Track application' }).click();
  await page.getByRole('dialog').getByRole('button', { name: 'Add application' }).click();
  await expect(page).toHaveURL(/\/applications$/);

  await page.getByRole('button', { name: /Globex/ }).first().click();
  const dialog = page.getByRole('dialog');
  const history = dialog.locator('ol li');
  await dialog.getByLabel('Status').selectOption('applied');
  await expect(history).toHaveCount(2);
  await expect(history.first()).toContainText('Applied');
  await dialog.getByLabel('Status').selectOption('interview');
  await expect(history).toHaveCount(3);
  await expect(history.first()).toContainText('Interview');
  await page.keyboard.press('Escape');

  await page.getByRole('button', { name: 'Table' }).click();
  await expect(page.getByRole('row', { name: /Globex/ })).toBeVisible();
  await page.getByLabel('Filter by status').selectOption('offer');
  await expect(page.getByRole('row', { name: /Globex/ })).toHaveCount(0);
  await page.getByLabel('Filter by status').selectOption('');
  await page.getByRole('button', { name: 'Board' }).click();
});

test('analytics reflect the real records', async ({ page }) => {
  await page.goto('/analytics');
  const stat = (label) => page.locator('.card', { has: page.getByText(label, { exact: true }) }).first();
  await expect(stat('Resumes')).toContainText('1');
  await expect(stat('Applications')).toContainText('1');
  await expect(page.getByText(/Small samples swing a lot/)).toBeVisible();
});

test('portfolio: fill from resume, publish, and view anonymously without the private email', async ({ page, browser }) => {
  await page.goto('/portfolio');
  await page.getByRole('button', { name: 'Fill from resume' }).click();
  await page.getByRole('dialog').getByRole('button', { name: 'Fill from resume' }).click();
  await expect(page.getByLabel('Display name')).toHaveValue('Jordan Rivera');
  const contactEmail = await page.getByLabel('Contact email').inputValue();
  expect(contactEmail).toContain('@');
  // Filling from a resume saves immediately, so there is nothing left to save.
  await expect(page.getByRole('button', { name: 'Save', exact: true })).toBeDisabled();
  await page.getByRole('button', { name: 'Publish' }).click();
  await expect(page.getByText('Live', { exact: true })).toBeVisible();
  slug = (await page.getByRole('link', { name: 'Open' }).getAttribute('href')).replace('/p/', '');

  const anon = await browser.newContext();
  const pub = await anon.newPage();
  const res = await pub.goto(`/p/${slug}`);
  expect(res.status()).toBe(200);
  await expect(pub.getByRole('heading', { name: 'Jordan Rivera' })).toBeVisible();
  await expect(pub.getByText('Full stack developer who builds React dashboards')).toBeVisible();
  // Email stays private unless "Show contact email publicly" is turned on.
  await expect(pub.locator('body')).not.toContainText('jordan.rivera@example.com');
  await expect(pub.locator('body')).not.toContainText(contactEmail);
  expect(await pub.locator('a[href^="mailto:"]').count()).toBe(0);
  await anon.close();

  await page.getByRole('button', { name: 'Unpublish' }).click();
  await expect(page.getByText('Not published')).toBeVisible();
  const gone = await page.request.get(`/api/public/portfolio/${slug}`);
  expect(gone.status()).toBe(404);
});
