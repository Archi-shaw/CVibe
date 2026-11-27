// OCR for scanned PDFs, end to end through the import API: real image-only PDFs (text drawn onto a
// canvas, no text layer) are rendered and read by Tesseract in a worker thread.
const { test, before, after } = require('node:test');
const assert = require('node:assert/strict');
const { setup, teardown, registeredClient } = require('./helpers');
const { makePdf, makePdfPages, SAMPLE_RESUME_LINES } = require('./fixtures');
const { env } = require('../config/env');
const Resume = require('../models/Resume');

let app; let c;
before(async () => { app = await setup('ocr'); c = await registeredClient(app); });
after(teardown);

const RESUME_PAGE_1 = SAMPLE_RESUME_LINES.slice(0, 13);
const RESUME_PAGE_2 = SAMPLE_RESUME_LINES.slice(13);
const upload = (buf, name = 'resume.pdf') => c.post('/api/resumes/import/parse').attach('file', buf, { filename: name, contentType: 'application/pdf' });
const withEnv = async (patch, fn) => { const saved = {}; for (const k of Object.keys(patch)) { saved[k] = env[k]; env[k] = patch[k]; } try { return await fn(); } finally { Object.assign(env, saved); } };

test('a text-based PDF does not use OCR', async () => {
  const res = (await upload(makePdf(SAMPLE_RESUME_LINES)).expect(200)).body.data;
  assert.equal(res.ocr, null);
  assert.equal(res.parsed.personal.fullName, 'Jordan Rivera');
});

test('a scanned single-page resume is read with OCR and parsed into sections', async () => {
  const res = (await upload(makePdfPages([{ kind: 'scan', lines: SAMPLE_RESUME_LINES }])).expect(200)).body.data;
  assert.equal(res.ocr.used, true);
  assert.deepEqual(res.ocr.pages, [1]);
  assert.ok(res.ocr.confidence >= 70, `confidence ${res.ocr.confidence}`);
  assert.match(res.text, /Acme Analytics/);
  assert.equal(res.parsed.personal.fullName, 'Jordan Rivera');
  assert.equal(res.parsed.personal.email, 'jordan.rivera@example.com');
  const types = res.parsed.sections.map((s) => s.type);
  for (const t of ['experience', 'education', 'skills']) assert.ok(types.includes(t), `section ${t}`);
  const exp = res.parsed.sections.find((s) => s.type === 'experience').items[0];
  assert.equal(exp.startDate, '2021-01', 'dates survive OCR');
  assert.ok(res.warnings.some((w) => /read from a scan with OCR/.test(w)));
});

test('multi-page scans are read page by page; mixed PDFs only OCR the scanned pages', async () => {
  const multi = (await upload(makePdfPages([{ kind: 'scan', lines: RESUME_PAGE_1 }, { kind: 'scan', lines: RESUME_PAGE_2 }])).expect(200)).body.data;
  assert.deepEqual(multi.ocr.pages, [1, 2]);
  assert.match(multi.text, /University of Texas/);
  assert.match(multi.text, /Docker/);
  const mixed = (await upload(makePdfPages([{ kind: 'text', lines: RESUME_PAGE_1 }, { kind: 'scan', lines: RESUME_PAGE_2 }])).expect(200)).body.data;
  assert.deepEqual(mixed.ocr.pages, [2], 'the text page keeps its exact text layer');
  assert.match(mixed.text, /jordan\.rivera@example\.com/);
  assert.match(mixed.text, /Docker/);
});

test('page limit: extra scanned pages are reported as not read', async () => {
  await withEnv({ OCR_MAX_PAGES: 1 }, async () => {
    const res = (await upload(makePdfPages([{ kind: 'scan', lines: RESUME_PAGE_1 }, { kind: 'scan', lines: RESUME_PAGE_2 }])).expect(200)).body.data;
    assert.deepEqual(res.ocr.pages, [1]);
    assert.deepEqual(res.ocr.skippedPages, [2]);
    assert.ok(res.warnings.some((w) => /page 2 was not read/.test(w)));
  });
});

test('a very poor scan fails with a clear message (or is flagged low confidence), never a 500', async () => {
  const res = await upload(makePdfPages([{ kind: 'scan', lines: SAMPLE_RESUME_LINES, width: 300, fontPx: 22, noise: 9000, quality: 15 }]));
  assert.ok([200, 422].includes(res.status), `status ${res.status}`);
  if (res.status === 422) assert.match(res.body.error.message, /could not read this scan clearly|could not read the scanned pages/);
  else assert.equal(res.body.data.ocr.lowConfidence, true);
});

test('timeouts and disabled OCR fail gracefully; a blank scan is rejected', async () => {
  await withEnv({ OCR_TIMEOUT_MS: 50 }, async () => {
    const res = await upload(makePdfPages([{ kind: 'scan', lines: SAMPLE_RESUME_LINES }])).expect(422);
    assert.match(res.body.error.message, /took too long/);
  });
  await withEnv({ OCR_ENABLED: false }, async () => {
    const res = await upload(makePdfPages([{ kind: 'scan', lines: SAMPLE_RESUME_LINES }])).expect(422);
    assert.match(res.body.error.message, /OCR is not enabled/);
  });
  const blank = await upload(makePdfPages([{ kind: 'scan', lines: [] }])).expect(422);
  assert.match(blank.body.error.message, /could not read this scan clearly/);
});

test('invalid documents are rejected before OCR', async () => {
  await upload(Buffer.from('this is not a pdf at all, just text pretending')).expect(415);
  await upload(Buffer.concat([Buffer.from('%PDF-1.4\n'), Buffer.alloc(200, 7)])).expect(422);
});

test('OCR runs off the main thread: the API keeps answering during a scan', async () => {
  const scan = upload(makePdfPages([{ kind: 'scan', lines: RESUME_PAGE_1 }, { kind: 'scan', lines: RESUME_PAGE_2 }]));
  const pending = scan.then((r) => r);
  await new Promise((r) => setTimeout(r, 400));
  const t = Date.now();
  await c.get('/api/health').expect(200);
  const healthMs = Date.now() - t;
  assert.ok(healthMs < 500, `health check took ${healthMs}ms while OCR was running`);
  assert.equal((await pending).status, 200);
});

test('a failed OCR import never touches saved resumes', async () => {
  await c.post('/api/resumes').send({ title: 'Keep me', summary: 'Original summary.' }).expect(201);
  const before = await Resume.find({ userId: c.user.id }).lean();
  await withEnv({ OCR_TIMEOUT_MS: 50 }, () => upload(makePdfPages([{ kind: 'scan', lines: SAMPLE_RESUME_LINES }])).expect(422));
  const afterDocs = await Resume.find({ userId: c.user.id }).lean();
  assert.deepEqual(afterDocs.map((r) => [String(r._id), r.summary, String(r.updatedAt)]), before.map((r) => [String(r._id), r.summary, String(r.updatedAt)]));
});
