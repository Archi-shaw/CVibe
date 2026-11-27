// Server-side PDF export: the React templates rendered to HTML (SSR bundle) and printed by headless
// Chrome. Needs the bundle (built here if missing) and a local Chrome/Chromium.
const { test, before, after } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('fs');
const http = require('http');
const path = require('path');
const { execFileSync } = require('child_process');
const { PDFParse } = require('pdf-parse');
const { setup, teardown, client, registeredClient } = require('./helpers');
const { env } = require('../config/env');
const renderer = require('../services/pdf/renderer');

const FRONTEND = path.join(__dirname, '..', '..', 'frontend', 'vite-project');
let app; let c; let resumeId;

const base = (templateId, extra = {}) => ({
  title: `PDF ${templateId}`, templateId,
  personal: { fullName: 'Morgan Lee', headline: 'Platform Engineer', email: 'morgan@example.com' },
  summary: 'Platform engineer who builds reliable payment infrastructure.',
  sections: [
    { id: 's1', type: 'experience', title: 'Experience', items: [{ id: 'e1', title: 'Senior Engineer', subtitle: 'Initech', startDate: '2021-01', current: true, bullets: ['Built the payments platform in Go', 'Led the migration to Kubernetes'] }] },
    { id: 's2', type: 'education', title: 'Education', items: [{ id: 'e2', title: 'B.S. Computer Science', subtitle: 'State University', startDate: '2014-09', endDate: '2018-06' }] },
    { id: 's3', type: 'skills', title: 'Skills', items: [{ id: 'e3', title: 'Tech', tags: ['Go', 'Kubernetes', 'PostgreSQL'] }] },
  ],
  ...extra,
});

async function parse(buf) {
  const p = new PDFParse({ data: new Uint8Array(buf) });
  try { return await p.getText(); } finally { await p.destroy(); }
}
const getPdf = (cl, url) => cl.get(url).buffer(true).parse((res, cb) => { const d = []; res.on('data', (x) => d.push(x)); res.on('end', () => cb(null, Buffer.concat(d))); });

before(async () => {
  if (!fs.existsSync(path.join(FRONTEND, 'dist-ssr', 'serverEntry.js'))) execFileSync('npm', ['run', 'build:ssr'], { cwd: FRONTEND, stdio: 'pipe' });
  app = await setup('pdf');
  c = await registeredClient(app);
  resumeId = (await c.post('/api/resumes').send(base('minimal')).expect(201)).body.data.id;
});
after(async () => { await renderer.shutdown(); await teardown(); });

test('renderer is available and advertised', async () => {
  assert.equal(renderer.status().server, true, renderer.status().reason);
  assert.equal((await c.get('/api/capabilities').expect(200)).body.data.pdf.server, true);
});

test('each template: one A4 page of selectable text in reading order, with its own typography', async () => {
  const fonts = {};
  for (const t of ['minimal', 'modern', 'academic']) {
    await c.put(`/api/resumes/${resumeId}`).send({ templateId: t }).expect(200);
    const res = await getPdf(c, `/api/resumes/${resumeId}/pdf`).expect(200);
    assert.equal(res.headers['content-type'], 'application/pdf');
    assert.equal(res.headers['cache-control'], 'no-store');
    assert.equal(res.headers['x-frame-options'], 'SAMEORIGIN');
    assert.equal(res.headers['content-security-policy'], undefined, 'no CSP, so Chrome can show the inline preview');
    assert.match(res.headers['content-disposition'], /^attachment; filename="PDF-minimal\.pdf"/);
    const pdf = res.body;
    assert.equal(pdf.subarray(0, 5).toString(), '%PDF-');
    const mb = /\/MediaBox\s*\[\s*0\s+0\s+([\d.]+)\s+([\d.]+)\s*\]/.exec(pdf.toString('latin1'));
    assert.ok(Math.abs(Number(mb[1]) - 595.92) < 2 && Math.abs(Number(mb[2]) - 842) < 2, `A4 media box, got ${mb[1]}x${mb[2]}`);
    const r = await parse(pdf);
    assert.equal(r.total, 1, `${t}: one page`);
    // Case-insensitive: the Academic template sets the name and headings in small caps, which Chrome
    // writes as capitals (still selectable, still readable by an ATS).
    const text = r.text.replace(/\s+/g, ' ').toLowerCase();
    for (const s of ['Morgan Lee', 'Senior Engineer', 'Initech', 'Built the payments platform in Go', 'State University', 'Kubernetes']) assert.ok(text.includes(s.toLowerCase()), `${t}: ${s}`);
    assert.ok(text.indexOf('morgan lee') < text.indexOf('initech') && text.indexOf('initech') < text.indexOf('state university'), `${t}: reading order`);
    fonts[t] = [...new Set([...pdf.toString('latin1').matchAll(/\/FontName\s*\/(?:[A-Z]{6}\+)?([A-Za-z0-9-]+)/g)].map((m) => m[1]))];
  }
  assert.ok(fonts.academic.some((f) => /serif|times|georgia|tinos/i.test(f) && !/sans/i.test(f)), `academic uses a serif font: ${fonts.academic}`);
  assert.ok(!fonts.minimal.some((f) => /serif/i.test(f) && !/sans/i.test(f)), `minimal is sans-serif: ${fonts.minimal}`);
});

