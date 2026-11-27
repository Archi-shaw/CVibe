// Runs in a worker thread: renders the requested PDF pages to images and recognizes them with
// Tesseract. Kept off the main thread so OCR never blocks the API. Everything stays in memory.
const { parentPort, workerData } = require('worker_threads');
const { PDFParse } = require('pdf-parse');
const { createWorker } = require('tesseract.js');

parentPort.once('message', async ({ data }) => {
  let parser; let tess;
  try {
    parser = new PDFParse({ data });
    // ~200 DPI for an A4 page: sharp enough for OCR, bounded in memory.
    const shots = await parser.getScreenshot({ partial: workerData.pages, desiredWidth: workerData.width, imageBuffer: true, imageDataUrl: false });
    tess = await createWorker('eng', 1, { langPath: workerData.langPath, gzip: true, cacheMethod: 'none', errorHandler: () => {} });
    const pages = [];
    for (const shot of shots.pages) {
      const { data: r } = await tess.recognize(Buffer.from(shot.data));
      pages.push({ page: shot.pageNumber, text: r.text || '', confidence: Math.round(r.confidence || 0) });
    }
    parentPort.postMessage({ pages });
  } catch (err) {
    parentPort.postMessage({ error: 'OCR_FAILED', detail: String(err?.message || err).slice(0, 200) });
  } finally {
    await tess?.terminate().catch(() => {});
    await parser?.destroy().catch(() => {});
  }
});
