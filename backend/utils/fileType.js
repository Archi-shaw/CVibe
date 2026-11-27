// Detects file types from content (magic bytes) rather than trusting extensions or MIME headers.
const path = require('path');

function sniff(buf) {
  if (!buf || buf.length < 4) return null;
  if (buf.slice(0, 5).toString('latin1') === '%PDF-') return 'pdf';
  if (buf[0] === 0x50 && buf[1] === 0x4b && buf[2] === 0x03 && buf[3] === 0x04) {
    // ZIP container: a DOCX must contain word/document.xml.
    return buf.includes(Buffer.from('word/')) ? 'docx' : 'zip';
  }
  if (buf[0] === 0x89 && buf.slice(1, 4).toString('latin1') === 'PNG') return 'png';
  if (buf[0] === 0xff && buf[1] === 0xd8 && buf[2] === 0xff) return 'jpeg';
  if (buf.slice(0, 4).toString('latin1') === 'RIFF' && buf.slice(8, 12).toString('latin1') === 'WEBP') return 'webp';
  if (buf[0] === 0xd0 && buf[1] === 0xcf && buf[2] === 0x11 && buf[3] === 0xe0) return 'doc';
  return null;
}

function looksLikeText(buf) {
  const sample = buf.slice(0, 4096);
  let bad = 0;
  for (const b of sample) if (b === 0 || (b < 9) || (b > 13 && b < 32)) bad++;
  return bad / Math.max(1, sample.length) < 0.01;
}

const MIME = { pdf: 'application/pdf', docx: 'application/vnd.openxmlformats-officedocument.wordprocessingml.document', png: 'image/png', jpeg: 'image/jpeg', webp: 'image/webp', txt: 'text/plain' };

const EXT = { pdf: ['.pdf'], docx: ['.docx'], txt: ['.txt', '.md'], png: ['.png'], jpeg: ['.jpg', '.jpeg'], webp: ['.webp'] };

// Returns the detected type if it is allowed and consistent with the filename extension.
function detectAllowed(file, allowed) {
  const ext = path.extname(String(file.originalname || '')).toLowerCase();
  let type = sniff(file.buffer);
  if (!type && allowed.includes('txt') && looksLikeText(file.buffer)) type = 'txt';
  if (!type || !allowed.includes(type)) return { ok: false, reason: type === 'doc' ? 'Legacy .doc files are not supported. Please save as .docx or PDF.' : 'Unsupported or corrupted file.' };
  if (ext && !EXT[type].includes(ext)) return { ok: false, reason: `File extension ${ext} does not match its contents.` };
  return { ok: true, type, mime: MIME[type] };
}

// Strip path components and unsafe characters from a user-provided filename.
function safeFilename(name) {
  return path.basename(String(name || 'file')).replace(/[^\w.\- ]+/g, '_').slice(0, 120) || 'file';
}

module.exports = { sniff, detectAllowed, safeFilename, MIME };
