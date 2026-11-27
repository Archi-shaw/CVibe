import React, { useEffect, useRef, useState } from 'react';
import { useNavigate, useParams, Link } from 'react-router-dom';
import toast from 'react-hot-toast';
import { useReactToPrint } from 'react-to-print';
import { LuPlus, LuMail, LuSparkles, LuDownload, LuFileDown, LuCopy, LuTrash2, LuArrowLeft, LuRefreshCw, LuCheck } from 'react-icons/lu';
import DashboardLayout from '../../components/layouts/DashboardLayout';
import useFetch from '../../hooks/useFetch';
import axiosInstance from '../../components/utils/axiosInstance';
import { API_PATHS } from '../../components/utils/apiPaths';
import { getErrorMessage, timeAgo, downloadText } from '../../components/utils/helper';
import { PageHeader, EmptyState, Field, Select, Textarea, Spinner, Callout, AINotConfigured, ConfirmDialog, UnverifiedNumbers, Badge } from '../../components/ui';
import { useUser } from '../../context/userContext';

const TONES = [['professional', 'Professional'], ['formal', 'Formal'], ['confident', 'Confident'], ['enthusiastic', 'Enthusiastic'], ['concise', 'Concise']];

function LetterList() {
  const { data, loading } = useFetch(API_PATHS.COVER_LETTERS.LIST);
  const navigate = useNavigate();
  const create = async () => {
    try { const r = await axiosInstance.post(API_PATHS.COVER_LETTERS.LIST, { title: 'Untitled cover letter' }); navigate(`/cover-letters/${r.data.data.id}`); } catch (err) { toast.error(getErrorMessage(err)); }
  };
  return (
    <DashboardLayout>
      <PageHeader title="Cover Letters" description="Generate personalized drafts from your real resume and the target job, then edit and export." actions={<button type="button" className="btn-primary" onClick={create}><LuPlus /> New cover letter</button>} />
      {!loading && !data?.length && <EmptyState icon={<LuMail />} title="No cover letters yet" description="Create one, pick a resume and a saved job, and generate a draft you can edit." action={<button type="button" className="btn-primary" onClick={create}><LuPlus /> New cover letter</button>} />}
      {data?.length > 0 && (
        <div className="grid sm:grid-cols-2 lg:grid-cols-3 gap-4">
          {data.map((c) => (
            <Link key={c.id} to={`/cover-letters/${c.id}`} className="card p-4 hover:border-line-strong">
              <div className="flex items-center justify-between gap-2"><h3 className="font-semibold truncate">{c.title}</h3>{c.generated && <Badge tone="primary">AI draft</Badge>}</div>
              <p className="text-xs text-muted">{[c.position, c.company].filter(Boolean).join(' at ') || 'No position set'} · {timeAgo(c.updatedAt)}</p>
              <p className="text-sm text-muted mt-2 line-clamp-3">{c.preview || 'Empty draft'}</p>
            </Link>
          ))}
        </div>
      )}
    </DashboardLayout>
  );
}

