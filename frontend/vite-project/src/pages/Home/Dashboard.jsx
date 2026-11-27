import React from 'react';
import { Link } from 'react-router-dom';
import { LuPlus, LuUpload, LuTarget, LuFileText, LuKanban, LuCalendarClock, LuArrowRight, LuSparkles, LuCircleCheck, LuCircle } from 'react-icons/lu';
import DashboardLayout from '../../components/layouts/DashboardLayout';
import useFetch from '../../hooks/useFetch';
import { API_PATHS } from '../../components/utils/apiPaths';
import { timeAgo, formatDateTime, scoreTone } from '../../components/utils/helper';
import { Badge, Skeleton, ErrorState, Callout } from '../../components/ui';
import { useUser } from '../../context/userContext';

const STATUS_LABEL = { saved: 'Saved', applied: 'Applied', assessment: 'Assessment', interview: 'Interview', shortlisted: 'Shortlisted', offer: 'Offer', rejected: 'Rejected', withdrawn: 'Withdrawn' };

const Stat = ({ label, value, to, icon: Icon }) => (
  <Link to={to} className="card p-4 hover:border-line-strong transition">
    <div className="flex items-center justify-between text-muted text-xs"><span>{label}</span><Icon /></div>
    <p className="text-2xl font-display font-bold mt-1 tabular-nums">{value}</p>
  </Link>
);

