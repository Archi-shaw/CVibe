import React, { useEffect, useRef, useState } from 'react';
import { Link, useNavigate, useSearchParams } from 'react-router-dom';
import toast from 'react-hot-toast';
import { LuPlus, LuTarget, LuUpload, LuSparkles, LuTrash2, LuFileText, LuSearch, LuBriefcase, LuRefreshCw } from 'react-icons/lu';
import DashboardLayout from '../../components/layouts/DashboardLayout';
import useFetch from '../../hooks/useFetch';
import axiosInstance from '../../components/utils/axiosInstance';
import { API_PATHS } from '../../components/utils/apiPaths';
import { getErrorMessage, timeAgo, scoreTone } from '../../components/utils/helper';
import { PageHeader, Field, Select, Textarea, Spinner, Callout, Badge, EmptyState, Toggle, ConfirmDialog } from '../../components/ui';
import Modal from '../../components/Modal';
import MatchReport from './MatchReport';
import ApplicationForm from '../../components/Applications/ApplicationForm';
import { useUser } from '../../context/userContext';

const EMPTY_JOB = { title: '', company: '', location: '', url: '', text: '' };

function NewJobForm({ onCreated, aiConfigured }) {
  const [form, setForm] = useState(EMPTY_JOB);
  const [useAI, setUseAI] = useState(false);
  const [busy, setBusy] = useState(false);
  const [extracting, setExtracting] = useState(false);
  const [error, setError] = useState('');
  const fileRef = useRef(null);
  const set = (k) => (e) => setForm({ ...form, [k]: e.target.value });

  const uploadJd = async (file) => {
    if (!file) return;
    const fd = new FormData(); fd.append('file', file);
    setExtracting(true); setError('');
    try { const r = await axiosInstance.post(API_PATHS.JOBS.EXTRACT_TEXT, fd); setForm((f) => ({ ...f, text: r.data.data.text })); if (r.data.data.warnings?.length) toast(r.data.data.warnings.join(' '), { duration: 9000 }); } catch (err) { setError(getErrorMessage(err)); } finally { setExtracting(false); }
  };
  const submit = async (e) => {
    e.preventDefault(); setError(''); setBusy(true);
    try {
      const r = await axiosInstance.post(`${API_PATHS.JOBS.CREATE}${useAI ? '?ai=true' : ''}`, form);
      if (r.data.data.aiError) toast(r.data.data.aiError, { icon: '⚠️' });
      setForm(EMPTY_JOB);
      onCreated(r.data.data);
    } catch (err) { setError(getErrorMessage(err)); } finally { setBusy(false); }
  };
  return (
    <form onSubmit={submit} className="space-y-3">
      <div className="grid sm:grid-cols-2 gap-3">
        <Field label="Job title" required><input className="input" value={form.title} onChange={set('title')} placeholder="Senior Frontend Engineer" /></Field>
        <Field label="Company"><input className="input" value={form.company} onChange={set('company')} /></Field>
        <Field label="Location"><input className="input" value={form.location} onChange={set('location')} /></Field>
        <Field label="Posting URL"><input className="input" value={form.url} onChange={set('url')} placeholder="https://" /></Field>
      </div>
      <Field label="Job description" required hint={`${form.text.length.toLocaleString()} / 30,000 characters. Paste the full posting, including requirements.`}>
        <Textarea rows={10} value={form.text} onChange={set('text')} placeholder="Paste the job description here…" />
      </Field>
      <div className="flex flex-wrap items-center gap-2">
        <button type="button" className="btn-secondary btn-sm" onClick={() => fileRef.current?.click()} disabled={extracting}>{extracting ? <Spinner /> : <LuUpload />} Upload PDF / DOCX / TXT</button>
        <input ref={fileRef} type="file" className="hidden" accept=".pdf,.docx,.txt" onChange={(e) => { uploadJd(e.target.files?.[0]); e.target.value = ''; }} />
      </div>
      {aiConfigured && <Toggle checked={useAI} onChange={setUseAI} label="Enhance requirement extraction with AI" description="Merged with the built-in extractor. The match score is still computed deterministically." />}
      {error && <Callout tone="warn">{error}</Callout>}
      <button type="submit" className="btn-primary" disabled={busy || !form.title.trim() || form.text.trim().length < 50}>{busy && <Spinner />} Save job &amp; extract requirements</button>
    </form>
  );
}

