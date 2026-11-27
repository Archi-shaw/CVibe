// Journey A, AI resume optimization: upload a scanned resume (OCR) → review → analyze with AI →
// generate a summary → rewrite a bullet → export a server-generated PDF that matches the browser
// export. AI and embeddings run on the E2E stand-ins (e2e/fake-providers.js), whose output is
// tagged "[test model]"; OCR and PDF rendering are the real implementations.
const fs = require('fs');
const path = require('path');
const { test, expect, signUp } = require('./fixtures');
const { makePdfPages, SAMPLE_RESUME_LINES } = require('../backend/tests/fixtures');

test.describe.configure({ mode: 'serial' });
let cookies; let resumeUrl;
test.beforeEach(async ({ context }) => { if (cookies) await context.addCookies(cookies); });

const backend = (m) => require(path.join(__dirname, '..', 'backend', 'node_modules', m));
async function pdfInfo(buf) {
  const { PDFParse } = backend('pdf-parse');
  const p = new PDFParse({ data: new Uint8Array(buf) });
  try {
    const text = await p.getText();
    const shot = await p.getScreenshot({ partial: [1], desiredWidth: 700, imageBuffer: true, imageDataUrl: false });
    return { pages: text.total, text: text.text.replace(/-- \d+ of \d+ --/g, '').replace(/\s+/g, ' ').trim().toLowerCase(), png: Buffer.from(shot.pages[0].data) };
  } finally { await p.destroy(); }
}
async function pixelDiff(pngA, pngB) {
  const { createCanvas, loadImage } = backend('@napi-rs/canvas');
  const [a, b] = await Promise.all([loadImage(pngA), loadImage(pngB)]);
  const w = Math.min(a.width, b.width); const h = Math.min(a.height, b.height);
  const read = (img) => { const c = createCanvas(w, h); const g = c.getContext('2d'); g.drawImage(img, 0, 0, w, h); return g.getImageData(0, 0, w, h).data; };
  const x = read(a); const y = read(b);
  let diff = 0;
  for (let i = 0; i < x.length; i += 4) if (Math.abs(x[i] - y[i]) + Math.abs(x[i + 1] - y[i + 1]) + Math.abs(x[i + 2] - y[i + 2]) > 96) diff += 1;
  return diff / (w * h);
}

test('a scanned PDF is read with OCR, reviewed, and saved', async ({ page, context }) => {
  await signUp(page, { name: 'Sam Scanner' });
  cookies = await context.cookies();
  const file = test.info().outputPath('scanned-resume.pdf');
  fs.writeFileSync(file, makePdfPages([{ kind: 'scan', lines: SAMPLE_RESUME_LINES }]));
  await page.goto('/resumes/import');
  await page.locator('input[type=file]').setInputFiles(file);
  await expect(page.getByRole('heading', { name: 'Review extracted information' })).toBeVisible({ timeout: 60_000 });
  await expect(page.getByText(/was read from a scan with OCR \(confidence \d+%\)/)).toBeVisible();
  await page.getByRole('button', { name: 'Create resume' }).click();
  await expect(page).toHaveURL(/\/resume\/[a-f0-9]{24}$/);
  resumeUrl = page.url();
  const cv = page.getByTestId('resume-preview').locator('.cv');
  await expect(cv).toContainText('Jordan Rivera');
  await expect(cv).toContainText('Acme Analytics');
});

test('AI review adds every feedback section next to the deterministic score', async ({ page }) => {
  await page.goto('/analyzer');
  await page.getByRole('switch', { name: /Include AI qualitative review/ }).click();
  await page.getByRole('button', { name: 'Analyze' }).click();
  const aiCard = page.locator('.card', { has: page.getByText('Missing information', { exact: true }) });
  for (const h of ['Professional summary', 'Recommended next steps', 'Suggested rewrites']) await expect(aiCard.getByText(h, { exact: true })).toBeVisible();
  await expect(aiCard.getByText(/\[test model\]/).first()).toBeVisible();
  await expect(page.getByText('AI-generated').first()).toBeVisible();
});

