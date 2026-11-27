// Canonical CVibe resume model: section types, defaults, legacy migration and
// plain-text flattening. Used by the editor, templates, analyzers and the API.

export const TEMPLATE_IDS = ['minimal', 'modern', 'academic'];

export const ENTRY_KINDS = ['job', 'internship', 'part-time', 'freelance', 'open-source', 'career-break', 'self-study'];

// Field labels per section type. `fields` controls which inputs the editor shows.
export const SECTION_TYPES = {
  experience: {
    label: 'Work Experience',
    titleLabel: 'Role',
    subtitleLabel: 'Company / Organization',
    fields: ['title', 'subtitle', 'location', 'dates', 'kind', 'bullets'],
  },
  education: {
    label: 'Education',
    titleLabel: 'Degree / Program',
    subtitleLabel: 'Institution',
    fields: ['title', 'subtitle', 'location', 'dates', 'description'],
    descriptionLabel: 'Details (GPA, honors, coursework)',
  },
  projects: {
    label: 'Projects',
    titleLabel: 'Project name',
    subtitleLabel: 'Your role (optional)',
    fields: ['title', 'subtitle', 'url', 'dates', 'tags', 'bullets'],
    tagsLabel: 'Technologies',
  },
  skills: {
    label: 'Technical Skills',
    titleLabel: 'Category',
    fields: ['title', 'tags'],
    tagsLabel: 'Skills',
  },
  certifications: {
    label: 'Certifications',
    titleLabel: 'Certification',
    subtitleLabel: 'Issuer',
    fields: ['title', 'subtitle', 'endDate', 'url'],
  },
  achievements: {
    label: 'Achievements',
    titleLabel: 'Achievement',
    subtitleLabel: 'Context (optional)',
    fields: ['title', 'subtitle', 'endDate', 'description'],
  },
  publications: {
    label: 'Publications',
    titleLabel: 'Title',
    subtitleLabel: 'Venue / Authors',
    fields: ['title', 'subtitle', 'endDate', 'url', 'description'],
  },
  research: {
    label: 'Research',
    titleLabel: 'Project / Position',
    subtitleLabel: 'Lab / Institution',
    fields: ['title', 'subtitle', 'location', 'dates', 'bullets'],
  },
  volunteer: {
    label: 'Volunteer Experience',
    titleLabel: 'Role',
    subtitleLabel: 'Organization',
    fields: ['title', 'subtitle', 'location', 'dates', 'bullets'],
  },
  extracurricular: {
    label: 'Extracurricular Activities',
    titleLabel: 'Activity / Role',
    subtitleLabel: 'Organization',
    fields: ['title', 'subtitle', 'dates', 'bullets'],
  },
  languages: {
    label: 'Languages',
    titleLabel: 'Language',
    subtitleLabel: 'Proficiency',
    fields: ['title', 'subtitle'],
  },
  custom: {
    label: 'Custom Section',
    titleLabel: 'Heading',
    subtitleLabel: 'Subheading',
    fields: ['title', 'subtitle', 'location', 'dates', 'url', 'description', 'bullets'],
  },
};

export const SECTION_TYPE_KEYS = Object.keys(SECTION_TYPES);

let idCounter = 0;
export function makeId(prefix = 'id') {
  idCounter = (idCounter + 1) % 1e6;
  return `${prefix}_${Date.now().toString(36)}${Math.random().toString(36).slice(2, 7)}${idCounter.toString(36)}`;
}

export function emptyEntry(overrides = {}) {
  return {
    id: makeId('e'),
    title: '',
    subtitle: '',
    location: '',
    startDate: '',
    endDate: '',
    current: false,
    url: '',
    description: '',
    bullets: [],
    tags: [],
    kind: '',
    ...overrides,
  };
}

export function makeSection(type, overrides = {}) {
  const def = SECTION_TYPES[type] || SECTION_TYPES.custom;
  return {
    id: makeId('s'),
    type: SECTION_TYPES[type] ? type : 'custom',
    title: def.label,
    visible: true,
    items: [],
    ...overrides,
  };
}

