import React from 'react';
import { Link } from 'react-router-dom';
import { LuChartLine } from 'react-icons/lu';
import DashboardLayout from '../../components/layouts/DashboardLayout';
import useFetch from '../../hooks/useFetch';
import { API_PATHS } from '../../components/utils/apiPaths';
import { formatDate } from '../../components/utils/helper';
import { PageHeader, PageLoader, ErrorState, EmptyState, Callout } from '../../components/ui';
import { ChartCard, ColumnChart, BarList, LineChart, LegendItem, DataTable } from '../../components/Charts';

const STATUS_LABEL = { saved: 'Saved', applied: 'Applied', assessment: 'Assessment', interview: 'Interview', shortlisted: 'Shortlisted', offer: 'Offer', rejected: 'Rejected', withdrawn: 'Withdrawn' };
const pct = (v) => (v == null ? '—' : `${v}%`);
const weekLabel = (w) => new Date(`${w}T00:00:00Z`).toLocaleDateString(undefined, { month: 'short', day: 'numeric' });

const Analytics = () => {
  const { data: a, loading, error, reload } = useFetch(API_PATHS.ANALYTICS);
  if (error) return <DashboardLayout><ErrorState message={error} onRetry={reload} /></DashboardLayout>;
  if (loading || !a) return <DashboardLayout><PageLoader /></DashboardLayout>;

  const isEmpty = !a.totals.resumes && !a.totals.applications && !a.totals.matchReports;
  const statusItems = Object.entries(a.applicationsByStatus).map(([k, v]) => ({ label: STATUS_LABEL[k], value: v }));
  const hasActivity = a.activity.some((w) => w.applications || w.analyses);

  return (
    <DashboardLayout>
      <PageHeader title="Career Analytics" description="Computed only from records you've saved in CVibe — no estimates or sample data." />
      {isEmpty ? (
        <EmptyState icon={<LuChartLine />} title="Nothing to analyze yet" description="Create a resume, run a job match and track a few applications — your analytics will build up automatically."
          action={<div className="flex gap-2"><Link to="/resumes" className="btn-primary">Create resume</Link><Link to="/applications" className="btn-secondary">Track application</Link></div>} />
      ) : (
        <div className="space-y-4">
          <div className="grid grid-cols-2 lg:grid-cols-6 gap-3">
            {[['Resumes', a.totals.resumes], ['Saved versions', a.totals.versions], ['Applications', a.totals.applications], ['Response rate', pct(a.funnel.responseRate)], ['Interview rate', pct(a.funnel.interviewRate)], ['Offer rate', pct(a.funnel.offerRate)]].map(([l, v]) => (
              <div key={l} className="card px-4 py-3"><p className="text-xs text-muted">{l}</p><p className="text-xl font-display font-bold tabular-nums">{v}</p></div>
            ))}
          </div>
          {a.funnel.submitted > 0 && a.funnel.submitted < 10 && <Callout>Rates are based on {a.funnel.submitted} submitted application{a.funnel.submitted === 1 ? '' : 's'}. Small samples swing a lot — treat them as rough indicators.</Callout>}

          <ChartCard title="Activity over the last 12 weeks" description="Applications submitted and analyses run, per week."
            empty={!hasActivity && 'No activity in the last 12 weeks.'}
            legend={<><LegendItem color="var(--series-1)" label="Applications" /><LegendItem color="var(--series-2)" label="Analyses" /></>}
            table={<DataTable columns={['Week of', 'Applications', 'Analyses']} rows={a.activity.map((w) => [weekLabel(w.week), w.applications, w.analyses])} />}>
            <ColumnChart data={a.activity.map((w) => ({ label: w.week, applications: w.applications, analyses: w.analyses }))} formatLabel={weekLabel}
              series={[{ key: 'applications', label: 'Applications', color: 'var(--series-1)' }, { key: 'analyses', label: 'Analyses', color: 'var(--series-2)' }]} />
          </ChartCard>

          <div className="grid lg:grid-cols-2 gap-4">
            <ChartCard title="Applications by status" empty={!a.totals.applications && 'No applications tracked yet.'} table={<DataTable columns={['Status', 'Count']} rows={statusItems.map((s) => [s.label, s.value])} />}>
              <BarList items={statusItems} />
            </ChartCard>
            <ChartCard title="Job categories" description="Classified from the job titles you applied to." empty={!a.jobCategories.length && 'No applications tracked yet.'} table={<DataTable columns={['Category', 'Applications']} rows={a.jobCategories.map((c) => [c.name, c.count])} />}>
              <BarList items={a.jobCategories.map((c) => ({ label: c.name, value: c.count }))} />
            </ChartCard>
            <ChartCard title="Most frequently matched skills" description="Across your saved job match reports." empty={!a.topMatchedSkills.length && 'Run job matches to see which of your skills employers ask for most.'} table={<DataTable columns={['Skill', 'Matches']} rows={a.topMatchedSkills.map((s) => [s.name, s.count])} />}>
              <BarList items={a.topMatchedSkills.map((s) => ({ label: s.name, value: s.count }))} />
            </ChartCard>
            <ChartCard title="Missing skill trends" description="Skills job postings asked for that your resume didn't show." empty={!a.topMissingSkills.length && 'No skill gaps recorded yet.'} table={<DataTable columns={['Skill', 'Times missing']} rows={a.topMissingSkills.map((s) => [s.name, s.count])} />}>
              <BarList items={a.topMissingSkills.map((s) => ({ label: s.name, value: s.count }))} color="var(--series-2)" />
            </ChartCard>
          </div>

          <ChartCard title="Resume quality over time" description="Scores from saved Resume Analyzer reports." empty={!a.resumeScoreHistory.length && 'Analyze a resume to start tracking its quality score.'}
            table={<DataTable columns={['Date', 'Resume', 'Score']} rows={a.resumeScoreHistory.map((p) => [formatDate(p.at), p.resume, p.score])} />}>
            <LineChart points={a.resumeScoreHistory.map((p) => ({ x: p.at, y: p.score, note: p.resume }))} formatX={(x) => formatDate(x, { month: 'short', day: 'numeric' })} label="Quality score" />
          </ChartCard>

          <div className="card p-5">
            <h3 className="text-sm font-semibold">Resume A/B comparison</h3>
            <p className="text-xs text-muted mt-0.5 mb-3">Outcomes grouped by the resume version linked to each application. Based only on outcomes you recorded; not statistically validated.</p>
            {a.resumeComparison.length ? (
              <div className="overflow-x-auto custom-scrollbar">
                <table className="w-full text-sm">
                  <thead><tr className="text-left text-xs text-muted border-b border-line">{['Resume / version', 'Sent', 'Responses', 'Interviews', 'Offers', 'Response rate', 'Interview rate'].map((h) => <th key={h} className="py-2 pr-4 font-medium">{h}</th>)}</tr></thead>
                  <tbody>{a.resumeComparison.map((r) => (
                    <tr key={r.key} className="border-b border-line last:border-0">
                      <td className="py-2 pr-4"><p className="font-medium">{r.label}</p>{r.sampleNote && <p className="text-[11px] text-subtle">{r.sampleNote}</p>}</td>
                      {[r.submitted, r.responses, r.interviews, r.offers, pct(r.responseRate), pct(r.interviewRate)].map((v, i) => <td key={i} className="py-2 pr-4 tabular-nums">{v}</td>)}
                    </tr>
                  ))}</tbody>
                </table>
              </div>
            ) : <p className="text-sm text-muted">Link a resume (ideally a saved version) when tracking applications to compare which performs better.</p>}
          </div>
        </div>
      )}
    </DashboardLayout>
  );
};

export default Analytics;