test('AI summary and bullet rewrite are reviewed before they change the resume', async ({ page }) => {
  await page.goto(resumeUrl);
  await page.getByRole('button', { name: 'Generate summary' }).click();
  const dialog = page.getByRole('dialog');
  await dialog.getByLabel('Target role').selectOption('backend');
  await dialog.getByRole('button', { name: 'Generate summaries' }).click();
  await expect(dialog.getByText('Fit for Backend Developer')).toBeVisible();
  let saved = page.waitForResponse((r) => /\/api\/resumes\/[a-f0-9]{24}$/.test(r.url()) && r.request().method() === 'PUT' && r.ok());
  await dialog.getByRole('button', { name: 'Use this summary' }).first().click();
  await saved;
  await expect(page.getByLabel('Professional summary')).toHaveValue(/\[test model\] Backend Developer candidate/);

  // Entries start collapsed; open the first job to reach its bullets.
  await page.getByText('Software Engineer — Acme Analytics').first().click();
  await page.getByRole('button', { name: 'Improve with AI' }).first().click();
  await expect(dialog.getByRole('tab', { name: 'Rewrite' })).toHaveAttribute('aria-selected', 'true');
  await dialog.getByRole('radio', { name: 'Fix grammar' }).click();
  await dialog.getByRole('button', { name: 'Improve text' }).click();
  await expect(dialog.getByText('tightened the wording')).toBeVisible();
  saved = page.waitForResponse((r) => /\/api\/resumes\/[a-f0-9]{24}$/.test(r.url()) && r.request().method() === 'PUT' && r.ok());
  await dialog.getByRole('button', { name: 'Replace bullet' }).click();
  await saved;
  await expect(page.getByLabel('Bullet 1').first()).toHaveValue(/^\[test model\] /);
});

test('server PDF: downloads, previews, and matches the browser export', async ({ page, browser }) => {
  await page.addInitScript(() => { window.print = function capturePrint() { window.top.__printedHtml = document.documentElement.outerHTML; }; });
  await page.goto(resumeUrl);
  const [download] = await Promise.all([page.waitForEvent('download'), page.getByRole('button', { name: 'Download PDF' }).click()]);
  expect(download.suggestedFilename()).toMatch(/\.pdf$/);
  const serverPdf = fs.readFileSync(await download.path());
  expect(serverPdf.subarray(0, 5).toString()).toBe('%PDF-');

  await page.getByRole('button', { name: 'Print / Save as PDF' }).click();
  const html = await (await page.waitForFunction(() => window.top.__printedHtml)).jsonValue();
  const printer = await browser.newPage();
  await printer.goto('/');
  await printer.setContent(html, { waitUntil: 'networkidle' });
  const browserPdf = await printer.pdf({ preferCSSPageSize: true, printBackground: true });
  await printer.close();

  const s = await pdfInfo(serverPdf);
  const b = await pdfInfo(browserPdf);
  expect(s.pages).toBe(b.pages);
  expect(s.text).toBe(b.text);
  const diff = await pixelDiff(s.png, b.png);
  expect(diff, `share of differing pixels on page 1: ${(diff * 100).toFixed(2)}%`).toBeLessThan(0.02);

  await page.getByRole('button', { name: 'Preview PDF' }).click();
  const src = await page.getByTitle('PDF preview').getAttribute('src');
  expect(src).toMatch(/\/pdf\?disposition=inline$/);
  // Production headers for the inline PDF: no CSP (object-src 'none' would blank Chrome's PDF
  // viewer), framing limited to CVibe itself, never cached.
  const inline = await page.request.get(src);
  expect(inline.status()).toBe(200);
  expect(inline.headers()['content-type']).toBe('application/pdf');
  expect(inline.headers()['content-security-policy']).toBeUndefined();
  expect(inline.headers()['x-frame-options']).toBe('SAMEORIGIN');
  expect(inline.headers()['cache-control']).toBe('no-store');
});
