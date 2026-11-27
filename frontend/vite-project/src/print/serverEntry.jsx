// Server-side rendering entry (built with `vite build --ssr`): turns a resume into a complete,
// static HTML document using exactly the same template components and CSS as the live preview.
import React from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { ResumeDocument } from '../components/ResumeTemplates/RenderResume';
import resumeCss from '../components/ResumeTemplates/resume.css?inline';
import { pageStyleFor } from '../components/ResumeTemplates/printStyle';

const esc = (s) => String(s ?? '').replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));

export function renderResumeHtml(resume, { title = 'Resume' } = {}) {
  const body = renderToStaticMarkup(<ResumeDocument resumeData={resume} />);
  return `<!DOCTYPE html><html lang="en"><head><meta charset="utf-8"><title>${esc(title)}</title><style>${resumeCss}\n${pageStyleFor(resume?.style?.pageSize)}</style></head><body>${body}</body></html>`;
}
