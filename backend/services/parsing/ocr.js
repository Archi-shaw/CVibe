// OCR for scanned (image-only) PDF pages with Tesseract (tesseract.js + the English model shipped
// as an npm package, so nothing is downloaded at runtime). Each job runs in its own worker thread,
// so rendering and recognition never block the Express event loop, and a hard timeout terminates
// the worker. Jobs run one at a time (OCR_CONCURRENCY) with a short queue; no files are written.
const path = require('path');
const { Worker } = require('worker_threads');
const { env } = require('../../config/env');
const logger = require('../../utils/logger');

class OcrError extends Error {
  constructor(code, message) { super(message || code); this.code = code; }
}

const MAX_QUEUE = 4;
let running = 0;
const waiting = [];

function langPath() {
  try { return path.join(path.dirname(require.resolve('@tesseract.js-data/eng/package.json')), '4.0.0_best_int'); } catch { return null; }
}

function isAvailable() {
  if (!env.OCR_ENABLED) return false;
  try { require.resolve('tesseract.js'); return Boolean(langPath()); } catch { return false; }
}

async function acquire() {
  if (running < env.OCR_CONCURRENCY) { running += 1; return; }
  if (waiting.length >= MAX_QUEUE) throw new OcrError('OCR_BUSY');
  await new Promise((resolve) => waiting.push(resolve));
  running += 1;
}

function release() {
  running -= 1;
  const next = waiting.shift();
  if (next) next();
}

function runWorker(buffer, pages) {
  return new Promise((resolve, reject) => {
    const worker = new Worker(path.join(__dirname, 'ocrWorker.js'), {
      workerData: { pages, width: 1700, langPath: langPath() },
      resourceLimits: { maxOldGenerationSizeMb: 768 },
    });
    let settled = false;
    const done = (fn, value) => { if (settled) return; settled = true; clearTimeout(timer); worker.terminate().catch(() => {}); fn(value); };
    const timer = setTimeout(() => done(reject, new OcrError('OCR_TIMEOUT')), env.OCR_TIMEOUT_MS);
    worker.once('message', (m) => (m.error ? done(reject, new OcrError(m.error, m.detail)) : done(resolve, m.pages)));
    worker.once('error', (err) => done(reject, new OcrError('OCR_FAILED', err.message)));
    worker.once('exit', (code) => done(reject, new OcrError('OCR_FAILED', `worker exited with code ${code}`)));
    // Copy, so the caller's buffer (possibly a slice of a shared pool) is never transferred away.
    worker.postMessage({ data: new Uint8Array(buffer) });
  });
}

// OCRs the given 1-based page numbers (at most OCR_MAX_PAGES). Returns [{ page, text, confidence }].
async function ocrPdfPages(buffer, pageNumbers) {
  if (!isAvailable()) throw new OcrError('OCR_UNAVAILABLE');
  await acquire();
  const started = Date.now();
  try {
    const pages = await runWorker(buffer, pageNumbers);
    logger.info('ocr.done', { pages: pages.length, ms: Date.now() - started });
    return pages;
  } catch (err) {
    logger.warn('ocr.failed', { code: err.code, ms: Date.now() - started });
    throw err;
  } finally {
    release();
  }
}

module.exports = { ocrPdfPages, isAvailable, OcrError };