const JobMatcher = () => {
  const [params, setParams] = useSearchParams();
  const navigate = useNavigate();
  const { aiConfigured } = useUser();
  const jobs = useFetch(API_PATHS.JOBS.LIST);
  const resumes = useFetch(API_PATHS.RESUME.GET_ALL);
  const [jobId, setJobId] = useState(params.get('job') || '');
  const [job, setJob] = useState(null);
  const [resumeId, setResumeId] = useState(params.get('resume') || '');
  const [versions, setVersions] = useState([]);
  const [versionId, setVersionId] = useState('');
  const [includeAI, setIncludeAI] = useState(false);
  const [result, setResult] = useState(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [newOpen, setNewOpen] = useState(false);
  const [trackOpen, setTrackOpen] = useState(false);
  const [q, setQ] = useState('');
  const [toDelete, setToDelete] = useState(null);

  useEffect(() => { if (!resumeId && resumes.data?.length) setResumeId(resumes.data[0].id); }, [resumes.data, resumeId]);
  useEffect(() => { if (!jobId && jobs.data?.length && !params.get('report')) setJobId(jobs.data[0].id); }, [jobs.data, jobId, params]);
  useEffect(() => {
    if (!jobId) { setJob(null); return; }
    axiosInstance.get(API_PATHS.JOBS.ONE(jobId)).then((r) => setJob(r.data.data)).catch(() => setJob(null));
  }, [jobId]);
  useEffect(() => {
    setVersionId('');
    if (!resumeId) return;
    axiosInstance.get(API_PATHS.RESUME.VERSIONS(resumeId)).then((r) => setVersions(r.data.data.filter((v) => !v.auto))).catch(() => setVersions([]));
  }, [resumeId]);
  // Open a saved report via ?report=
  useEffect(() => {
    const id = params.get('report');
    if (!id) return;
    axiosInstance.get(API_PATHS.ANALYSIS.ONE(id)).then((r) => {
      const a = r.data.data;
      setResult({ report: a.report, ai: a.ai, id: a.id });
      if (a.jobId) setJobId(String(a.jobId));
      setResumeId(String(a.resumeId));
    }).catch((err) => setError(getErrorMessage(err)));
  }, [params]);

  const run = async () => {
    setBusy(true); setError(''); setResult(null);
    try {
      const r = await axiosInstance.post(API_PATHS.ANALYSIS.MATCH, { resumeId, versionId: versionId || null, jobId, includeAI });
      setResult(r.data.data);
      setParams({ job: jobId, resume: resumeId });
      jobs.reload();
    } catch (err) { setError(getErrorMessage(err)); } finally { setBusy(false); }
  };

  const [reextracting, setReextracting] = useState(false);
  const reextract = async () => {
    setReextracting(true);
    try {
      const r = await axiosInstance.put(`${API_PATHS.JOBS.ONE(jobId)}?reextract=true${includeAI ? '&ai=true' : ''}`, {});
      setJob(r.data.data);
      if (r.data.data.aiError) toast(r.data.data.aiError, { icon: '⚠️' }); else toast.success('Requirements re-extracted');
    } catch (err) { toast.error(getErrorMessage(err)); } finally { setReextracting(false); }
  };

  const removeJob = async () => {
    try { await axiosInstance.delete(API_PATHS.JOBS.ONE(toDelete.id)); toast.success('Job deleted'); if (toDelete.id === jobId) { setJobId(''); setResult(null); } setToDelete(null); jobs.reload(); } catch (err) { toast.error(getErrorMessage(err)); }
  };

  const filtered = (jobs.data || []).filter((j) => !q || `${j.title} ${j.company}`.toLowerCase().includes(q.toLowerCase()));
  const req = job?.requirements;

  return (
    <DashboardLayout wide>
      <PageHeader title="Job Matcher" description="Paste a real job description, pick a resume, and get an explainable compatibility report with matched and missing requirements."
        actions={<button type="button" className="btn-primary" onClick={() => setNewOpen(true)}><LuPlus /> Add job description</button>} />

      {jobs.data && !jobs.data.length ? (
        <div className="max-w-3xl card p-5">
          <h2 className="font-semibold mb-1">Add your first job description</h2>
          <p className="text-sm text-muted mb-4">We'll extract required and preferred skills, experience, education and keywords — then compare them with your resume.</p>
          <NewJobForm aiConfigured={aiConfigured} onCreated={(j) => { jobs.reload(); setJobId(j.id); toast.success('Job saved'); }} />
        </div>
      ) : (
        <div className="grid lg:grid-cols-[280px_minmax(0,1fr)] gap-6 items-start">
          <aside className="card p-3 lg:sticky lg:top-20">
            <div className="relative mb-2"><LuSearch className="absolute left-2.5 top-1/2 -translate-y-1/2 text-subtle" /><input className="input pl-8 py-1.5" placeholder="Search saved jobs" value={q} onChange={(e) => setQ(e.target.value)} /></div>
            <ul className="space-y-0.5 max-h-[60vh] overflow-y-auto custom-scrollbar">
              {filtered.map((j) => (
                <li key={j.id} className="group flex items-center">
                  <button type="button" onClick={() => { setJobId(j.id); setResult(null); }} className={`flex-1 min-w-0 text-left rounded-md px-2.5 py-2 ${j.id === jobId ? 'bg-primary/10' : 'hover:bg-surface-2'}`}>
                    <span className="block text-sm font-medium truncate">{j.title}</span>
                    <span className="flex items-center gap-1.5 text-[11px] text-subtle">{j.company || 'Company not set'} · {timeAgo(j.createdAt)}{j.lastMatch && <Badge tone={scoreTone(j.lastMatch.score)}>{j.lastMatch.score}%</Badge>}</span>
                  </button>
                  <button type="button" className="btn-ghost p-1 opacity-0 group-hover:opacity-100 focus:opacity-100" aria-label={`Delete ${j.title}`} onClick={() => setToDelete(j)}><LuTrash2 size={14} /></button>
                </li>
              ))}
              {!filtered.length && <li className="text-sm text-muted px-2 py-3">No matching jobs.</li>}
            </ul>
          </aside>

          <div className="space-y-4 min-w-0">
            {job && (
              <div className="card p-5 space-y-4">
                <div className="flex flex-wrap items-start justify-between gap-2">
                  <div>
                    <h2 className="font-semibold text-lg">{job.title}</h2>
                    <p className="text-sm text-muted">{[job.company, job.location, job.category].filter(Boolean).join(' · ')}</p>
                  </div>
                  <div className="flex items-center gap-2">
                    {req && <Badge tone={req.method === 'heuristic' ? 'neutral' : 'primary'}>{req.method === 'heuristic' ? 'Built-in extraction' : 'Built-in + AI extraction'}</Badge>}
                    <button type="button" className="btn-ghost btn-sm" onClick={reextract} disabled={reextracting} title="Run requirement extraction again">{reextracting ? <Spinner /> : <LuRefreshCw />} Re-extract</button>
                  </div>
                </div>
                {req && (
                  <div className="grid sm:grid-cols-2 gap-3 text-sm">
                    <div><p className="label">Required skills</p><div className="flex flex-wrap gap-1">{req.requiredSkills.length ? req.requiredSkills.map((s) => <Badge key={s}>{s}</Badge>) : <span className="text-muted">None detected</span>}</div></div>
                    <div><p className="label">Preferred skills</p><div className="flex flex-wrap gap-1">{req.preferredSkills.length ? req.preferredSkills.map((s) => <Badge key={s}>{s}</Badge>) : <span className="text-muted">None detected</span>}</div></div>
                    <div><p className="label">Experience</p><p>{req.experienceYears ? `${req.experienceYears}+ years` : 'Not stated'}</p></div>
                    <div><p className="label">Education</p><p>{req.education?.label ? `${req.education.label}${req.education.fields?.length ? ` (${req.education.fields.join(', ')})` : ''}` : 'Not stated'}</p></div>
                  </div>
                )}
                <details className="text-sm"><summary className="cursor-pointer text-muted">View full job description</summary><pre className="whitespace-pre-wrap font-sans text-sm mt-2 max-h-72 overflow-auto custom-scrollbar">{job.text}</pre></details>
                <div className="border-t border-line pt-4 grid sm:grid-cols-[1fr_1fr_auto] gap-3 items-end">
                  <Field label="Resume">{resumes.data?.length ? <Select value={resumeId} onChange={(e) => setResumeId(e.target.value)}>{resumes.data.map((r) => <option key={r.id} value={r.id}>{r.title}</option>)}</Select> : <Link to="/resumes" className="btn-secondary w-full"><LuFileText /> Create a resume</Link>}</Field>
                  <Field label="Version"><Select value={versionId} onChange={(e) => setVersionId(e.target.value)} disabled={!versions.length}><option value="">Current draft</option>{versions.map((v) => <option key={v.id} value={v.id}>{v.name}</option>)}</Select></Field>
                  <button type="button" className="btn-primary" onClick={run} disabled={busy || !resumeId}>{busy ? <Spinner /> : <LuTarget />} Run match</button>
                </div>
                {aiConfigured
                  ? <Toggle checked={includeAI} onChange={setIncludeAI} label={<span className="inline-flex items-center gap-1.5"><LuSparkles className="text-primary" /> Add AI tailoring suggestions</span>} description="Suggests factual rewordings of your existing bullets and a tailored summary." />
                  : <p className="text-xs text-muted">AI tailoring suggestions are unavailable (no provider configured). The match analysis is fully functional.</p>}
              </div>
            )}
            {error && <Callout tone="warn">{error}</Callout>}
            {busy && <div className="card p-10 flex justify-center gap-2 text-muted"><Spinner /> Comparing resume with job{includeAI ? ' (AI suggestions can take ~30s)' : ''}…</div>}
            {result && <MatchReport report={result.report} ai={result.ai} aiError={result.aiError} resumeId={resumeId} onTrack={() => setTrackOpen(true)} />}
            {!job && !result && jobs.data?.length > 0 && <EmptyState icon={<LuBriefcase />} title="Select a job" description="Pick a saved job description on the left." />}
          </div>
        </div>
      )}

      <Modal isOpen={newOpen} onClose={() => setNewOpen(false)} title="Add job description" size="xl">
        <NewJobForm aiConfigured={aiConfigured} onCreated={(j) => { setNewOpen(false); jobs.reload(); setJobId(j.id); setResult(null); toast.success('Job saved'); }} />
      </Modal>
      <Modal isOpen={trackOpen} onClose={() => setTrackOpen(false)} title="Track this application" size="xl">
        {trackOpen && <ApplicationForm initial={{ company: job?.company || '', title: job?.title || '', location: job?.location || '', jobUrl: job?.url || '', jobDescriptionId: job?.id || '', resumeId, resumeVersionId: versionId, status: 'saved' }}
          onCancel={() => setTrackOpen(false)} onSaved={() => { setTrackOpen(false); navigate('/applications'); }} />}
      </Modal>
      <ConfirmDialog open={Boolean(toDelete)} danger title="Delete job description?" confirmText="Delete" onCancel={() => setToDelete(null)} onConfirm={removeJob}
        message="The job description is deleted. Saved match reports are kept." />
    </DashboardLayout>
  );
};

export default JobMatcher;