export function emptyPersonal() {
  return { fullName: '', headline: '', email: '', phone: '', location: '', website: '', linkedin: '', github: '', photoUrl: '' };
}

export function defaultStyle() {
  return { accentColor: '#4f46e5', fontFamily: 'sans', density: 'comfortable', pageSize: 'A4', showPhoto: false };
}

export function blankResume(title = 'Untitled Resume') {
  return {
    title,
    templateId: 'minimal',
    style: defaultStyle(),
    personal: emptyPersonal(),
    summary: '',
    sections: [
      makeSection('experience'),
      makeSection('education'),
      makeSection('projects'),
      makeSection('skills'),
      makeSection('certifications'),
    ],
  };
}

const str = (v) => (typeof v === 'string' ? v : v == null ? '' : String(v));

// Split a legacy free-text description into bullets (one per line, or per sentence).
export function textToBullets(text) {
  const t = str(text).trim();
  if (!t) return [];
  const lines = t.split(/\r?\n/).map((l) => l.replace(/^[\s•\-*–·▪●]+/, '').trim()).filter(Boolean);
  if (lines.length > 1) return lines;
  return t.split(/(?<=[.!?])\s+(?=[A-Z])/).map((s) => s.trim()).filter(Boolean);
}

// Convert the pre-2.0 CVibe resume document (profileinfo/contactinfo/workexperience...) into the
// current model. Returns null if the document has nothing legacy to migrate.
export function migrateLegacyResume(doc) {
  if (!doc) return null;
  const hasLegacy = ['profileinfo', 'contactinfo', 'workexperience'].some((k) => doc[k] && (Array.isArray(doc[k]) ? doc[k].length : Object.keys(doc[k]).length));
  if (!hasLegacy || (Array.isArray(doc.sections) && doc.sections.length)) return null;
  const p = doc.profileinfo || {};
  const c = doc.contactinfo || {};
  const sections = [];
  const work = (doc.workexperience || []).filter((w) => w && (w.company || w.role || w.description));
  sections.push(makeSection('experience', {
    items: work.map((w) => emptyEntry({ title: str(w.role), subtitle: str(w.company), startDate: str(w.startDate), endDate: str(w.endDate), bullets: textToBullets(w.description), kind: 'job' })),
  }));
  const edu = (doc.education || []).filter((e) => e && (e.degree || e.instituition || e.institution));
  sections.push(makeSection('education', {
    items: edu.map((e) => emptyEntry({ title: str(e.degree), subtitle: str(e.instituition || e.institution), startDate: str(e.startDate), endDate: str(e.endDate) })),
  }));
  const projects = (doc.projects || []).filter((x) => x && (x.title || x.description));
  sections.push(makeSection('projects', {
    items: projects.map((x) => emptyEntry({ title: str(x.title), url: str(x.livedemo || x.github), bullets: textToBullets(x.description), description: x.github && x.livedemo ? `Source: ${x.github}` : '' })),
  }));
  const skills = (doc.skills || []).map((s) => str(s?.name).trim()).filter(Boolean);
  sections.push(makeSection('skills', { items: skills.length ? [emptyEntry({ title: 'Skills', tags: skills })] : [] }));
  const certs = (doc.certifications || []).filter((x) => x && x.title);
  sections.push(makeSection('certifications', {
    items: certs.map((x) => emptyEntry({ title: str(x.title), subtitle: str(x.issuer), endDate: x.year ? String(x.year) : '' })),
  }));
  const langs = (doc.languages || []).filter((l) => l && l.name);
  if (langs.length) {
    sections.push(makeSection('languages', {
      items: langs.map((l) => emptyEntry({ title: str(l.name), subtitle: proficiencyFromProgress(l.progress) })),
    }));
  }
  const interests = (doc.interest || []).map(str).map((s) => s.trim()).filter(Boolean);
  if (interests.length) {
    sections.push(makeSection('skills', { title: 'Interests', items: [emptyEntry({ title: 'Interests', tags: interests })] }));
  }
  return {
    templateId: 'modern',
    style: { ...defaultStyle(), accentColor: pickLegacyAccent(doc.template?.colorPaletes) },
    personal: {
      ...emptyPersonal(),
      fullName: str(p.name),
      headline: str(p.designation),
      photoUrl: str(p.profilePreviewUrl),
      email: str(c.email),
      phone: str(c.phone),
      location: str(c.location),
      linkedin: str(c.linkedin),
      github: str(c.github),
      website: str(c.website),
    },
    summary: str(p.summary),
    sections,
    schemaVersion: 2,
  };
}

