// Fixture generators shared by the API tests and the Playwright E2E suite. No app imports here.

// Minimal valid single-page PDF containing the given lines of text.
function makePdf(lines) {
  const esc = (s) => s.replace(/\\/g, '\\\\').replace(/\(/g, '\\(').replace(/\)/g, '\\)').replace(/•/g, '\\225');
  const stream = ['BT', '/F1 11 Tf', '14 TL', '50 780 Td', ...lines.map((l) => `(${esc(l)}) Tj T*`), 'ET'].join('\n');
  const objs = [
    '<< /Type /Catalog /Pages 2 0 R >>',
    '<< /Type /Pages /Kids [3 0 R] /Count 1 >>',
    '<< /Type /Page /Parent 2 0 R /MediaBox [0 0 612 842] /Resources << /Font << /F1 5 0 R >> >> /Contents 4 0 R >>',
    `<< /Length ${Buffer.byteLength(stream)} >>\nstream\n${stream}\nendstream`,
    '<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica >>',
  ];
  let out = '%PDF-1.4\n';
  const offsets = [];
  objs.forEach((o, i) => { offsets.push(Buffer.byteLength(out)); out += `${i + 1} 0 obj\n${o}\nendobj\n`; });
  const xref = Buffer.byteLength(out);
  out += `xref\n0 ${objs.length + 1}\n0000000000 65535 f \n${offsets.map((o) => `${String(o).padStart(10, '0')} 00000 n \n`).join('')}`;
  out += `trailer\n<< /Size ${objs.length + 1} /Root 1 0 R >>\nstartxref\n${xref}\n%%EOF`;
  return Buffer.from(out, 'latin1');
}

async function makeDocx(lines) {
  const JSZip = require('jszip');
  const zip = new JSZip();
  const x = (s) => s.replace(/&/g, '&amp;').replace(/</g, '&lt;');
  zip.file('[Content_Types].xml', '<?xml version="1.0" encoding="UTF-8"?><Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types"><Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Default Extension="xml" ContentType="application/xml"/><Override PartName="/word/document.xml" ContentType="application/vnd.openxmlformats-officedocument.wordprocessingml.document.main+xml"/></Types>');
  zip.file('_rels/.rels', '<?xml version="1.0" encoding="UTF-8"?><Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/officeDocument" Target="word/document.xml"/></Relationships>');
  zip.file('word/document.xml', `<?xml version="1.0" encoding="UTF-8"?><w:document xmlns:w="http://schemas.openxmlformats.org/wordprocessingml/2006/main"><w:body>${lines.map((l) => `<w:p><w:r><w:t xml:space="preserve">${x(l)}</w:t></w:r></w:p>`).join('')}</w:body></w:document>`);
  return zip.generateAsync({ type: 'nodebuffer' });
}

const SAMPLE_RESUME_LINES = [
  'Jordan Rivera', 'Full Stack Developer', 'jordan.rivera@example.com | +1 555 123 4567 | Austin, Texas', 'github.com/jrivera',
  'SUMMARY', 'Full stack developer building React and Node.js applications for analytics teams.',
  'EXPERIENCE', 'Software Engineer | Acme Analytics | Jan 2021 - Present',
  '• Built React dashboards used by 2,000 analysts', '• Responsible for maintaining the REST API in Node.js and Express',
  'Intern | Beta Labs | Jun 2020 - Dec 2020', '• Migrated reports to PostgreSQL',
  'EDUCATION', 'B.S. Computer Science | University of Texas | 2016 - 2020',
  'PROJECTS', 'CVibe | github.com/jrivera/cvibe', '• Developed a resume platform with MongoDB and Express', 'Technologies: MongoDB, Express, React',
  'SKILLS', 'Languages: JavaScript, TypeScript, Python', 'Tools: React, Node.js, Docker, Git',
];

