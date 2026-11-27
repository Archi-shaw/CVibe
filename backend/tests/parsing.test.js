const { test, before, after } = require('node:test');
const assert = require('node:assert/strict');
const { setup, teardown, registeredClient, makePdf, makeDocx, SAMPLE_RESUME_LINES } = require('./helpers');

let app; let c;
before(async () => { app = await setup('parsing'); c = await registeredClient(app); });
after(teardown);

function checkParsed(data) {
  const p = data.parsed;
  assert.equal(p.personal.fullName, 'Jordan Rivera');
  assert.equal(p.personal.email, 'jordan.rivera@example.com');
  assert.match(p.summary, /Full stack developer/);
  const exp = p.sections.find((s) => s.type === 'experience');
  assert.ok(exp, 'experience section detected');
  assert.equal(exp.title, 'Experience', 'all-caps headings are title-cased');
  assert.equal(exp.items.length, 2);
  assert.equal(exp.items[0].title, 'Software Engineer');
  assert.equal(exp.items[0].subtitle, 'Acme Analytics');
  assert.equal(exp.items[0].startDate, '2021-01');
  assert.equal(exp.items[0].current, true);
  assert.equal(exp.items[0].bullets.length, 2);
  const skills = p.sections.find((s) => s.type === 'skills');
  assert.ok(skills.items.some((i) => i.tags.includes('Docker')));
  assert.ok(p.sections.find((s) => s.type === 'education'));
  const proj = p.sections.find((s) => s.type === 'projects');
  assert.equal(proj.items.length, 1, 'technologies line stays with its project');
  assert.equal(proj.items[0].title, 'CVibe');
  assert.equal(proj.items[0].subtitle, '');
  assert.equal(proj.items[0].url, 'github.com/jrivera/cvibe');
  assert.deepEqual(proj.items[0].tags, ['MongoDB', 'Express', 'React']);
  assert.deepEqual(proj.items[0].bullets, ['Developed a resume platform with MongoDB and Express']);
}

test('parses a text-based PDF resume into structured sections', async () => {
  const res = await c.post('/api/resumes/import/parse').attach('file', makePdf(SAMPLE_RESUME_LINES), 'resume.pdf').expect(200);
  assert.equal(res.body.data.fileType, 'pdf');
  assert.equal(res.body.data.method, 'heuristic');
  checkParsed(res.body.data);
});

test('parses a DOCX resume', async () => {
  const res = await c.post('/api/resumes/import/parse').attach('file', await makeDocx(SAMPLE_RESUME_LINES), 'resume.docx').expect(200);
  assert.equal(res.body.data.fileType, 'docx');
  checkParsed(res.body.data);
});

test('AI parsing request without a provider falls back with a clear message', async () => {
  const res = await c.post('/api/resumes/import/parse?ai=true').attach('file', makePdf(SAMPLE_RESUME_LINES), 'resume.pdf').expect(200);
  assert.equal(res.body.data.method, 'heuristic');
  assert.match(res.body.data.aiError, /not configured/);
});

test('rejects unsupported, spoofed, corrupted and empty files', async () => {
  const png = Buffer.from('89504e470d0a1a0a0000000d49484452', 'hex');
  await c.post('/api/resumes/import/parse').attach('file', png, 'resume.pdf').expect(415);
  await c.post('/api/resumes/import/parse').attach('file', makePdf(SAMPLE_RESUME_LINES), 'resume.docx').expect(415);
  await c.post('/api/resumes/import/parse').attach('file', Buffer.from('%PDF-1.4 garbage garbage'), 'broken.pdf').expect(422);
  await c.post('/api/resumes/import/parse').attach('file', makePdf(['']), 'scan.pdf').expect(422);
  await c.post('/api/resumes/import/parse').expect(400);
  const big = Buffer.concat([Buffer.from('%PDF-1.4\n'), Buffer.alloc(6 * 1024 * 1024, 32)]);
  await c.post('/api/resumes/import/parse').attach('file', big, 'big.pdf').expect(413);
});

test('reviewed import can be saved as a new resume', async () => {
  const parsed = (await c.post('/api/resumes/import/parse').attach('file', makePdf(SAMPLE_RESUME_LINES), 'resume.pdf').expect(200)).body.data.parsed;
  const r = (await c.post('/api/resumes').send({ title: 'Imported', personal: parsed.personal, summary: parsed.summary, sections: parsed.sections, sourceFileName: 'resume.pdf' }).expect(201)).body.data;
  assert.equal(r.source.kind, 'import');
  assert.equal(r.personal.fullName, 'Jordan Rivera');
});

test('job description file text extraction', async () => {
  const jd = ['Backend Engineer', 'Requirements:', '- 3+ years of experience with Node.js and PostgreSQL', '- Experience with Docker and Kubernetes in production'];
  const res = await c.post('/api/jobs/extract-text').attach('file', makePdf(jd), 'jd.pdf').expect(200);
  assert.match(res.body.data.text, /Kubernetes/);
});