test('Letter size, and a long resume flows onto several pages without orphaned section headings', async () => {
  const items = Array.from({ length: 14 }, (_, i) => ({ id: `j${i}`, title: `Engineer ${i + 1}`, subtitle: `Company ${i + 1}`, startDate: '2010-01', endDate: '2011-01', bullets: Array.from({ length: 5 }, (__, k) => `Delivered project ${i + 1}.${k + 1}, improving reliability for internal teams across several regions`) }));
  const long = base('modern', { style: { pageSize: 'Letter' }, sections: [{ id: 'sx', type: 'experience', title: 'Experience', items }, ...base('modern').sections.slice(1)] });
  const id = (await c.post('/api/resumes').send(long).expect(201)).body.data.id;
  const pdf = (await getPdf(c, `/api/resumes/${id}/pdf`).expect(200)).body;
  const mb = /\/MediaBox\s*\[\s*0\s+0\s+([\d.]+)\s+([\d.]+)\s*\]/.exec(pdf.toString('latin1'));
  assert.ok(Math.abs(Number(mb[1]) - 612) < 2, `Letter width, got ${mb[1]}`);
  const r = await parse(pdf);
  assert.ok(r.total >= 2, `multi-page, got ${r.total}`);
  const headings = new Set(['experience', 'education', 'skills', 'profile', 'summary']);
  r.pages.slice(0, -1).forEach((p) => {
    const last = p.text.trim().split('\n').map((l) => l.trim()).filter(Boolean).pop() || '';
    assert.ok(!headings.has(last.toLowerCase()), `page ${p.num} ends with the heading "${last}"`);
  });
  assert.ok(r.text.includes('Delivered project 14.5'), 'nothing is cut off');
});

test('short entries never split across pages; a very long entry splits instead of leaving page 1 empty', async () => {
  const entry = (co, n) => ({ id: co, title: 'Engineer', subtitle: co, startDate: '2019-01', endDate: '2020-01', bullets: Array.from({ length: n }, (_, k) => `Item ${k + 1} at ${co}: built and ran a Node.js service with MongoDB for checkout and billing.`) });
  for (const t of ['minimal', 'modern', 'academic']) {
    const short = await parse(await renderer.renderResumePdf(base(t, { sections: [{ id: 'sx', type: 'experience', title: 'Experience', items: ['A1', 'B2', 'C3', 'D4', 'E5', 'F6', 'G7', 'H8', 'I9'].map((co) => entry(co, 5)) }] })));
    assert.ok(short.total >= 2, `${t}: needs two pages, got ${short.total}`);
    for (const co of ['A1', 'B2', 'C3', 'D4', 'E5', 'F6', 'G7', 'H8', 'I9']) assert.equal(short.pages.filter((p) => p.text.includes(`at ${co}:`)).length, 1, `${t}: ${co} split across pages`);
    const long = await parse(await renderer.renderResumePdf(base(t, { sections: [{ id: 'sx', type: 'experience', title: 'Experience', items: ['Acme', 'Globex', 'Initech'].map((co) => entry(co, 25)) }] })));
    const perPage = long.pages.map((p) => (p.text.match(/Item \d+ at/g) || []).length);
    assert.ok(perPage[0] >= 20, `${t}: page 1 holds only ${perPage[0]} bullets (${perPage.join('/')})`);
    assert.equal(perPage.reduce((a, b) => a + b, 0), 75, `${t}: every bullet is printed`);
  }
});

test('saved versions export their own snapshot; filenames are sanitized', async () => {
  const v = (await c.post(`/api/resumes/${resumeId}/versions`).send({ name: 'Acme / Backend v1' }).expect(201)).body.data.id;
  await c.put(`/api/resumes/${resumeId}`).send({ summary: 'A completely different draft summary.' }).expect(200);
  const res = await getPdf(c, `/api/resumes/${resumeId}/pdf?version=${v}&disposition=inline`).expect(200);
  assert.match(res.headers['content-disposition'], /^inline; filename="PDF-minimal-Acme-Backend-v1\.pdf"/);
  const text = (await parse(res.body)).text;
  assert.match(text, /reliable payment infrastructure/);
  assert.doesNotMatch(text, /completely different draft/);
});

test('only the owner can export, and the browser never makes network requests', async () => {
  const other = await registeredClient(app);
  await other.get(`/api/resumes/${resumeId}/pdf`).expect(404);
  await (await client(app)).get(`/api/resumes/${resumeId}/pdf`).expect(401);
  let hits = 0;
  const probe = http.createServer((req, res) => { hits += 1; res.end('x'); });
  await new Promise((r) => probe.listen(0, '127.0.0.1', r));
  const url = `http://127.0.0.1:${probe.address().port}`;
  try {
    const pdf = await renderer.renderResumePdf(base('modern', { style: { showPhoto: true }, personal: { fullName: 'Probe', photoUrl: `${url}/photo.png` }, summary: `See ${url}/link` }));
    assert.equal(pdf.subarray(0, 5).toString(), '%PDF-');
    assert.equal(hits, 0, 'offline context: no request left the renderer');
  } finally { probe.close(); }
});

test('when server rendering is unavailable the API says so clearly', async () => {
  const saved = env.PDF_ENABLED;
  env.PDF_ENABLED = false;
  try {
    const res = await c.get(`/api/resumes/${resumeId}/pdf`).expect(503);
    assert.equal(res.body.error.code, 'PDF_RENDERER_UNAVAILABLE');
    assert.match(res.body.error.message, /Print \/ Save as PDF/);
  } finally { env.PDF_ENABLED = saved; }
});
