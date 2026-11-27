import React, { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import toast from 'react-hot-toast';
import { LuSplit, LuLink } from 'react-icons/lu';
import DashboardLayout from '../../components/layouts/DashboardLayout';
import useFetch from '../../hooks/useFetch';
import axiosInstance from '../../components/utils/axiosInstance';
import { API_PATHS } from '../../components/utils/apiPaths';
import { getErrorMessage, formatDate } from '../../components/utils/helper';
import { PageHeader, EmptyState, Field, Select, Callout, Badge, Skeleton } from '../../components/ui';
import { ChartCard, ColumnChart, DataTable, LegendItem } from '../../components/Charts';
import { STATUSES } from '../../components/Applications/statuses';

const LABEL = Object.fromEntries(STATUSES);
const METRICS = [['submitted', 'Submitted'], ['responses', 'Responses'], ['callbacks', 'Callbacks'], ['interviews', 'Interviews'], ['shortlisted', 'Shortlisted'], ['offers', 'Offers']];
const RATES = [['response', 'Response rate'], ['callback', 'Callback rate'], ['interview', 'Interview rate'], ['offer', 'Offer rate']];
const pct = (x) => (x == null ? '—' : `${Math.round(x * 100)}%`);
const range = (r) => (r.low == null ? '' : `${Math.round(r.low * 100)}–${Math.round(r.high * 100)}%`);
const VERDICT = { 'insufficient-data': ['warn', 'Not enough data'], 'no-clear-difference': ['info', 'No clear difference'], difference: ['info', 'Difference found'] };

function VersionCol({ side, tone }) {
  return (
    <div className="card p-4 space-y-2">
      <div className="flex items-center gap-2"><span className="w-3 h-3 rounded-sm" style={{ background: tone }} /><p className="font-semibold truncate">{side.version.name}</p></div>
      <p className="text-xs text-muted">{side.version.resumeTitle} · saved {formatDate(side.version.createdAt)} · {side.counts.linked} linked application{side.counts.linked === 1 ? '' : 's'}</p>
      {side.applications.length ? (
        <ul className="text-sm divide-y divide-line">{side.applications.map((a) => <li key={a.id} className="py-1.5 flex justify-between gap-2"><span className="truncate">{a.company} · {a.title}</span><Badge>{LABEL[a.status]}</Badge></li>)}</ul>
      ) : <p className="text-sm text-muted">No applications linked yet.</p>}
    </div>
  );
}

const ABTesting = () => {
  const versions = useFetch(API_PATHS.AB.VERSIONS);
  const [a, setA] = useState('');
  const [b, setB] = useState('');
  const cmp = useFetch(a && b && a !== b ? API_PATHS.AB.COMPARE(a, b) : null);
  const list = versions.data || [];
  useEffect(() => {
    const l = versions.data || [];
    if (l.length >= 2 && !a && !b) { setA(l[1].id); setB(l[0].id); }
  }, [versions.data, a, b]);

  const link = async (app, versionId) => {
    const v = list.find((x) => x.id === versionId);
    try {
      await axiosInstance.patch(API_PATHS.APPLICATIONS.ONE(app.id), { resumeId: v.resumeId, resumeVersionId: versionId });
      toast.success(`Linked ${app.company} to “${v.name}”`); cmp.reload(); versions.reload();
    } catch (err) { toast.error(getErrorMessage(err)); }
  };

  const d = cmp.data;
  const options = list.map((v) => <option key={v.id} value={v.id}>{v.name} · {v.resumeTitle} ({v.submitted} submitted){v.auto ? ' · auto-backup' : ''}</option>);
  return (
    <DashboardLayout wide>
      <PageHeader title="Resume A/B testing" description="Compare two resume versions on the outcomes you recorded for the applications you sent with each." />
      {versions.data && list.length < 2 ? (
        <EmptyState icon={<LuSplit />} title="You need two saved versions" description="Save versions of a resume (for example before and after tailoring), send applications with each, and record what happens in the tracker." action={<Link to="/resumes" className="btn-primary">Go to resumes</Link>} />
      ) : (
        <div className="space-y-4">
          <div className="card p-4 grid sm:grid-cols-2 gap-3">
            <Field label="Version A"><Select value={a} onChange={(e) => setA(e.target.value)} aria-label="Version A">{options}</Select></Field>
            <Field label="Version B"><Select value={b} onChange={(e) => setB(e.target.value)} aria-label="Version B">{options}</Select></Field>
            {a && a === b && <p className="text-sm text-amber-600 sm:col-span-2">Pick two different versions.</p>}
          </div>
          {cmp.error && <Callout tone="warn">{cmp.error}</Callout>}
          {cmp.loading && !d && <Skeleton className="h-48" />}
          {d && (
            <>
              <Callout tone={VERDICT[d.test.verdict][0]} title={VERDICT[d.test.verdict][1]}>
                {d.test.message}
                <span className="block text-xs mt-1 opacity-80">Method: {d.test.metric}, compared with {d.test.method}; at least {d.test.minSample} submitted applications per version are required before a comparison is made.</span>
              </Callout>
              <div className="card overflow-x-auto custom-scrollbar">
                <table className="w-full text-sm">
                  <thead><tr className="text-left text-xs text-muted border-b border-line"><th className="px-4 py-2.5 font-medium">Outcome</th><th className="px-4 py-2.5 font-medium">A · {d.a.version.name}</th><th className="px-4 py-2.5 font-medium">B · {d.b.version.name}</th></tr></thead>
                  <tbody>
                    {METRICS.map(([k, l]) => <tr key={k} className="border-b border-line"><td className="px-4 py-2 text-muted">{l}</td><td className="px-4 py-2 tabular-nums">{d.a.counts[k]}</td><td className="px-4 py-2 tabular-nums">{d.b.counts[k]}</td></tr>)}
                    {RATES.map(([k, l]) => <tr key={k} className="border-b border-line last:border-0"><td className="px-4 py-2 text-muted">{l}</td><td className="px-4 py-2 tabular-nums">{pct(d.a.rates[k].value)} <span className="text-xs text-subtle">{range(d.a.rates[k])}</span></td><td className="px-4 py-2 tabular-nums">{pct(d.b.rates[k].value)} <span className="text-xs text-subtle">{range(d.b.rates[k])}</span></td></tr>)}
                  </tbody>
                </table>
                <p className="text-xs text-muted px-4 py-2 border-t border-line">Rates are per submitted application. The small numbers show a 95% range (Wilson interval): with few applications the true rate could be anywhere in it. Responses include rejections; callbacks are assessments, interviews or later stages.</p>
              </div>
              <ChartCard title="Outcome rates" description="Per submitted application." legend={<><LegendItem color="var(--series-1)" label={`A · ${d.a.version.name}`} /><LegendItem color="var(--series-2)" label={`B · ${d.b.version.name}`} /></>}
                empty={!d.a.counts.submitted && !d.b.counts.submitted && 'No submitted applications yet for either version.'}
                table={<DataTable columns={['Rate', 'A', 'B']} rows={RATES.map(([k, l]) => [l, pct(d.a.rates[k].value), pct(d.b.rates[k].value)])} />}>
                <ColumnChart data={RATES.map(([k, l]) => ({ label: l.replace(' rate', ''), a: Math.round((d.a.rates[k].value || 0) * 100), b: Math.round((d.b.rates[k].value || 0) * 100) }))} series={[{ key: 'a', label: 'A (%)', color: 'var(--series-1)' }, { key: 'b', label: 'B (%)', color: 'var(--series-2)' }]} />
              </ChartCard>
              <div className="grid md:grid-cols-2 gap-4">
                <VersionCol side={d.a} tone="var(--series-1)" />
                <VersionCol side={d.b} tone="var(--series-2)" />
              </div>
              {d.unlinked.length > 0 && (
                <div className="card p-4">
                  <h3 className="font-semibold flex items-center gap-2 mb-1"><LuLink /> Applications not linked to a version</h3>
                  <p className="text-xs text-muted mb-2">Link each one to the version you actually sent, so its outcome counts toward the right side.</p>
                  <ul className="divide-y divide-line">{d.unlinked.map((x) => (
                    <li key={x.id} className="py-2 flex flex-wrap items-center gap-2 justify-between text-sm">
                      <span>{x.company} · {x.title} <Badge>{LABEL[x.status]}</Badge></span>
                      <span className="flex gap-1.5"><button type="button" className="btn-secondary btn-sm" onClick={() => link(x, a)}>Sent with A</button><button type="button" className="btn-secondary btn-sm" onClick={() => link(x, b)}>Sent with B</button></span>
                    </li>
                  ))}</ul>
                </div>
              )}
            </>
          )}
        </div>
      )}
    </DashboardLayout>
  );
};

export default ABTesting;
