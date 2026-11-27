import React from 'react';
import { Link } from 'react-router-dom';
import { LuUpload, LuTarget, LuSparkles, LuKanban, LuGauge, LuGitCompare, LuGlobe, LuShieldCheck, LuCircleCheck, LuCircleX, LuCircleDot, LuArrowRight, LuChartLine, LuMail } from 'react-icons/lu';
import PublicLayout from '../components/layouts/PublicLayout';
import RenderResume from '../components/ResumeTemplates/RenderResume';
import { EXAMPLE_RESUME } from './Public/exampleResume';

const STEPS = [
  { icon: LuUpload, title: 'Build or import', text: 'Start from scratch with three ATS-friendly templates, or upload a PDF/DOCX and review what we extract.' },
  { icon: LuTarget, title: 'Match to a real job', text: 'Paste a job description. See required skills you cover, partially cover, or miss — with reasons.' },
  { icon: LuSparkles, title: 'Improve honestly', text: 'Rewrite bullets and draft cover letters with AI that only uses facts you provide.' },
  { icon: LuKanban, title: 'Track and learn', text: 'Link the exact resume version to each application and see what actually gets responses.' },
];

const FEATURES = [
  { icon: LuGauge, title: 'Transparent resume score', text: 'Every point maps to a named check with an explanation — no mystery percentages.' },
  { icon: LuTarget, title: 'Explainable job matching', text: 'Required vs. preferred skills, keywords, experience and education, weighted openly.' },
  { icon: LuSparkles, title: 'Factual AI writing', text: 'Bullet variants and cover letters grounded in your input; unverified numbers are flagged.' },
  { icon: LuGitCompare, title: 'Real version control', text: 'Immutable snapshots you can compare line-by-line, restore, and link to applications.' },
  { icon: LuChartLine, title: 'Career analytics', text: 'Response and interview rates, skill gaps and activity — computed only from your data.' },
  { icon: LuGlobe, title: 'Portfolio in minutes', text: 'Generate a personal site from your resume and publish it at your own URL.' },
];

