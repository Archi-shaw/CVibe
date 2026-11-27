import React, { useEffect, useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import { LuGauge, LuSparkles, LuCircleCheck, LuCircleX, LuInfo, LuArrowRight, LuFileText } from 'react-icons/lu';
import DashboardLayout from '../../components/layouts/DashboardLayout';
import useFetch from '../../hooks/useFetch';
import axiosInstance from '../../components/utils/axiosInstance';
import { API_PATHS } from '../../components/utils/apiPaths';
import { getErrorMessage, timeAgo, scoreTone } from '../../components/utils/helper';
import { PageHeader, Select, Field, Spinner, ScoreRing, ProgressBar, Badge, Callout, EmptyState, UnverifiedNumbers, Toggle } from '../../components/ui';
import { useUser } from '../../context/userContext';

function Check({ c }) {
  const [open, setOpen] = useState(false);
  return (
    <li className="py-2.5 border-b border-line last:border-0">
      <button type="button" className="w-full flex items-start gap-2.5 text-left" onClick={() => setOpen(!open)} aria-expanded={open}>
        {c.passed ? <LuCircleCheck className="text-emerald-500 mt-0.5 shrink-0" aria-label="Passed" /> : <LuCircleX className="text-amber-500 mt-0.5 shrink-0" aria-label="Needs work" />}
        <span className="flex-1 text-sm text-fg">{c.label}</span>
        <span className="text-xs text-muted tabular-nums shrink-0">{c.earned} / {c.points}</span>
      </button>
      {open && (
        <div className="pl-7 pt-1.5 text-xs text-muted space-y-1">
          <p><span className="font-medium text-fg">Why it matters:</span> {c.why}</p>
          {c.suggestion && <p><span className="font-medium text-fg">How to improve:</span> {c.suggestion}</p>}
          {c.details && <p className="font-mono text-[11px] text-subtle">{Object.entries(c.details).map(([k, v]) => `${k}: ${Array.isArray(v) ? v.join(', ') || '—' : v}`).join(' · ')}</p>}
        </div>
      )}
    </li>
  );
}

export function ResumeReport({ report, ai, aiError, resumeId }) {
  return (
    <div className="space-y-4">
      <div className="card p-5 flex flex-col sm:flex-row gap-5 sm:items-center">
        <ScoreRing score={report.score} size={112} label={report.grade} />
        <div className="flex-1 grid sm:grid-cols-2 gap-x-6 gap-y-2.5">
          {report.categories.map((c) => (
            <div key={c.key}>
              <div className="flex justify-between text-xs mb-1"><span>{c.label}</span><span className="text-muted tabular-nums">{c.earned}/{c.possible}</span></div>
              <ProgressBar value={c.percent} tone={scoreTone(c.percent)} />
            </div>
          ))}
        </div>
      </div>
      <Callout tone="info" title="How this score works">The score is the sum of {report.checks.length} deterministic checks across five weighted categories (completeness 20, impact 25, language 20, ATS readability 20, skills 15). Expand any check to see exactly why points were awarded or withheld. It measures resume quality — it does not predict hiring outcomes.</Callout>

      <div className="grid lg:grid-cols-2 gap-4">
        <div className="card p-5">
          <h3 className="font-semibold mb-1">ATS readiness</h3>
          <p className="text-xs text-muted mb-3">Formatting signals applicant tracking systems rely on.</p>
          <ul className="space-y-1.5">{report.atsIndicators.map((i) => <li key={i.id} className="flex items-center gap-2 text-sm">{i.passed ? <LuCircleCheck className="text-emerald-500" /> : <LuCircleX className="text-amber-500" />}{i.label}</li>)}</ul>
          {report.missingSections.length > 0 && <p className="text-sm mt-3"><span className="text-muted">Missing sections:</span> {report.missingSections.map((s) => <Badge key={s} tone="warn" className="mr-1">{s}</Badge>)}</p>}
        </div>
        <div className="card p-5">
          <h3 className="font-semibold mb-3">Strengths</h3>
          {report.strengths.length ? <ul className="space-y-1.5">{report.strengths.map((s) => <li key={s} className="flex items-center gap-2 text-sm"><LuCircleCheck className="text-emerald-500 shrink-0" />{s}</li>)}</ul> : <p className="text-sm text-muted">Add more content to build strengths.</p>}
          <p className="text-xs text-muted mt-3">{report.stats.wordCount} words · {report.stats.bulletCount} bullets · {report.stats.skillCount} skills</p>
        </div>
      </div>

      <div className="card p-5">
        <h3 className="font-semibold mb-2">All checks</h3>
        {Object.entries(report.categories.reduce((acc, c) => ({ ...acc, [c.key]: c.label }), {})).map(([key, label]) => (
          <div key={key} className="mb-3">
            <p className="text-xs font-semibold uppercase tracking-wider text-subtle mt-2">{label}</p>
            <ul>{report.checks.filter((c) => c.category === key).map((c) => <Check key={c.id} c={c} />)}</ul>
          </div>
        ))}
      </div>

      {report.bulletFindings.length > 0 && (
        <div className="card p-5">
          <div className="flex items-center justify-between mb-3">
            <h3 className="font-semibold">Bullets to revisit</h3>
            {resumeId && <Link to={`/resume/${resumeId}`} className="text-sm link inline-flex items-center gap-1">Open editor <LuArrowRight /></Link>}
          </div>
          <ul className="space-y-3">
            {report.bulletFindings.map((b, i) => (
              <li key={i} className="text-sm">
                <p className="text-fg">“{b.text}”</p>
                <p className="text-xs text-subtle">{b.section}{b.entry ? ` · ${b.entry}` : ''}</p>
                <ul className="mt-1 space-y-0.5">{b.issues.map((x, j) => <li key={j} className="text-xs text-amber-700 dark:text-amber-300">{x.message} — <span className="text-muted">{x.suggestion}</span></li>)}</ul>
              </li>
            ))}
          </ul>
        </div>
      )}

      {aiError && <Callout tone="warn">{aiError}</Callout>}
      {ai && (
        <div className="card p-5 space-y-4 border-violet-200 dark:border-violet-900/60">
          <div className="flex items-center gap-2"><LuSparkles className="text-primary" /><h3 className="font-semibold">AI qualitative review</h3><Badge tone="primary">AI-generated</Badge></div>
          <p className="text-sm text-muted">{ai.overview}</p>
          <div className="grid md:grid-cols-2 gap-4">
            <div><p className="text-sm font-semibold mb-1.5">Strengths</p><ul className="space-y-2">{ai.strengths.map((s, i) => <li key={i} className="text-sm"><span className="font-medium">{s.point}</span><br /><span className="text-xs text-muted">{s.why}</span></li>)}</ul></div>
            <div><p className="text-sm font-semibold mb-1.5">Weaknesses</p><ul className="space-y-2">{ai.weaknesses.map((s, i) => <li key={i} className="text-sm"><span className="font-medium">{s.point}</span><br /><span className="text-xs text-muted">{s.why} <span className="text-fg">Fix: {s.fix}</span></span></li>)}</ul></div>
          </div>
          {ai.missingInformation?.length > 0 && <div><p className="text-sm font-semibold mb-1.5">Missing information</p><ul className="space-y-1.5">{ai.missingInformation.map((m, i) => <li key={i} className="text-sm"><span className="font-medium">{m.item}</span> <span className="text-xs text-muted">{m.why}</span></li>)}</ul><p className="text-xs text-subtle mt-1">Add these only if they are true. The AI asks for them; it never fills them in.</p></div>}
          {ai.summaryFeedback && <div><p className="text-sm font-semibold mb-1.5">Professional summary</p><p className="text-sm text-muted">{ai.summaryFeedback.assessment}</p>{ai.summaryFeedback.suggestions?.length > 0 && <ul className="list-disc pl-5 text-sm text-muted mt-1 space-y-0.5">{ai.summaryFeedback.suggestions.map((x, i) => <li key={i}>{x}</li>)}</ul>}</div>}
          {[['Experience descriptions', ai.experienceFeedback], ['Project descriptions', ai.projectFeedback]].filter(([, list]) => list?.length).map(([title, list]) => (
            <div key={title}><p className="text-sm font-semibold mb-1.5">{title}</p><ul className="space-y-1.5">{list.map((x, i) => <li key={i} className="text-sm"><span className="font-medium">{x.entry}:</span> <span className="text-muted">{x.feedback}</span></li>)}</ul></div>
          ))}
          {ai.sectionFeedback?.length > 0 && <div><p className="text-sm font-semibold mb-1.5">Section feedback</p><ul className="space-y-1.5">{ai.sectionFeedback.map((s, i) => <li key={i} className="text-sm"><span className="font-medium">{s.section}:</span> <span className="text-muted">{s.feedback}</span></li>)}</ul></div>}
          {ai.recommendations?.length > 0 && (
            <div>
              <p className="text-sm font-semibold mb-1.5">Recommended next steps</p>
              <ol className="space-y-1.5">{ai.recommendations.map((r, i) => <li key={i} className="text-sm flex gap-2"><Badge className="self-start shrink-0" tone={r.priority === 'high' ? 'bad' : r.priority === 'medium' ? 'warn' : 'neutral'}>{r.priority}</Badge><span><span className="text-fg">{r.action}</span> <span className="text-xs text-muted">{r.why}</span></span></li>)}</ol>
            </div>
          )}
          {ai.rewrites?.length > 0 && (
            <div>
              <p className="text-sm font-semibold mb-1.5">Suggested rewrites</p>
              <ul className="space-y-3">{ai.rewrites.map((r, i) => (
                <li key={i} className="rounded-lg border border-line p-3 text-sm">
                  <p className="text-muted line-through decoration-red-400/60">{r.original}</p>
                  <p className="text-fg mt-1">{r.improved}</p>
                  <p className="text-xs text-muted mt-1">{r.reason}</p>
                  <UnverifiedNumbers numbers={r.unverifiedNumbers} skills={r.unverifiedSkills} />
                </li>
              ))}</ul>
            </div>
          )}
        </div>
      )}
    </div>
  );
}

const ResumeAnalyzer = () => {
  const [params, setParams] = useSearchParams();
  const { aiConfigured } = useUser();
  const resumes = useFetch(API_PATHS.RESUME.GET_ALL);
  const history = useFetch(`${API_PATHS.ANALYSIS.LIST}?kind=resume&limit=10`);
  const [resumeId, setResumeId] = useState(params.get('resume') || '');
  const [includeAI, setIncludeAI] = useState(false);
  const [result, setResult] = useState(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');

  useEffect(() => { if (!resumeId && resumes.data?.length) setResumeId(resumes.data[0].id); }, [resumes.data, resumeId]);

  const run = async () => {
    setBusy(true); setError('');
    try {
      const res = await axiosInstance.post(API_PATHS.ANALYSIS.RESUME, { resumeId, includeAI });
      setResult(res.data.data);
      setParams({ resume: resumeId });
      history.reload();
    } catch (err) { setError(getErrorMessage(err)); } finally { setBusy(false); }
  };
  const openSaved = async (id) => {
    try { const r = (await axiosInstance.get(API_PATHS.ANALYSIS.ONE(id))).data.data; setResult({ report: r.report, ai: r.ai, id: r.id }); setResumeId(String(r.resumeId)); } catch (err) { setError(getErrorMessage(err)); }
  };

  return (
    <DashboardLayout>
      <PageHeader title="Resume Analyzer" description="A transparent quality score with explanations for every point, plus optional AI qualitative feedback." />
      {resumes.data && !resumes.data.length ? (
        <EmptyState icon={<LuFileText />} title="No resume to analyze" description="Create or import a resume first." action={<Link to="/resumes" className="btn-primary">Go to resumes</Link>} />
      ) : (
        <div className="grid lg:grid-cols-[minmax(0,1fr)_280px] gap-6 items-start">
          <div className="space-y-4 min-w-0">
            <div className="card p-4 flex flex-col sm:flex-row gap-3 sm:items-end">
              <div className="flex-1"><Field label="Resume"><Select value={resumeId} onChange={(e) => setResumeId(e.target.value)}>{resumes.data?.map((r) => <option key={r.id} value={r.id}>{r.title}</option>)}</Select></Field></div>
              <button type="button" className="btn-primary" disabled={!resumeId || busy} onClick={run}>{busy ? <Spinner /> : <LuGauge />} Analyze</button>
            </div>
            <div className="card p-4">
              {aiConfigured
                ? <Toggle checked={includeAI} onChange={setIncludeAI} label={<span className="inline-flex items-center gap-1.5"><LuSparkles className="text-primary" /> Include AI qualitative review</span>} description="Adds narrative feedback and suggested rewrites. Scores stay deterministic." />
                : <p className="text-sm text-muted flex items-center gap-2"><LuInfo /> AI review is unavailable (no AI provider configured). The deterministic analysis below is complete on its own.</p>}
            </div>
            {error && <Callout tone="warn">{error}</Callout>}
            {busy && !result && <div className="card p-10 flex justify-center text-muted gap-2"><Spinner /> Analyzing{includeAI ? ' (AI review can take ~30s)' : ''}…</div>}
            {result && <ResumeReport report={result.report} ai={result.ai} aiError={result.aiError} resumeId={resumeId} />}
          </div>
          <aside className="card p-4">
            <h3 className="text-sm font-semibold mb-2">History</h3>
            {history.data?.length ? (
              <ul className="space-y-1">{history.data.map((h) => (
                <li key={h.id}><button type="button" onClick={() => openSaved(h.id)} className="w-full flex items-center justify-between gap-2 rounded-md px-2 py-1.5 hover:bg-surface-2 text-left">
                  <span className="min-w-0"><span className="block text-sm truncate">{h.resumeTitle}</span><span className="block text-[11px] text-subtle">{timeAgo(h.createdAt)}</span></span>
                  <Badge tone={scoreTone(h.score)}>{h.score}</Badge>
                </button></li>
              ))}</ul>
            ) : <p className="text-sm text-muted">Saved reports appear here.</p>}
          </aside>
        </div>
      )}
    </DashboardLayout>
  );
};

export default ResumeAnalyzer;
