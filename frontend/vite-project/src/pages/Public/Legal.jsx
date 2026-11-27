import React from 'react';
import { Link } from 'react-router-dom';
import PublicLayout from '../../components/layouts/PublicLayout';

const Doc = ({ title, updated, children }) => (
  <PublicLayout>
    <article className="max-w-3xl mx-auto px-4 sm:px-6 py-16 [&_h2]:text-lg [&_h2]:font-bold [&_h2]:mt-8 [&_h2]:mb-2 [&_p]:text-muted [&_p]:mt-2 [&_li]:text-muted [&_ul]:list-disc [&_ul]:pl-5 [&_ul]:mt-2 [&_ul]:space-y-1">
      <h1 className="text-4xl font-extrabold">{title}</h1>
      <p className="text-sm">Last updated {updated}</p>
      {children}
      <p className="text-xs mt-10 border-t border-line pt-4">This document describes how the CVibe software handles data. Operators deploying CVibe should review it with legal counsel and adapt it to their jurisdiction before production use.</p>
    </article>
  </PublicLayout>
);

export const Privacy = () => (
  <Doc title="Privacy Policy" updated="November 2026">
    <h2>What we collect</h2>
    <ul>
      <li>Account data: name, email, a salted bcrypt hash of your password, and optional profile fields you add.</li>
      <li>Career content you create: resumes, versions, job descriptions, analyses, cover letters, applications, portfolio content and soft-skill self-assessments.</li>
      <li>Uploaded images (profile and portfolio pictures). Uploaded resume and job-description documents are processed in memory to extract text and are not stored.</li>
    </ul>
    <h2>How it is used</h2>
    <p>Only to provide the features you use. We do not sell personal data or use it for advertising.</p>
    <h2>AI processing</h2>
    <p>When you use an AI feature (for example bullet generation, cover letters, AI review or AI parsing), the relevant text is sent to the configured AI provider to generate a response. Deterministic features (scoring, matching, parsing, tracking) do not send data to an AI provider.</p>
    <h2>Sharing</h2>
    <p>Your data is private by default. It becomes visible to others only through actions you take: publishing a portfolio, posting a redacted resume snapshot to community feedback, or enabling recruiter visibility (which exposes only your published portfolio).</p>
    <h2>Security</h2>
    <p>Sessions use HttpOnly cookies with CSRF protection; every request for your records is checked against your account on the server.</p>
    <h2>Your choices</h2>
    <p>You can edit or delete any item, export all your data as JSON, or permanently delete your account from Settings. Questions: <Link to="/contact" className="link">contact us</Link>.</p>
  </Doc>
);

export const Terms = () => (
  <Doc title="Terms & Conditions" updated="November 2026">
    <h2>Using CVibe</h2>
    <p>You are responsible for the accuracy of the content you create. Do not use CVibe to misrepresent your qualifications, impersonate others, or upload content you do not have the right to use.</p>
    <h2>AI-generated content</h2>
    <p>AI suggestions are drafts. Review and edit them before use. CVibe instructs models not to invent facts, but you remain responsible for what you submit to employers.</p>
    <h2>Scores and matches</h2>
    <p>Resume scores and job compatibility percentages measure how your text covers documented criteria. They are not predictions of hiring outcomes or of any applicant tracking system's behavior.</p>
    <h2>Community and recruiter features</h2>
    <p>Be respectful. Content that is abusive, spam, or exposes others' personal information may be hidden or removed. Recruiters may contact only candidates who opted in and must not misuse candidate information.</p>
    <h2>Availability</h2>
    <p>The service is provided as is. Export your data regularly if it is important to you.</p>
  </Doc>
);
