// Server-side resume PDFs. The resume is rendered to static HTML by the same React template
// components the live preview uses (frontend/vite-project/dist-ssr, built by `npm run build`) and
// printed by headless Chrome through playwright-core: real vector text, never a screenshot. The
// browser runs offline with JavaScript disabled, so resume content cannot trigger any request.
const fs = require('fs');
const path = require('path');
const { pathToFileURL } = require('url');
const { env } = require('../../config/env');
const ApiError = require('../../utils/ApiError');
const logger = require('../../utils/logger');

const DEFAULT_BUNDLE = path.join(__dirname, '..', '..', '..', 'frontend', 'vite-project', 'dist-ssr', 'serverEntry.js');
const CHROME_CANDIDATES = ['/usr/bin/google-chrome', '/usr/bin/google-chrome-stable', '/usr/bin/chromium', '/usr/bin/chromium-browser', '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome'];
const IDLE_CLOSE_MS = 5 * 60e3;
const MAX_QUEUE = 8;

const bundlePath = () => env.PDF_SSR_BUNDLE || DEFAULT_BUNDLE;
const chromePath = () => [env.PDF_CHROME_PATH, ...CHROME_CANDIDATES].find((p) => p && fs.existsSync(p)) || null;

function status() {
  if (!env.PDF_ENABLED) return { server: false, reason: 'Server-side PDF export is turned off (PDF_ENABLED=false).' };
  if (!fs.existsSync(bundlePath())) return { server: false, reason: 'The PDF template bundle has not been built (run npm run build).' };
  if (!chromePath()) return { server: false, reason: 'No Chrome or Chromium was found on the server (set PDF_CHROME_PATH).' };
  return { server: true, reason: null };
}

let browserPromise = null;
let idleTimer = null;
let renderer = null;
let running = 0;
const waiting = [];

async function getBrowser() {
  clearTimeout(idleTimer);
  if (!browserPromise) {
    const { chromium } = require('playwright-core');
    browserPromise = chromium.launch({ executablePath: chromePath(), headless: true, args: env.PDF_CHROME_NO_SANDBOX ? ['--no-sandbox'] : [] })
      .then((b) => { b.on('disconnected', () => { browserPromise = null; }); return b; })
      .catch((err) => { browserPromise = null; throw err; });
  }
  return browserPromise;
}

function scheduleIdleClose() {
  clearTimeout(idleTimer);
  idleTimer = setTimeout(async () => {
    if (running || !browserPromise) return;
    const b = await browserPromise.catch(() => null);
    browserPromise = null;
    await b?.close().catch(() => {});
  }, IDLE_CLOSE_MS);
  idleTimer.unref();
}

async function acquire() {
  if (running < env.PDF_CONCURRENCY) { running += 1; return; }
  if (waiting.length >= MAX_QUEUE) throw new ApiError(503, 'PDF_BUSY', 'Many PDFs are being generated right now. Please try again in a moment.');
  await new Promise((resolve) => waiting.push(resolve));
  running += 1;
}

function release() {
  running -= 1;
  const next = waiting.shift();
  if (next) next(); else scheduleIdleClose();
}

async function loadRenderer() {
  if (!renderer) renderer = (await import(pathToFileURL(bundlePath()).href)).renderResumeHtml;
  return renderer;
}

// Returns the PDF as a Buffer. `resume` is resume content (the draft or a version snapshot).
async function renderResumePdf(resume, { title = 'Resume' } = {}) {
  const st = status();
  if (!st.server) throw new ApiError(503, 'PDF_RENDERER_UNAVAILABLE', `${st.reason} Use "Print / Save as PDF" instead.`);
  await acquire();
  const started = Date.now();
  let context;
  try {
    const html = (await loadRenderer())(resume, { title });
    const browser = await getBrowser();
    context = await browser.newContext({ javaScriptEnabled: false, offline: true });
    const page = await context.newPage();
    const work = (async () => {
      await page.setContent(html, { waitUntil: 'load', timeout: env.PDF_TIMEOUT_MS });
      return page.pdf({ preferCSSPageSize: true, printBackground: true, tagged: true, outline: true });
    })();
    let timer;
    const timeout = new Promise((_, reject) => { timer = setTimeout(() => reject(new ApiError(504, 'PDF_TIMEOUT', 'Generating the PDF took too long. Please try again, or use "Print / Save as PDF".')), env.PDF_TIMEOUT_MS); });
    const pdf = await Promise.race([work, timeout]).finally(() => clearTimeout(timer));
    logger.info('pdf.rendered', { ms: Date.now() - started, bytes: pdf.length });
    return pdf;
  } catch (err) {
    if (err instanceof ApiError) throw err;
    logger.error('pdf.failed', { error: err.message });
    throw new ApiError(502, 'PDF_FAILED', 'The PDF could not be generated. Please use "Print / Save as PDF" instead.');
  } finally {
    await context?.close().catch(() => {});
    release();
  }
}

async function shutdown() {
  clearTimeout(idleTimer);
  const b = await browserPromise?.catch(() => null);
  browserPromise = null;
  await b?.close().catch(() => {});
}

module.exports = { renderResumePdf, status, shutdown };