function proficiencyFromProgress(n) {
  const v = Number(n) || 0;
  if (v >= 90) return 'Native / Bilingual';
  if (v >= 70) return 'Professional working';
  if (v >= 40) return 'Limited working';
  return v > 0 ? 'Elementary' : '';
}

function pickLegacyAccent(palette) {
  if (Array.isArray(palette) && palette.length >= 4 && /^#[0-9a-f]{6}$/i.test(palette[3])) return palette[3];
  return defaultStyle().accentColor;
}

const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];

// Accepts "YYYY-MM", "YYYY" or free text and renders a short human date.
export function formatDate(value) {
  const v = str(value).trim();
  const m = /^(\d{4})-(\d{2})/.exec(v);
  if (m) {
    const mi = Number(m[2]) - 1;
    return mi >= 0 && mi < 12 ? `${MONTHS[mi]} ${m[1]}` : m[1];
  }
  return v;
}

export function formatRange(entry) {
  const start = formatDate(entry.startDate);
  const end = entry.current ? 'Present' : formatDate(entry.endDate);
  if (start && end) return `${start} – ${end}`;
  return start || end || '';
}

export function visibleSections(resume) {
  return (resume?.sections || []).filter((s) => s.visible !== false && (s.items || []).some(entryHasContent));
}

export function entryHasContent(e) {
  return Boolean(e && (e.title || e.subtitle || e.description || (e.bullets || []).some(Boolean) || (e.tags || []).length));
}

// Flatten a resume into ordered plain text, the way an ATS would read it.
export function resumeToText(resume) {
  if (!resume) return '';
  const out = [];
  const p = resume.personal || {};
  if (p.fullName) out.push(p.fullName);
  if (p.headline) out.push(p.headline);
  const contact = [p.email, p.phone, p.location, p.website, p.linkedin, p.github].filter(Boolean);
  if (contact.length) out.push(contact.join(' | '));
  if (resume.summary) out.push('', 'SUMMARY', resume.summary);
  for (const section of visibleSections(resume)) {
    out.push('', str(section.title).toUpperCase());
    for (const e of section.items) {
      if (!entryHasContent(e)) continue;
      if (section.type === 'skills') {
        out.push(`${e.title ? e.title + ': ' : ''}${(e.tags || []).join(', ')}`);
        continue;
      }
      const head = [e.title, e.subtitle, e.location].filter(Boolean).join(' — ');
      const range = formatRange(e);
      out.push([head, range].filter(Boolean).join(' | '));
      if (e.tags?.length) out.push(`Technologies: ${e.tags.join(', ')}`);
      if (e.url) out.push(e.url);
      if (e.description) out.push(e.description);
      for (const b of e.bullets || []) if (str(b).trim()) out.push(`• ${b}`);
    }
  }
  return out.join('\n').trim();
}

// Every bullet in the resume with its location, used by analyzers.
export function collectBullets(resume) {
  const list = [];
  for (const section of resume?.sections || []) {
    if (section.visible === false) continue;
    (section.items || []).forEach((e, ei) => {
      (e.bullets || []).forEach((b, bi) => {
        if (str(b).trim()) list.push({ text: str(b).trim(), sectionId: section.id, sectionType: section.type, sectionTitle: section.title, entryId: e.id, entryIndex: ei, bulletIndex: bi, entryTitle: e.title || e.subtitle || '' });
      });
    });
  }
  return list;
}

export function sectionsOfType(resume, type) {
  return (resume?.sections || []).filter((s) => s.type === type && s.visible !== false);
}