const Landing = () => (
  <PublicLayout>
    <section className="max-w-6xl mx-auto px-4 sm:px-6 pt-14 sm:pt-20 pb-16 grid lg:grid-cols-[minmax(0,1.05fr)_minmax(0,1fr)] gap-12 items-center">
      <div>
        <p className="inline-flex items-center gap-2 text-xs font-semibold text-primary bg-primary/10 rounded-full px-3 py-1 mb-5">Career intelligence, not just a resume builder</p>
        <h1 className="text-4xl sm:text-5xl lg:text-[56px] font-extrabold leading-[1.05] tracking-tight">Know exactly how your resume fits the job — then fix it.</h1>
        <p className="text-lg text-muted mt-5 max-w-xl">CVibe is your AI-powered career companion: build better resumes, understand job compatibility, optimize applications, and manage your search from one place.</p>
        <div className="flex flex-wrap gap-3 mt-8">
          <Link to="/signup" className="btn-primary px-5 py-2.5 text-base">Get started free <LuArrowRight /></Link>
          <Link to="/features" className="btn-secondary px-5 py-2.5 text-base">See how it works</Link>
        </div>
        <p className="text-xs text-subtle mt-4">No credit card. Your resumes stay private unless you choose to share them.</p>
      </div>
      <div className="relative">
        <div className="rounded-2xl border border-line bg-surface-2 p-4 sm:p-6 shadow-xl">
          <p className="text-[11px] text-subtle mb-2">Example resume (fictional) · Modern Technical template</p>
          <div className="relative h-[340px] overflow-hidden rounded-lg ring-1 ring-black/5 bg-white">
            <div aria-hidden="true"><RenderResume resumeData={EXAMPLE_RESUME} /></div>
          </div>
        </div>
        <div className="absolute -bottom-8 -left-4 sm:-left-10 w-64 card shadow-2xl p-4 animate-fade-in">
          <p className="text-[11px] text-subtle">Example match report</p>
          <p className="font-semibold text-sm mt-0.5">Frontend Engineer</p>
          <div className="flex items-baseline gap-1 mt-1"><span className="text-3xl font-display font-bold">78%</span><span className="text-xs text-muted">compatibility</span></div>
          <ul className="mt-2 space-y-1 text-xs">
            <li className="flex items-center gap-1.5"><LuCircleCheck className="text-emerald-500" /> React <span className="text-muted">present</span></li>
            <li className="flex items-center gap-1.5"><LuCircleCheck className="text-emerald-500" /> PostgreSQL <span className="text-muted">present</span></li>
            <li className="flex items-center gap-1.5"><LuCircleDot className="text-amber-500" /> Kubernetes <span className="text-muted">related: Docker</span></li>
            <li className="flex items-center gap-1.5"><LuCircleX className="text-red-500" /> GraphQL <span className="text-muted">missing</span></li>
          </ul>
        </div>
      </div>
    </section>

    <section className="border-y border-line bg-surface">
      <div className="max-w-6xl mx-auto px-4 sm:px-6 py-16">
        <h2 className="text-2xl sm:text-3xl font-bold text-center">One workflow from first draft to offer</h2>
        <div className="grid sm:grid-cols-2 lg:grid-cols-4 gap-6 mt-10">
          {STEPS.map(({ icon: Icon, title, text }, i) => (
            <div key={title}>
              <div className="flex items-center gap-2 mb-3"><span className="w-9 h-9 rounded-lg bg-primary/10 text-primary flex items-center justify-center"><Icon /></span><span className="text-xs font-semibold text-subtle">Step {i + 1}</span></div>
              <h3 className="font-semibold">{title}</h3>
              <p className="text-sm text-muted mt-1">{text}</p>
            </div>
          ))}
        </div>
      </div>
    </section>

    <section className="max-w-6xl mx-auto px-4 sm:px-6 py-16">
      <div className="max-w-2xl">
        <h2 className="text-2xl sm:text-3xl font-bold">Explainable by default</h2>
        <p className="text-muted mt-2">Scores come from documented, deterministic checks. AI is used where it adds value — writing and qualitative feedback — and it's always labeled.</p>
      </div>
      <div className="grid sm:grid-cols-2 lg:grid-cols-3 gap-4 mt-8">
        {FEATURES.map(({ icon: Icon, title, text }) => (
          <div key={title} className="card p-5"><Icon className="text-primary text-xl" /><h3 className="font-semibold mt-3">{title}</h3><p className="text-sm text-muted mt-1">{text}</p></div>
        ))}
      </div>
    </section>

    <section className="max-w-6xl mx-auto px-4 sm:px-6 pb-16 grid md:grid-cols-2 gap-4">
      <div className="card p-6"><LuShieldCheck className="text-primary text-xl" /><h3 className="font-semibold mt-3">Private by design</h3><p className="text-sm text-muted mt-1">Secure HttpOnly sessions, per-user data isolation, uploaded files processed in memory, and explicit controls for anything you share — portfolio, community feedback, or recruiter visibility.</p></div>
      <div className="card p-6"><LuMail className="text-primary text-xl" /><h3 className="font-semibold mt-3">No invented achievements</h3><p className="text-sm text-muted mt-1">The AI never fabricates employers, metrics or responsibilities. When a number would help, it asks you instead of guessing — and flags any figure it can't trace to your input.</p></div>
    </section>

    <section className="max-w-6xl mx-auto px-4 sm:px-6 pb-20">
      <div className="rounded-2xl bg-primary text-white px-6 sm:px-12 py-12 text-center">
        <h2 className="text-2xl sm:text-3xl font-bold">Your next application deserves better than guesswork.</h2>
        <p className="text-white/80 mt-2">Create your account and run your first job match in minutes.</p>
        <Link to="/signup" className="btn mt-6 bg-white text-primary hover:bg-white/90 px-5 py-2.5 text-base">Create free account</Link>
      </div>
    </section>
  </PublicLayout>
);

export default Landing;
