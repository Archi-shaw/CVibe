// Heuristic resume text → structured resume. Designed to degrade gracefully: anything it cannot
// classify is kept in a custom section so the user can review it instead of losing content.
const { makeSection, emptyEntry, emptyPersonal, extractSkills, STRONG_VERBS } = require('../../utils/shared');

const HEADINGS = [
  ['summary', /^(professional\s+)?(summary|profile|objective|about( me)?|career objective|overview)$/i],
  ['experience', /^((work|professional|relevant|employment)\s+)?(experience|history|employment)( history)?$|^internships?$/i],
  ['education', /^(education|academic background|academics|qualifications|education & training)$/i],
  ['projects', /^((personal|academic|selected|key)\s+)?projects$/i],
  ['skills', /^((technical|core|key)\s+)?(skills|competencies|technologies|tech stack|tools)( & tools| and tools)?$/i],
  ['certifications', /^(certifications?|licenses?( & certifications)?|courses|certificates)$/i],
  ['achievements', /^(achievements|awards|honors|honours|awards & achievements|accomplishments)$/i],
  ['publications', /^publications?$/i],
  ['research', /^(research|research experience)$/i],
  ['volunteer', /^(volunteer(ing)?|volunteer experience|community service)$/i],
  ['extracurricular', /^(extracurricular( activities)?|activities|leadership|positions of responsibility)$/i],
  ['languages', /^languages?$/i],
  ['interests', /^(interests|hobbies)$/i],
];

const MONTH = '(jan(?:uary)?|feb(?:ruary)?|mar(?:ch)?|apr(?:il)?|may|jun(?:e)?|jul(?:y)?|aug(?:ust)?|sep(?:t(?:ember)?)?|oct(?:ober)?|nov(?:ember)?|dec(?:ember)?)';
const MONTH_NC = MONTH.replace('(', '(?:');
const DATE = `(?:${MONTH_NC}\\.?\\s+\\d{4}|\\d{1,2}/\\d{4}|\\d{4})`;
const RANGE_RE = new RegExp(`(${DATE})\\s*(?:-|–|—|to)\\s*(${DATE}|present|current|now|ongoing)`, 'i');
const MONTHS = { jan: '01', feb: '02', mar: '03', apr: '04', may: '05', jun: '06', jul: '07', aug: '08', sep: '09', oct: '10', nov: '11', dec: '12' };

function toYm(d) {
  const s = String(d || '').trim().toLowerCase();
  let m = new RegExp(`^${MONTH}\\.?\\s+(\\d{4})$`, 'i').exec(s);
  if (m) return `${m[m.length - 1]}-${MONTHS[s.slice(0, 3)]}`;
  m = /^(\d{1,2})\/(\d{4})$/.exec(s);
  if (m) return `${m[2]}-${m[1].padStart(2, '0')}`;
  m = /^(\d{4})$/.exec(s);
  return m ? m[1] : '';
}

const BULLET_RE = /^\s*([•\-*–·▪●◦➢►✓]|\d+[.)])\s*/;

function headingType(line) {
  const l = line.replace(/[:|]+$/, '').trim();
  if (!l || l.length > 40) return null;
  for (const [type, re] of HEADINGS) if (re.test(l)) return type;
  return null;
}

