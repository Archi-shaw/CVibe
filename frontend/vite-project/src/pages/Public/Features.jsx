import React from 'react';
import { Link } from 'react-router-dom';
import PublicLayout from '../../components/layouts/PublicLayout';

const GROUPS = [
  ['Resume platform', [
    ['Resume builder', 'Personal info, summary, experience, education, projects, skills, certifications, achievements, publications, research, volunteering, extracurriculars, languages and custom sections. Reorder, hide or add sections freely.'],
    ['Three professional templates', 'Minimal Professional, Modern Technical and Academic / Research — single-column, text-based and ATS-readable, with safe styling options.'],
    ['Autosave & recovery', 'Changes save automatically. If the connection drops, a local backup lets you restore unsaved edits.'],
    ['PDF export', 'Exports use the same layout as the live preview, with selectable text and sensible page breaks.'],
    ['Import PDF / DOCX', 'Upload an existing resume, review the extracted sections, edit, then save. Optional AI structuring for unusual layouts.'],
  ]],
  ['Career intelligence', [
    ['Resume analyzer', 'A 100-point score from transparent checks: completeness, impact, language, ATS readability and skill evidence — each with a reason and a fix.'],
    ['Live writing feedback', 'Weak verbs, passive voice, filler, buzzwords, long sentences and repetition flagged as you type, without changing your words.'],
    ['Job description matcher', 'Extracts required/preferred skills, experience, education and keywords from any posting and scores coverage with documented weights.'],
    ['Skill gaps & recommendations', 'Matched, partially matched and missing skills, projects worth highlighting, and specific edits to consider.'],
  ]],
  ['AI assistance', [
    ['Bullet point generator', 'Six styles (professional, impact, achievement, concise, technical, leadership), each with an explanation. Insert directly into the editor.'],
    ['Cover letter generator', 'Grounded in your resume and the job. Five tones, regenerate individual sections, edit, and export to PDF.'],
    ['Career breaks & side projects', 'Help presenting freelance work, open source, self-study, volunteering and career breaks honestly.'],
    ['AI resume review', 'Optional qualitative feedback and suggested rewrites, clearly labeled and kept separate from the deterministic score.'],
  ]],
  ['Career management', [
    ['Version control', 'Immutable named snapshots, line-by-line comparison, restore with automatic backup, and duplication into new resumes.'],
    ['Application tracker', 'Kanban and table views, search, filters, status history, interview and follow-up reminders, linked resume versions and cover letters.'],
    ['Analytics & resume A/B', 'Response and interview rates, activity, job categories and skill trends — with honest small-sample warnings.'],
    ['Portfolio & community', 'Publish a personal site at your own URL, get anonymous community feedback, and optionally let recruiters discover your public portfolio.'],
  ]],
];

const Features = () => (
  <PublicLayout>
    <div className="max-w-5xl mx-auto px-4 sm:px-6 py-16">
      <h1 className="text-4xl font-extrabold">Everything you need for a focused job search</h1>
      <p className="text-lg text-muted mt-3 max-w-2xl">CVibe connects resume writing, job matching and application tracking so each step informs the next.</p>
      <div className="mt-12 space-y-14">
        {GROUPS.map(([group, items]) => (
          <section key={group}>
            <h2 className="text-xs font-semibold uppercase tracking-wider text-primary mb-4">{group}</h2>
            <div className="grid sm:grid-cols-2 gap-x-10 gap-y-6">
              {items.map(([t, d]) => <div key={t}><h3 className="font-semibold">{t}</h3><p className="text-sm text-muted mt-1">{d}</p></div>)}
            </div>
          </section>
        ))}
      </div>
      <div className="mt-16 card p-6 flex flex-col sm:flex-row items-center justify-between gap-4">
        <p className="font-semibold">Ready to try it?</p>
        <Link to="/signup" className="btn-primary">Create free account</Link>
      </div>
    </div>
  </PublicLayout>
);

export default Features;