// Multi-page PDF mixing text pages and image-only "scanned" pages (text drawn onto a canvas and
// embedded as a JPEG with no text layer), like a scanner or phone-camera PDF.
//   pages: [{ kind: 'text' | 'scan', lines, width = 1240, noise = 0, fontPx = 28, blur = false }]
function makePdfPages(pages) {
  const { createCanvas } = require('@napi-rs/canvas');
  const esc = (t) => t.replace(/\\/g, '\\\\').replace(/\(/g, '\\(').replace(/\)/g, '\\)');
  const objs = [];
  const add = (o) => { objs.push(o); return objs.length; };
  const catalog = add(null); const pagesId = add(null); const font = add({ head: '<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica >>' });
  const kids = [];
  for (const pg of pages) {
    if (pg.kind === 'text') {
      const stream = Buffer.from(['BT', '/F1 11 Tf', '14 TL', '50 780 Td', ...pg.lines.map((l) => `(${esc(l)}) Tj T*`), 'ET'].join('\n'), 'latin1');
      const content = add({ head: `<< /Length ${stream.length} >>`, stream });
      kids.push(add({ head: `<< /Type /Page /Parent ${pagesId} 0 R /MediaBox [0 0 595 842] /Resources << /Font << /F1 ${font} 0 R >> >> /Contents ${content} 0 R >>` }));
      continue;
    }
    const width = pg.width || 1240; const height = Math.round(width * 1.414);
    const scale = width / 1240; const px = Math.round((pg.fontPx || 28) * scale);
    const canvas = createCanvas(width, height);
    const g = canvas.getContext('2d');
    g.fillStyle = '#fff'; g.fillRect(0, 0, width, height);
    g.fillStyle = '#111'; g.font = `${px}px sans-serif`;
    pg.lines.forEach((l, i) => g.fillText(l, 90 * scale, 140 * scale + i * px * 1.65));
    for (let i = 0; i < (pg.noise || 0); i++) { g.fillStyle = `rgba(0,0,0,${0.2 + Math.random() * 0.6})`; g.fillRect(Math.random() * width, Math.random() * height, 2 * scale + 1, 2 * scale + 1); }
    const jpeg = canvas.toBuffer('image/jpeg', pg.quality || 80);
    const img = add({ head: `<< /Type /XObject /Subtype /Image /Width ${width} /Height ${height} /ColorSpace /DeviceRGB /BitsPerComponent 8 /Filter /DCTDecode /Length ${jpeg.length} >>`, stream: jpeg });
    const draw = Buffer.from('q 595 0 0 842 0 0 cm /Im0 Do Q');
    const content = add({ head: `<< /Length ${draw.length} >>`, stream: draw });
    kids.push(add({ head: `<< /Type /Page /Parent ${pagesId} 0 R /MediaBox [0 0 595 842] /Resources << /XObject << /Im0 ${img} 0 R >> >> /Contents ${content} 0 R >>` }));
  }
  objs[catalog - 1] = { head: `<< /Type /Catalog /Pages ${pagesId} 0 R >>` };
  objs[pagesId - 1] = { head: `<< /Type /Pages /Kids [${kids.map((k) => `${k} 0 R`).join(' ')}] /Count ${kids.length} >>` };
  const chunks = [Buffer.from('%PDF-1.4\n')];
  let len = chunks[0].length;
  const offsets = [];
  objs.forEach((o, i) => {
    offsets.push(len);
    const parts = [Buffer.from(`${i + 1} 0 obj\n${o.head}\n`)];
    if (o.stream) parts.push(Buffer.from('stream\n'), o.stream, Buffer.from('\nendstream\n'));
    parts.push(Buffer.from('endobj\n'));
    for (const b of parts) { chunks.push(b); len += b.length; }
  });
  chunks.push(Buffer.from(`xref\n0 ${objs.length + 1}\n0000000000 65535 f \n${offsets.map((o) => `${String(o).padStart(10, '0')} 00000 n \n`).join('')}trailer\n<< /Size ${objs.length + 1} /Root ${catalog} 0 R >>\nstartxref\n${len}\n%%EOF`));
  return Buffer.concat(chunks);
}

module.exports = { makePdf, makeDocx, makePdfPages, SAMPLE_RESUME_LINES };