function LetterEditor({ id }) {
  const navigate = useNavigate();
  const { aiConfigured } = useUser();
  const resumes = useFetch(API_PATHS.RESUME.GET_ALL);
  const jobs = useFetch(API_PATHS.JOBS.LIST);
  const [letter, setLetter] = useState(null);
  const [saveState, setSaveState] = useState('saved');
  const [gen, setGen] = useState(null);
  const [error, setError] = useState('');
  const [warn, setWarn] = useState({ numbers: [], skills: [] });
  const [confirmDel, setConfirmDel] = useState(false);
  const lastSaved = useRef('');
  const printRef = useRef(null);
  const print = useReactToPrint({ contentRef: printRef, documentTitle: letter?.title || 'cover-letter', pageStyle: '@page { size: A4; margin: 22mm 20mm; } body { margin: 0; }' });

  useEffect(() => {
    axiosInstance.get(API_PATHS.COVER_LETTERS.ONE(id)).then((r) => { lastSaved.current = JSON.stringify(r.data.data); setLetter(r.data.data); }).catch((err) => setError(getErrorMessage(err)));
  }, [id]);

  // Autosave
  useEffect(() => {
    if (!letter) return undefined;
    const body = { title: letter.title, resumeId: letter.resumeId || null, jobDescriptionId: letter.jobDescriptionId || null, company: letter.company, position: letter.position, tone: letter.tone, content: letter.content, generated: letter.generated };
    const json = JSON.stringify({ ...JSON.parse(lastSaved.current || '{}'), ...body });
    if (json === lastSaved.current) return undefined;
    setSaveState('dirty');
    const t = setTimeout(async () => {
      setSaveState('saving');
      try { const r = await axiosInstance.put(API_PATHS.COVER_LETTERS.ONE(id), body); lastSaved.current = JSON.stringify(r.data.data); setSaveState('saved'); } catch (err) { setSaveState('error'); toast.error(getErrorMessage(err)); }
    }, 900);
    return () => clearTimeout(t);
  }, [letter, id]);

  useEffect(() => { if (letter && !letter.resumeId && resumes.data?.length) setLetter((l) => ({ ...l, resumeId: resumes.data[0].id })); }, [resumes.data, letter]);

  const set = (k) => (e) => setLetter((l) => ({ ...l, [k]: e.target.value }));
  const pickJob = (jid) => {
    const j = jobs.data?.find((x) => x.id === jid);
    setLetter((l) => ({ ...l, jobDescriptionId: jid || null, company: j ? j.company || l.company : l.company, position: j ? j.title : l.position, title: j && l.title === 'Untitled cover letter' ? `${j.company ? `${j.company} — ` : ''}${j.title}` : l.title }));
  };

  const generate = async (section) => {
    if (!letter.resumeId) { setError('Choose a resume first.'); return; }
    setGen(section || 'full'); setError('');
    try {
      const r = await axiosInstance.post(API_PATHS.AI.COVER_LETTER, { resumeId: letter.resumeId, jobId: letter.jobDescriptionId || null, company: letter.company, position: letter.position, tone: letter.tone, ...(section ? { section, existing: letter.content } : {}) });
      setLetter((l) => ({ ...l, content: r.data.data.text, generated: true }));
      setWarn({ numbers: r.data.data.unverifiedNumbers || [], skills: r.data.data.unverifiedSkills || [] });
    } catch (err) { setError(getErrorMessage(err)); } finally { setGen(null); }
  };
  const newVariant = async () => {
    try {
      const r = await axiosInstance.post(API_PATHS.COVER_LETTERS.DUPLICATE(id));
      toast.success('Copy created — generate a different tone or angle there');
      navigate(`/cover-letters/${r.data.data.id}`);
    } catch (err) { toast.error(getErrorMessage(err)); }
  };
  const remove = async () => { await axiosInstance.delete(API_PATHS.COVER_LETTERS.ONE(id)); toast.success('Deleted'); navigate('/cover-letters'); };

  if (error && !letter) return <DashboardLayout><Callout tone="warn">{error}</Callout></DashboardLayout>;
  if (!letter) return <DashboardLayout><div className="py-20 flex justify-center"><Spinner /></div></DashboardLayout>;

  return (
    <DashboardLayout wide>
      <Link to="/cover-letters" className="text-sm link inline-flex items-center gap-1 mb-3"><LuArrowLeft /> All cover letters</Link>
      <div className="grid lg:grid-cols-[340px_minmax(0,1fr)] gap-6 items-start">
        <div className="card p-4 space-y-3 lg:sticky lg:top-20">
          <Field label="Title"><input className="input" value={letter.title} onChange={set('title')} /></Field>
          <Field label="Resume" required>{resumes.data?.length ? <Select value={letter.resumeId || ''} onChange={set('resumeId')}>{resumes.data.map((r) => <option key={r.id} value={r.id}>{r.title}</option>)}</Select> : <Link to="/resumes" className="btn-secondary w-full">Create a resume first</Link>}</Field>
          <Field label="Saved job (recommended)"><Select value={letter.jobDescriptionId || ''} onChange={(e) => pickJob(e.target.value)}><option value="">None</option>{jobs.data?.map((j) => <option key={j.id} value={j.id}>{j.title}{j.company ? ` — ${j.company}` : ''}</option>)}</Select></Field>
          <div className="grid grid-cols-2 gap-2">
            <Field label="Company"><input className="input" value={letter.company} onChange={set('company')} /></Field>
            <Field label="Position"><input className="input" value={letter.position} onChange={set('position')} /></Field>
          </div>
          <Field label="Tone"><Select value={letter.tone} onChange={set('tone')}>{TONES.map(([v, l]) => <option key={v} value={v}>{l}</option>)}</Select></Field>
          {aiConfigured ? (
            <div className="space-y-2 pt-1">
              <button type="button" className="btn-primary w-full" disabled={Boolean(gen)} onClick={() => generate()}>{gen === 'full' ? <Spinner /> : <LuSparkles />} {letter.content ? 'Regenerate letter' : 'Generate letter'}</button>
              {letter.content && (
                <div className="grid grid-cols-3 gap-1.5">
                  {['opening', 'body', 'closing'].map((s) => <button key={s} type="button" className="btn-secondary btn-sm" disabled={Boolean(gen)} onClick={() => generate(s)}>{gen === s ? <Spinner /> : <LuRefreshCw />} {s}</button>)}
                </div>
              )}
              <p className="text-[11px] text-subtle">Uses only your resume and the job description. Review before sending.</p>
            </div>
          ) : <AINotConfigured feature="Cover letter generation" />}
          {error && <Callout tone="warn">{error}</Callout>}
        </div>

        <div className="space-y-3 min-w-0">
          <div className="flex flex-wrap items-center gap-2 justify-between">
            <span className="text-xs text-muted flex items-center gap-1.5">{saveState === 'saving' ? <><Spinner /> Saving…</> : saveState === 'dirty' ? 'Unsaved changes' : saveState === 'error' ? 'Save failed' : <><LuCheck className="text-emerald-500" /> Saved</>}</span>
            <div className="flex flex-wrap gap-2">
              <button type="button" className="btn-secondary btn-sm" onClick={newVariant}><LuCopy /> New version</button>
              <button type="button" className="btn-secondary btn-sm" disabled={!letter.content} onClick={() => downloadText(`${letter.title}.txt`, letter.content)}><LuFileDown /> .txt</button>
              <button type="button" className="btn-primary btn-sm" disabled={!letter.content} onClick={print}><LuDownload /> Export PDF</button>
              <button type="button" className="btn-ghost btn-sm hover:text-red-600" onClick={() => setConfirmDel(true)} aria-label="Delete"><LuTrash2 /></button>
            </div>
          </div>
          <UnverifiedNumbers numbers={warn.numbers} skills={warn.skills} />
          <Textarea rows={24} value={letter.content} onChange={set('content')} className="font-serif text-[15px] leading-7 p-5 min-h-[60vh]" placeholder={aiConfigured ? 'Generate a draft, or write your own…' : 'Write your cover letter…'} aria-label="Cover letter text" />
          <div className="hidden">
            <div ref={printRef} style={{ fontFamily: 'Georgia, "Times New Roman", serif', fontSize: '11.5pt', lineHeight: 1.6, color: '#111', whiteSpace: 'pre-wrap' }}>{letter.content}</div>
          </div>
        </div>
      </div>
      <ConfirmDialog open={confirmDel} danger title="Delete cover letter?" confirmText="Delete" onCancel={() => setConfirmDel(false)} onConfirm={remove} message="This cannot be undone." />
    </DashboardLayout>
  );
}

const CoverLetters = () => {
  const { id } = useParams();
  return id ? <LetterEditor key={id} id={id} /> : <LetterList />;
};

export default CoverLetters;
