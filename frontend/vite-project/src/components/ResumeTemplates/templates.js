export const TEMPLATES = [
  { id: 'minimal', name: 'Minimal Professional', description: 'Clean single column. Best default for ATS and most industries.' },
  { id: 'modern', name: 'Modern Technical', description: 'Accent header and skill chips. Great for engineering roles.' },
  { id: 'academic', name: 'Academic / Research', description: 'Serif, centered header, numbered publications.' },
];

export function rootClass(resume, templateClass) {
  const st = resume.style || {};
  return ['cv', templateClass, st.pageSize === 'Letter' ? 'letter' : '', st.fontFamily === 'serif' ? 'serif' : '', st.density === 'compact' ? 'compact' : ''].filter(Boolean).join(' ');
}

export const rootStyle = (resume) => ({ '--accent': resume.style?.accentColor || '#4f46e5' });