function parseContact(lines) {
  const text = lines.join('\n');
  const p = emptyPersonal();
  p.email = (text.match(/[\w.+-]+@[\w-]+\.[\w.-]+/) || [''])[0];
  p.phone = ((text.match(/(\+?\d[\d\s().-]{7,}\d)/) || [''])[0] || '').trim();
  p.linkedin = (text.match(/(https?:\/\/)?(www\.)?linkedin\.com\/[^\s|,]+/i) || [''])[0];
  p.github = (text.match(/(https?:\/\/)?(www\.)?github\.com\/[^\s|,]+/i) || [''])[0];
  const urls = text.match(/(https?:\/\/)?[\w-]+(\.[\w-]+)+\/?[^\s|,]*/gi) || [];
  p.website = urls.find((u) => !/linkedin|github|@/.test(u) && /\.(com|dev|io|me|net|org|site|app|in|co)\b/i.test(u) && !u.includes(p.email)) || '';
  const nameLine = lines.find((l) => {
    const t = l.trim();
    return t && !/[@\d]|https?:|www\./i.test(t) && t.split(/\s+/).length <= 5 && /^[A-Za-zÀ-ÿ.'\- ]+$/.test(t);
  });
  p.fullName = nameLine ? nameLine.trim().replace(/\s+/g, ' ') : '';
  const after = nameLine ? lines.slice(lines.indexOf(nameLine) + 1) : [];
  const headline = after.find((l) => l.trim() && !/[@]|https?:|www\.|\d{5,}/.test(l) && l.split(/\s+/).length <= 12);
  p.headline = headline ? headline.trim() : '';
  const segments = lines.flatMap((l) => l.split(/\s*[|•·]\s*/));
  const loc = segments.find((seg) => /^[A-Z][a-zA-Z .]+,\s*[A-Z][A-Za-z .]+$/.test(seg.trim()) && !/@|\d/.test(seg));
  if (loc) p.location = loc.trim();
  return p;
}

// Split section lines into entries. A line is treated as a bullet if it has a bullet marker, or
// (since many PDFs drop bullet glyphs) if it reads like a sentence: starts with an action verb or is
// long, and is not a "Title | Company | Dates" style heading.
const TECH_LINE_RE = /^(tech(nologies|nology|\s?stack)?|built with|tools|stack)\s*[:\-–]/i;

function looksLikeBullet(line, cur) {
  if (BULLET_RE.test(line)) return true;
  // "Technologies: …" belongs to the current entry (converted to tags later).
  if (cur && TECH_LINE_RE.test(line)) return true;
  if (RANGE_RE.test(line) || /\s\|\s/.test(line)) return false;
  const words = line.split(/\s+/);
  const first = words[0].toLowerCase().replace(/[^a-z]/g, '');
  if (STRONG_VERBS.has(first) && words.length >= 4) return true;
  if (words.length >= 10) return true;
  // After a dated heading, remaining non-heading lines are descriptions.
  return Boolean(cur && cur.head.some((h) => RANGE_RE.test(h)) && words.length >= 4);
}

function splitEntries(lines) {
  const entries = [];
  let cur = null;
  for (const raw of lines) {
    const line = raw.trim();
    if (!line) continue;
    const isBullet = looksLikeBullet(line, cur);
    const startsNew = !cur || (!isBullet && (cur.bullets.length > 0 || (RANGE_RE.test(line) && cur.head.some((h) => RANGE_RE.test(h))) || cur.head.length >= 3));
    if (startsNew) {
      cur = { head: [], bullets: [] };
      entries.push(cur);
    }
    if (isBullet) cur.bullets.push(line.replace(BULLET_RE, '').trim());
    else cur.head.push(line);
  }
  return entries;
}

function entryFromBlock(block, type) {
  const head = block.head.join(' | ');
  const e = emptyEntry({ kind: type === 'experience' ? 'job' : '' });
  const range = RANGE_RE.exec(head);
  if (range) {
    e.startDate = toYm(range[1]);
    if (/present|current|now|ongoing/i.test(range[2])) e.current = true;
    else e.endDate = toYm(range[2]);
  } else {
    const single = new RegExp(DATE, 'i').exec(head);
    if (single) e.endDate = toYm(single[0]);
  }
  const cleaned = block.head.map((h) => h.replace(RANGE_RE, '').replace(new RegExp(`\\b${DATE}\\b`, 'gi'), (m) => (range ? m : '')).replace(/[|•,–—-]\s*$/g, '').trim()).filter(Boolean);
  const URL_PART = /^(https?:\/\/)?(www\.)?[\w-]+(\.[\w-]+)+(\/\S*)?$/i;
  const allParts = cleaned.flatMap((h) => h.split(/\s+[|•·]\s+|\s+[–—]\s+|\s+-\s+|,\s+(?=[A-Z])/)).map((s) => s.trim()).filter(Boolean);
  const urlPart = allParts.find((x) => URL_PART.test(x) && /[./]/.test(x) && !/\s/.test(x));
  const parts = allParts.filter((x) => x !== urlPart);
  e.title = parts[0] || '';
  e.subtitle = parts[1] || '';
  if (parts[2]) e.location = parts.slice(2).join(', ');
  if (/intern/i.test(head)) e.kind = type === 'experience' ? 'internship' : e.kind;
  const url = /(https?:\/\/[^\s|]+)/.exec(head);
  if (url) e.url = url[1];
  else if (urlPart) e.url = urlPart;
  if (type === 'education') e.description = block.bullets.join('; ');
  else e.bullets = block.bullets;
  if (type === 'projects') {
    const techLine = block.bullets.find((b) => TECH_LINE_RE.test(b));
    if (techLine) {
      e.tags = techLine.replace(TECH_LINE_RE, '').split(/[,|]/).map((s) => s.trim()).filter(Boolean);
      e.bullets = e.bullets.filter((b) => b !== techLine);
    } else {
      e.tags = [...extractSkills([head, ...block.bullets].join(' ')).keys()];
    }
  }
  return e;
}

function parseSkills(lines) {
  const items = [];
  for (const raw of lines) {
    const line = raw.replace(BULLET_RE, '').trim();
    if (!line) continue;
    const m = /^([A-Za-z &/]{2,40})\s*[:\-–]\s*(.+)$/.exec(line);
    if (m) items.push(emptyEntry({ title: m[1].trim(), tags: m[2].split(/[,|;•]/).map((s) => s.trim()).filter(Boolean) }));
    else {
      const tags = line.split(/[,|;•]/).map((s) => s.trim()).filter(Boolean);
      if (items.length && !items[items.length - 1].title) items[items.length - 1].tags.push(...tags);
      else items.push(emptyEntry({ title: '', tags }));
    }
  }
  if (items.length === 1 && !items[0].title) items[0].title = 'Skills';
  return items.map((i) => ({ ...i, title: i.title || 'Other' }));
}

// "WORK EXPERIENCE" / "work experience" → "Work Experience"; mixed-case headings are kept as written.
function titleCase(t) {
  const v = String(t || '').trim();
  if (v !== v.toUpperCase() && v !== v.toLowerCase()) return v;
  return v.toLowerCase().replace(/(^|[\s&/-])(\w)/g, (m, p, c) => p + c.toUpperCase());
}

function parseResumeText(text) {
  const lines = String(text || '').split('\n');
  const blocks = [];
  let current = { type: 'header', title: '', lines: [] };
  for (const line of lines) {
    const t = headingType(line.trim());
    if (t) {
      blocks.push(current);
      current = { type: t, title: line.trim().replace(/[:|]+$/, ''), lines: [] };
    } else {
      current.lines.push(line);
    }
  }
  blocks.push(current);

  const header = blocks.find((b) => b.type === 'header');
  const personal = parseContact((header?.lines || []).filter((l) => l.trim()).slice(0, 10));
  const warnings = [];
  let summary = '';
  const sections = [];
  for (const b of blocks) {
    if (b.type === 'header') continue;
    const content = b.lines.filter((l) => l.trim());
    if (!content.length) continue;
    if (b.type === 'summary') { summary = content.map((l) => l.trim()).join(' '); continue; }
    if (b.type === 'skills') { sections.push(makeSection('skills', { items: parseSkills(content) })); continue; }
    if (b.type === 'interests') { sections.push(makeSection('skills', { title: 'Interests', items: [emptyEntry({ title: 'Interests', tags: content.join(', ').split(/[,|;•]/).map((s) => s.replace(BULLET_RE, '').trim()).filter(Boolean) })] })); continue; }
    if (b.type === 'languages') {
      sections.push(makeSection('languages', { items: content.join(', ').split(/[,|;•]/).map((s) => s.replace(BULLET_RE, '').trim()).filter(Boolean).map((s) => { const m = /^(.+?)\s*[(\-–:]\s*([^)]+)\)?$/.exec(s); return emptyEntry({ title: m ? m[1] : s, subtitle: m ? m[2] : '' }); }) }));
      continue;
    }
    const type = b.type;
    const items = splitEntries(content).map((blk) => entryFromBlock(blk, type));
    sections.push(makeSection(type, { title: titleCase(b.title), items }));
  }

  // Header lines that are not contact info likely form a summary if none was found.
  if (!sections.length) {
    warnings.push('No standard section headings were detected. All content was placed in a single section for you to organize.');
    const body = (header?.lines || []).filter((l) => l.trim()).slice(3);
    sections.push(makeSection('custom', { title: 'Imported content', items: [emptyEntry({ title: 'Imported content', bullets: body.map((l) => l.replace(BULLET_RE, '').trim()) })] }));
  }
  if (!personal.fullName) warnings.push('Could not detect your name — please fill it in.');
  if (!personal.email) warnings.push('No email address detected.');
  for (const t of ['experience', 'education', 'skills']) if (!sections.some((s) => s.type === t)) warnings.push(`No ${t} section detected.`);

  return { personal, summary, sections, warnings };
}

module.exports = { parseResumeText, toYm };
