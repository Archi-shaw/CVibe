// Extracts plain text from validated PDF / DOCX / TXT buffers.
const ApiError = require('../../utils/ApiError');
const { detectAllowed } = require('../../utils/fileType');

// Text layer of each page: [{ num, text }].
async function pdfPages(buffer) {
  const { PDFParse } = require('pdf-parse');
  const parser = new PDFParse({ data: new Uint8Array(buffer) });
  try {
    const result = await parser.getText();
    return (result.pages || []).map((p) => ({ num: p.num, text: p.text || '' }));
  } finally {
    await parser.destroy().catch(() => {});
  }
}

const meaningful = (t) => String(t || '').replace(/\s/g, '').length;
// A page with less selectable text than this is treated as a scan.
const SCANNED_PAGE_CHARS = 30;
const LOW_CONFIDENCE = 70;
const UNREADABLE_CONFIDENCE = 45;

const OCR_MESSAGES = {
  OCR_UNAVAILABLE: 'This PDF is a scan with no selectable text, and OCR is not enabled on this server. Please upload a text-based PDF or a DOCX.',
  OCR_TIMEOUT: 'Reading the scanned pages took too long. Try a smaller or clearer scan, or upload a text-based PDF or DOCX.',
  OCR_FAILED: 'We could not read the scanned pages. Try a clearer scan, or upload a text-based PDF or DOCX.',
};

// Text-layer pages are used as they are; scanned pages go through OCR (up to OCR_MAX_PAGES).
async function pdfToText(buffer) {
  const pages = await pdfPages(buffer);
  const scanned = pages.filter((p) => meaningful(p.text) < SCANNED_PAGE_CHARS).map((p) => p.num);
  if (!scanned.length) return { text: pages.map((p) => p.text).join('\n\n'), ocr: null };
  const { ocrPdfPages, OcrError } = require('./ocr');
  const { env } = require('../../config/env');
  const wanted = scanned.slice(0, env.OCR_MAX_PAGES);
  let results;
  try {
    results = await ocrPdfPages(buffer, wanted);
  } catch (err) {
    const hasText = pages.some((p) => meaningful(p.text) >= SCANNED_PAGE_CHARS);
    if (err.code === 'OCR_BUSY') throw new ApiError(503, 'OCR_BUSY', 'Several scanned documents are being read right now. Please try again in a minute.');
    if (hasText && err instanceof OcrError) {
      // Keep the text-based pages and say plainly what is missing.
      return { text: pages.map((p) => p.text).join('\n\n'), ocr: { used: false, error: OCR_MESSAGES[err.code] || OCR_MESSAGES.OCR_FAILED, pages: [], skippedPages: scanned } };
    }
    throw ApiError.unprocessable(OCR_MESSAGES[err.code] || OCR_MESSAGES.OCR_FAILED);
  }
  const byPage = new Map(results.map((r) => [r.page, r]));
  const text = pages.map((p) => (byPage.has(p.num) ? byPage.get(p.num).text : p.text)).join('\n\n');
  const read = results.filter((r) => meaningful(r.text) > 0);
  const confidence = read.length ? Math.round(read.reduce((a, r) => a + r.confidence, 0) / read.length) : 0;
  return { text, ocr: { used: true, pages: results.map((r) => r.page), confidence, lowConfidence: confidence < LOW_CONFIDENCE, skippedPages: scanned.slice(env.OCR_MAX_PAGES) } };
}

async function docxToText(buffer) {
  const mammoth = require('mammoth');
  const { value } = await mammoth.extractRawText({ buffer });
  return value || '';
}

function normalize(text) {
  return String(text || '')
    .replace(/\r\n?/g, '\n')
    .replace(/ /g, ' ')
    .replace(/[​-‍﻿]/g, '')
    .replace(/-- \d+ of \d+ --/g, '')
    .replace(/[ \t]+\n/g, '\n')
    .replace(/\n{3,}/g, '\n\n')
    .trim();
}

async function extractDocumentText(file, { allowed = ['pdf', 'docx', 'txt'] } = {}) {
  if (!file?.buffer?.length) throw ApiError.badRequest('No file uploaded');
  const check = detectAllowed(file, allowed);
  if (!check.ok) throw ApiError.unsupported(check.reason);
  let text;
  let ocr = null;
  try {
    if (check.type === 'pdf') ({ text, ocr } = await pdfToText(file.buffer));
    else if (check.type === 'docx') text = await docxToText(file.buffer);
    else text = file.buffer.toString('utf8');
  } catch (err) {
    if (err instanceof ApiError) throw err;
    throw ApiError.unprocessable('We could not read this file. It may be corrupted or password-protected.');
  }
  text = normalize(text);
  if (ocr?.used && (meaningful(text) < 40 || ocr.confidence < UNREADABLE_CONFIDENCE)) {
    throw ApiError.unprocessable(`We could not read this scan clearly (OCR confidence ${ocr.confidence}%). Try a sharper, straight scan at a higher resolution, or upload a text-based PDF or DOCX.`);
  }
  if (meaningful(text) < 40) throw ApiError.unprocessable('The file contains too little text to process.');
  return { text, type: check.type, ocr };
}

// Plain-language notes about OCR for the review screen.
function ocrWarnings(ocr) {
  if (!ocr) return [];
  const out = [];
  const list = (pages) => (pages.length === 1 ? `page ${pages[0]}` : `pages ${pages.join(', ')}`);
  if (ocr.used) out.push(`Text on ${list(ocr.pages)} was read from a scan with OCR (confidence ${ocr.confidence}%). Check names, dates, numbers and links carefully before saving.`);
  if (ocr.used && ocr.lowConfidence) out.push('The scan quality is low, so some words are probably wrong.');
  if (ocr.skippedPages?.length) out.push(`${list(ocr.skippedPages)} ${ocr.skippedPages.length === 1 ? 'was' : 'were'} not read${ocr.error ? `: ${ocr.error}` : ' (page limit for scanned documents)'}.`);
  return out;
}

module.exports = { extractDocumentText, normalize, ocrWarnings };
