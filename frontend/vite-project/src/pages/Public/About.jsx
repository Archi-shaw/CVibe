import React from 'react';
import PublicLayout from '../../components/layouts/PublicLayout';

const PRINCIPLES = [
  ['Explain everything', 'If CVibe gives you a number, it can tell you exactly where it came from. Match scores are coverage measures — not predictions of what an employer or ATS will decide.'],
  ['Never fabricate', 'Your resume should be something you can defend in an interview. Our AI rewrites and drafts, but it does not invent experience, employers or results.'],
  ['Your data is yours', 'Everything is private by default. Sharing — a portfolio, a community post, recruiter visibility — is always an explicit choice you can undo. You can export or delete everything at any time.'],
  ['Useful without AI', 'Building, scoring, matching, versioning and tracking all work without an AI provider. AI is an accelerator, not a dependency.'],
];

const About = () => (
  <PublicLayout>
    <div className="max-w-3xl mx-auto px-4 sm:px-6 py-16">
      <h1 className="text-4xl font-extrabold">About CVibe</h1>
      <p className="text-lg text-muted mt-4">Job searching is a loop: write a resume, find a role, tailor, apply, wait, learn, repeat. Most tools only help with one step. CVibe started as a resume builder and grew into a career intelligence platform that connects the whole loop — for students, new graduates, career changers and experienced professionals alike.</p>
      <h2 className="text-xl font-bold mt-12 mb-4">What we believe</h2>
      <div className="space-y-6">{PRINCIPLES.map(([t, d]) => <div key={t}><h3 className="font-semibold">{t}</h3><p className="text-muted mt-1">{d}</p></div>)}</div>
    </div>
  </PublicLayout>
);

export default About;