const Dashboard = () => {
  const { user, aiConfigured } = useUser();
  const analytics = useFetch(API_PATHS.ANALYTICS);
  const resumes = useFetch(API_PATHS.RESUME.GET_ALL);
  const upcoming = useFetch(`${API_PATHS.APPLICATIONS.UPCOMING}?days=14`);
  const matches = useFetch(`${API_PATHS.ANALYSIS.LIST}?kind=match&limit=5`);
  const a = analytics.data;

  const steps = [
    { done: (a?.totals.resumes || 0) > 0, label: 'Create or import a resume', to: '/resumes' },
    { done: (a?.totals.jobs || 0) > 0, label: 'Save a job description', to: '/jobs' },
    { done: (a?.totals.matchReports || 0) > 0, label: 'Run a job match report', to: '/jobs' },
    { done: (a?.totals.versions || 0) > 0, label: 'Save a tailored version', to: '/resumes' },
    { done: (a?.totals.applications || 0) > 0, label: 'Track an application', to: '/applications' },
  ];
  const doneCount = steps.filter((s) => s.done).length;

  return (
    <DashboardLayout>
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-3 mb-6">
        <div>
          <h1 className="text-2xl font-bold">Welcome back, {user?.name?.split(' ')[0]}</h1>
          <p className="text-sm text-muted mt-1">Here's where your job search stands.</p>
        </div>
        <div className="flex gap-2">
          <Link to="/resumes/import" className="btn-secondary"><LuUpload /> Import resume</Link>
          <Link to="/jobs" className="btn-primary"><LuTarget /> Match a job</Link>
        </div>
      </div>

      {analytics.error && <ErrorState message={analytics.error} onRetry={analytics.reload} />}
      {!aiConfigured && <div className="mb-4"><Callout tone="info" title="AI features are off on this server">Resume scoring, job matching, parsing and tracking all work without AI. AI writing tools (bullets, cover letters, AI review) need an administrator to configure a provider.</Callout></div>}

      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3 mb-6">
        {a ? <>
          <Stat label="Resumes" value={a.totals.resumes} to="/resumes" icon={LuFileText} />
          <Stat label="Applications" value={a.totals.applications} to="/applications" icon={LuKanban} />
          <Stat label="Interview rate" value={a.funnel.interviewRate == null ? '—' : `${a.funnel.interviewRate}%`} to="/analytics" icon={LuCalendarClock} />
          <Stat label="Avg. match score" value={a.averageMatchScore ?? '—'} to="/jobs" icon={LuTarget} />
        </> : [0, 1, 2, 3].map((i) => <Skeleton key={i} className="h-20" />)}
      </div>

      <div className="grid lg:grid-cols-3 gap-4">
        <div className="lg:col-span-2 space-y-4">
          {doneCount < steps.length && (
            <div className="card p-5">
              <div className="flex items-center justify-between mb-3">
                <h2 className="font-semibold">Get set up</h2>
                <span className="text-xs text-muted">{doneCount} of {steps.length} done</span>
              </div>
              <ol className="space-y-2">
                {steps.map((s) => (
                  <li key={s.label}><Link to={s.to} className="flex items-center gap-2.5 text-sm hover:text-primary">{s.done ? <LuCircleCheck className="text-emerald-500" /> : <LuCircle className="text-subtle" />}<span className={s.done ? 'line-through text-subtle' : 'text-fg'}>{s.label}</span></Link></li>
                ))}
              </ol>
            </div>
          )}
          <div className="card">
            <div className="flex items-center justify-between px-5 py-3.5 border-b border-line">
              <h2 className="font-semibold">Recent resumes</h2>
              <Link to="/resumes" className="text-sm link inline-flex items-center gap-1">All <LuArrowRight /></Link>
            </div>
            {resumes.loading && !resumes.data ? <div className="p-5 space-y-2"><Skeleton className="h-10" /><Skeleton className="h-10" /></div> : resumes.data?.length ? (
              <ul>
                {resumes.data.slice(0, 5).map((r) => (
                  <li key={r.id}><Link to={`/resume/${r.id}`} className="flex items-center gap-3 px-5 py-3 hover:bg-surface-2 border-b border-line last:border-0">
                    <span className="w-8 h-8 rounded-lg flex items-center justify-center text-white text-sm" style={{ background: r.accentColor || '#4f46e5' }}><LuFileText /></span>
                    <span className="flex-1 min-w-0"><span className="block text-sm font-medium truncate">{r.title}</span><span className="block text-xs text-muted">Edited {timeAgo(r.updatedAt)}</span></span>
                    {r.lastScore != null && <Badge tone={scoreTone(r.lastScore)}>{r.lastScore}</Badge>}
                  </Link></li>
                ))}
              </ul>
            ) : (
              <div className="p-6 text-center">
                <p className="text-sm text-muted mb-3">No resumes yet.</p>
                <div className="flex justify-center gap-2"><Link to="/resumes" className="btn-primary btn-sm"><LuPlus /> Create</Link><Link to="/resumes/import" className="btn-secondary btn-sm"><LuUpload /> Import</Link></div>
              </div>
            )}
          </div>
          <div className="card">
            <div className="flex items-center justify-between px-5 py-3.5 border-b border-line">
              <h2 className="font-semibold">Recent job matches</h2>
              <Link to="/jobs" className="text-sm link inline-flex items-center gap-1">Job matcher <LuArrowRight /></Link>
            </div>
            {matches.data?.length ? (
              <ul>{matches.data.map((m) => (
                <li key={m.id}><Link to={`/jobs?report=${m.id}`} className="flex items-center gap-3 px-5 py-3 hover:bg-surface-2 border-b border-line last:border-0">
                  <span className="flex-1 min-w-0"><span className="block text-sm font-medium truncate">{m.jobTitle}</span><span className="block text-xs text-muted truncate">{m.resumeTitle} · {timeAgo(m.createdAt)}</span></span>
                  <Badge tone={scoreTone(m.score)}>{m.score}%</Badge>
                </Link></li>
              ))}</ul>
            ) : <p className="p-6 text-sm text-muted text-center">Paste a job description to see how well a resume covers it.</p>}
          </div>
        </div>

        <div className="space-y-4">
          <div className="card">
            <div className="px-5 py-3.5 border-b border-line flex items-center justify-between"><h2 className="font-semibold">Upcoming</h2><Link to="/applications" className="text-sm link">Tracker</Link></div>
            {upcoming.data && (upcoming.data.interviews.length || upcoming.data.followUps.length) ? (
              <ul className="divide-y divide-line">
                {upcoming.data.interviews.map((i) => <li key={`i${i.id}`} className="px-5 py-3"><p className="text-sm font-medium">{i.company} <Badge tone="primary">Interview</Badge></p><p className="text-xs text-muted">{i.title} · {formatDateTime(i.at)}</p></li>)}
                {upcoming.data.followUps.map((f) => <li key={`f${f.id}`} className="px-5 py-3"><p className="text-sm font-medium">{f.company} <Badge tone={f.overdue ? 'warn' : 'neutral'}>{f.overdue ? 'Follow-up overdue' : 'Follow-up'}</Badge></p><p className="text-xs text-muted">{f.title} · {formatDateTime(f.at)}</p></li>)}
              </ul>
            ) : <p className="p-5 text-sm text-muted">No interviews or follow-ups in the next 14 days.</p>}
          </div>
          <div className="card p-5">
            <h2 className="font-semibold mb-3">Pipeline</h2>
            {a && a.totals.applications ? (
              <ul className="space-y-1.5">
                {Object.entries(a.applicationsByStatus).filter(([, n]) => n > 0).map(([s, n]) => <li key={s} className="flex justify-between text-sm"><span className="text-muted">{STATUS_LABEL[s]}</span><span className="tabular-nums font-medium">{n}</span></li>)}
              </ul>
            ) : <p className="text-sm text-muted">Applications you track will show up here.</p>}
          </div>
          <Link to="/assistant" className="card p-5 block hover:border-line-strong">
            <LuSparkles className="text-primary mb-2" />
            <p className="font-semibold text-sm">Writing assistant</p>
            <p className="text-xs text-muted mt-0.5">Turn rough notes into strong, factual bullet points.</p>
          </Link>
        </div>
      </div>
    </DashboardLayout>
  );
};

export default Dashboard;
