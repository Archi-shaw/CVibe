import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { useNavigate, useParams, Link } from 'react-router-dom';
import toast from 'react-hot-toast';
import { LuArrowLeft, LuDownload, LuSave, LuTrash2, LuCopy, LuHistory, LuGauge, LuTarget, LuCloud, LuCloudOff, LuCheck, LuPlus, LuRotateCcw, LuPrinter, LuEye } from 'react-icons/lu';
import DashboardLayout from '../../components/layouts/DashboardLayout';
import TitleInput from '../../components/Inputs/TitleInput';
import axiosInstance from '../../components/utils/axiosInstance';
import { API_PATHS } from '../../components/utils/apiPaths';
import { getErrorMessage, timeAgo } from '../../components/utils/helper';
import RenderResume from '../../components/ResumeTemplates/RenderResume';
import usePrintResume from '../../components/ResumeTemplates/usePrintResume';
import Tabs from '../../components/Tabs';
import Modal from '../../components/Modal';
import { PageLoader, ErrorState, Callout, ConfirmDialog, Field, Select, Spinner } from '../../components/ui';
import ProfileInfoForm from './Forms/ProfileInfoForm';
import SectionForm from './Forms/SectionForm';
import ThemeSelector from './ThemeSelector';
import WritingInsights from './WritingInsights';
import BulletGenerator from '../../components/AI/BulletGenerator';
import ExperienceFraming from '../../components/AI/ExperienceFraming';
import SummaryGenerator from '../../components/AI/SummaryGenerator';
import RewriteAssistant from '../../components/AI/RewriteAssistant';
import { SECTION_TYPES, SECTION_TYPE_KEYS, makeSection, emptyEntry } from '@shared/resumeModel.js';
import { useUser } from '../../context/userContext';
import useFetch from '../../hooks/useFetch';

const CONTENT_KEYS = ['title', 'templateId', 'style', 'personal', 'summary', 'sections', 'targetRole'];
const contentOf = (r) => Object.fromEntries(CONTENT_KEYS.map((k) => [k, r[k]]));
const draftKey = (id) => `cvibe:draft:${id}`;
const readDraft = (id) => { try { return JSON.parse(localStorage.getItem(draftKey(id)) || 'null'); } catch { return null; } };
const writeDraft = (id, data) => { try { localStorage.setItem(draftKey(id), JSON.stringify({ at: Date.now(), data })); } catch { /* quota/private mode */ } };
const clearDraft = (id) => { try { localStorage.removeItem(draftKey(id)); } catch { /* ignore */ } };

function SaveIndicator({ state, savedAt, onRetry }) {
  if (state === 'saving') return <span className="flex items-center gap-1.5 text-xs text-muted"><Spinner /> Saving…</span>;
  if (state === 'dirty') return <span className="flex items-center gap-1.5 text-xs text-muted"><LuCloud /> Unsaved changes</span>;
  if (state === 'error') return <button type="button" onClick={onRetry} className="flex items-center gap-1.5 text-xs text-red-600"><LuCloudOff /> Save failed — retry</button>;
  return <span className="flex items-center gap-1.5 text-xs text-muted" title={savedAt ? new Date(savedAt).toLocaleString() : ''}><LuCheck className="text-emerald-500" /> Saved{savedAt ? ` ${timeAgo(savedAt)}` : ''}</span>;
}

const ResumeEdit = () => {
  const { resumeId } = useParams();
  const navigate = useNavigate();
  const { user } = useUser();
  const printRef = useRef(null);

  const [resume, setResume] = useState(null);
  const [loadError, setLoadError] = useState('');
  const [tab, setTab] = useState('Content');
  const [saveState, setSaveState] = useState('saved');
  const [savedAt, setSavedAt] = useState(null);
  const [recovered, setRecovered] = useState(null);
  const [confirmDelete, setConfirmDelete] = useState(false);
  const [versionOpen, setVersionOpen] = useState(false);
  const [versionForm, setVersionForm] = useState({ name: '', note: '' });
  const [bulletCtx, setBulletCtx] = useState(null);
  const [frameCtx, setFrameCtx] = useState(null);
  const [summaryAI, setSummaryAI] = useState(null);
  const [bulletMode, setBulletMode] = useState('Rewrite');
  const [pdfBusy, setPdfBusy] = useState(false);
  const [pdfPreview, setPdfPreview] = useState(false);
  const caps = useFetch(API_PATHS.CAPABILITIES);
  const serverPdf = Boolean(caps.data?.pdf?.server);
  const [addType, setAddType] = useState('achievements');
  const [mobileView, setMobileView] = useState('edit');

  const lastSaved = useRef('');
  const saving = useRef(false);
  const latest = useRef(null);
  latest.current = resume;

  // Load from server; offer recovery of a newer unsaved local draft.
  const load = useCallback(async () => {
    setLoadError('');
    try {
      const res = await axiosInstance.get(API_PATHS.RESUME.GET_BY_ID(resumeId));
      const data = res.data.data;
      lastSaved.current = JSON.stringify(contentOf(data));
      setSavedAt(data.updatedAt);
      setResume(data);
      const draft = readDraft(resumeId);
      if (draft && draft.at > new Date(data.updatedAt).getTime() && JSON.stringify(draft.data) !== lastSaved.current) setRecovered(draft);
      else clearDraft(resumeId);
    } catch (err) {
      setLoadError(getErrorMessage(err, 'Could not load this resume.'));
    }
  }, [resumeId]);
  useEffect(() => { load(); }, [load]);

  const save = useCallback(async () => {
    const current = latest.current;
    if (!current || saving.current) return;
    const payload = contentOf(current);
    const json = JSON.stringify(payload);
    if (json === lastSaved.current) { setSaveState('saved'); return; }
    saving.current = true;
    setSaveState('saving');
    try {
      const res = await axiosInstance.put(API_PATHS.RESUME.UPDATE(resumeId), payload);
      lastSaved.current = json;
      setSavedAt(res.data.data.updatedAt);
      const stillSame = JSON.stringify(contentOf(latest.current)) === json;
      if (stillSame) clearDraft(resumeId);
      setSaveState(stillSame ? 'saved' : 'dirty');
    } catch (err) {
      setSaveState('error');
      if (err.response?.status === 400) toast.error(getErrorMessage(err));
    } finally {
      saving.current = false;
    }
  }, [resumeId]);

  // Debounced autosave + local backup on every change.
  useEffect(() => {
    if (!resume) return undefined;
    const json = JSON.stringify(contentOf(resume));
    if (json === lastSaved.current) return undefined;
    setSaveState((s) => (s === 'saving' ? s : 'dirty'));
    writeDraft(resumeId, contentOf(resume));
    const t = setTimeout(save, 1200);
    return () => clearTimeout(t);
  }, [resume, resumeId, save]);

  // Retry failed saves periodically.
  useEffect(() => {
    if (saveState !== 'error') return undefined;
    const t = setTimeout(save, 6000);
    return () => clearTimeout(t);
  }, [saveState, save]);

  useEffect(() => {
    const onBeforeUnload = (e) => { if (saveState !== 'saved') { e.preventDefault(); e.returnValue = ''; } };
    const onKey = (e) => { if ((e.metaKey || e.ctrlKey) && e.key === 's') { e.preventDefault(); save(); } };
    window.addEventListener('beforeunload', onBeforeUnload);
    window.addEventListener('keydown', onKey);
    return () => { window.removeEventListener('beforeunload', onBeforeUnload); window.removeEventListener('keydown', onKey); };
  }, [saveState, save]);

  const patch = useCallback((p) => setResume((r) => ({ ...r, ...p })), []);
  const onPersonal = useCallback((k, v) => setResume((r) => ({ ...r, personal: { ...r.personal, [k]: v } })), []);
  const onSummary = useCallback((v) => setResume((r) => ({ ...r, summary: v })), []);
  const onTargetRole = useCallback((v) => setResume((r) => ({ ...r, targetRole: v })), []);
  const onSectionChange = useCallback((id, next) => setResume((r) => ({ ...r, sections: r.sections.map((s) => (s.id === id ? next : s)) })), []);
  const onSectionMove = useCallback((id, d) => setResume((r) => {
    const i = r.sections.findIndex((s) => s.id === id);
    const j = i + d;
    if (i < 0 || j < 0 || j >= r.sections.length) return r;
    const n = [...r.sections]; [n[i], n[j]] = [n[j], n[i]];
    return { ...r, sections: n };
  }), []);
  const onSectionRemove = useCallback((id) => {
    // Confirm outside the state updater (updaters must stay pure; StrictMode runs them twice).
    const s = latest.current?.sections.find((x) => x.id === id);
    if (s?.items?.length && !window.confirm(`Delete “${s.title}” and its ${s.items.length} entries?`)) return;
    setResume((r) => ({ ...r, sections: r.sections.filter((x) => x.id !== id) }));
  }, []);
  const onImproveBullet = useCallback((sectionId, entryId, bulletIndex, text, entry) => { setBulletMode(String(text || '').trim().length >= 3 ? 'Rewrite' : 'Generate from facts'); setBulletCtx({ sectionId, entryId, bulletIndex, text, section: latest.current?.sections.find((x) => x.id === sectionId)?.title, initial: { description: text, jobTitle: entry.title, company: entry.subtitle, technologies: (entry.tags || []).join(', '), current: entry.current } }); }, []);
  const onFrame = useCallback((sectionId, entry) => setFrameCtx({ sectionId, entryId: entry.id, initial: { kind: entry.kind === 'self-study' ? 'self-study' : entry.kind, startDate: entry.startDate, endDate: entry.endDate, description: [entry.title, entry.subtitle, ...(entry.bullets || [])].filter(Boolean).join('. ') } }), []);

  const updateEntry = (sectionId, entryId, fn) => setResume((r) => ({ ...r, sections: r.sections.map((s) => (s.id !== sectionId ? s : { ...s, items: s.items.map((e) => (e.id === entryId ? fn(e) : e)) })) }));

  const addSection = () => {
    const def = SECTION_TYPES[addType];
    const s = makeSection(addType, { items: [emptyEntry({ bullets: def.fields.includes('bullets') ? [''] : [] })] });
    setResume((r) => ({ ...r, sections: [...r.sections, s] }));
    toast.success(`${def.label} added`);
  };

  const print = usePrintResume(printRef, { title: resume?.title, pageSize: resume?.style?.pageSize });
  const exportPdf = async () => { await save(); print(); };
  // Server-generated PDF (same templates, printed by headless Chrome). Falls back to printing.
  const downloadPdf = async () => {
    setPdfBusy(true);
    try {
      await save();
      const res = await axiosInstance.get(API_PATHS.RESUME.PDF(resumeId), { responseType: 'blob' });
      const name = /filename="([^"]+)"/.exec(res.headers['content-disposition'] || '')?.[1] || 'resume.pdf';
      const url = URL.createObjectURL(res.data);
      const a = Object.assign(document.createElement('a'), { href: url, download: name });
      document.body.appendChild(a); a.click(); a.remove();
      setTimeout(() => URL.revokeObjectURL(url), 10_000);
      toast.success(`Downloaded ${name}`);
    } catch (err) {
      let msg = getErrorMessage(err);
      if (err.response?.data instanceof Blob) { try { msg = JSON.parse(await err.response.data.text()).error?.message || msg; } catch { /* keep the generic message */ } }
      toast.error(`${msg} You can still use Print / Save as PDF.`, { duration: 7000 });
    } finally { setPdfBusy(false); }
  };

  const duplicate = async () => {
    try { const res = await axiosInstance.post(API_PATHS.RESUME.DUPLICATE(resumeId)); toast.success('Duplicated'); navigate(`/resume/${res.data.data.id}`); } catch (err) { toast.error(getErrorMessage(err)); }
  };
  const remove = async () => {
    try { await axiosInstance.delete(API_PATHS.RESUME.DELETE(resumeId)); clearDraft(resumeId); setSaveState('saved'); toast.success('Resume deleted'); navigate('/resumes'); } catch (err) { toast.error(getErrorMessage(err)); }
  };
  const saveVersion = async () => {
    try {
      await save();
      await axiosInstance.post(API_PATHS.RESUME.VERSIONS(resumeId), versionForm);
      toast.success(`Version “${versionForm.name}” saved`);
      setVersionOpen(false); setVersionForm({ name: '', note: '' });
    } catch (err) { toast.error(getErrorMessage(err)); }
  };

  const previewData = useMemo(() => (resume ? { ...resume, personal: { ...resume.personal, photoUrl: resume.personal?.photoUrl || user?.avatarUrl || '' } } : null), [resume, user]);

  if (loadError) return <DashboardLayout><ErrorState message={loadError} onRetry={load} /></DashboardLayout>;
  if (!resume) return <DashboardLayout><PageLoader label="Loading resume…" /></DashboardLayout>;

  return (
    <DashboardLayout wide actions={
      <div className="flex items-center gap-2 min-w-0">
        <Link to="/resumes" className="btn-ghost p-1.5" aria-label="Back to resumes"><LuArrowLeft /></Link>
        <TitleInput title={resume.title} setTitle={(v) => patch({ title: v })} />
        <div className="hidden sm:block"><SaveIndicator state={saveState} savedAt={savedAt} onRetry={save} /></div>
      </div>
    }>
      {recovered && (
        <div className="mb-4">
          <Callout tone="warn" title="Unsaved changes found">
            We found edits from {timeAgo(recovered.at)} that didn't reach the server (for example, you went offline).
            <div className="flex gap-2 mt-2">
              <button type="button" className="btn-primary btn-sm" onClick={() => { setResume((r) => ({ ...r, ...recovered.data })); setRecovered(null); }}><LuRotateCcw /> Restore them</button>
              <button type="button" className="btn-secondary btn-sm" onClick={() => { clearDraft(resumeId); setRecovered(null); }}>Discard</button>
            </div>
          </Callout>
        </div>
      )}

      <div className="flex flex-wrap items-center justify-between gap-2 mb-4">
        <div className="sm:hidden"><SaveIndicator state={saveState} savedAt={savedAt} onRetry={save} /></div>
        <div className="flex flex-wrap gap-2 ml-auto">
          <button type="button" className="btn-secondary" onClick={() => setVersionOpen(true)}><LuSave /> Save version</button>
          <Link to={`/resume/${resumeId}/versions`} className="btn-secondary"><LuHistory /> <span className="hidden md:inline">Versions</span></Link>
          <Link to={`/analyzer?resume=${resumeId}`} className="btn-secondary"><LuGauge /> <span className="hidden md:inline">Analyze</span></Link>
          <Link to={`/jobs?resume=${resumeId}`} className="btn-secondary"><LuTarget /> <span className="hidden md:inline">Match to job</span></Link>
          <button type="button" className="btn-ghost" onClick={duplicate} title="Duplicate"><LuCopy /></button>
          <button type="button" className="btn-ghost hover:text-red-600" onClick={() => setConfirmDelete(true)} title="Delete"><LuTrash2 /></button>
          {serverPdf && <button type="button" className="btn-secondary" onClick={async () => { await save(); setPdfPreview(true); }} title="Preview the PDF"><LuEye /> <span className="hidden md:inline">Preview PDF</span></button>}
          {serverPdf && <button type="button" className="btn-primary" onClick={downloadPdf} disabled={pdfBusy}>{pdfBusy ? <Spinner /> : <LuDownload />} Download PDF</button>}
          <button type="button" className={serverPdf ? 'btn-secondary' : 'btn-primary'} onClick={exportPdf} title="Use your browser's print dialog (Save as PDF)">{serverPdf ? <LuPrinter /> : <LuDownload />} {serverPdf ? <span className="hidden md:inline">Print / Save as PDF</span> : 'Export PDF'}</button>
        </div>
      </div>

      <div className="lg:hidden mb-3"><Tabs tabs={[{ label: 'Edit' }, { label: 'Preview' }]} activeTab={mobileView === 'edit' ? 'Edit' : 'Preview'} setActiveTab={(l) => setMobileView(l === 'Edit' ? 'edit' : 'preview')} /></div>

      <div className="grid lg:grid-cols-[minmax(0,1fr)_minmax(0,1fr)] gap-6 items-start">
        <div className={`${mobileView === 'edit' ? '' : 'hidden'} lg:block min-w-0`}>
          <Tabs tabs={[{ label: 'Content' }, { label: 'Design' }, { label: 'Insights' }]} activeTab={tab} setActiveTab={setTab} className="mb-4" />
          {tab === 'Content' && (
            <div className="space-y-4">
              <div className="card p-4">
                <h3 className="text-sm font-semibold mb-3">Personal details &amp; summary</h3>
                <ProfileInfoForm personal={resume.personal || {}} summary={resume.summary} targetRole={resume.targetRole} onPersonal={onPersonal} onSummary={onSummary} onTargetRole={onTargetRole} onSummaryAI={async (mode) => { await save(); setSummaryAI(mode); }} />
              </div>
              {resume.sections.map((s, i) => (
                <SectionForm key={s.id} section={s} index={i} count={resume.sections.length} onChange={onSectionChange} onMove={onSectionMove} onRemove={onSectionRemove} onImproveBullet={onImproveBullet} onFrame={onFrame} />
              ))}
              <div className="card p-3.5 flex flex-col sm:flex-row gap-2 sm:items-end">
                <Field label="Add a section"><Select value={addType} onChange={(e) => setAddType(e.target.value)}>{SECTION_TYPE_KEYS.map((k) => <option key={k} value={k}>{SECTION_TYPES[k].label}</option>)}</Select></Field>
                <button type="button" className="btn-secondary" onClick={addSection}><LuPlus /> Add section</button>
              </div>
            </div>
          )}
          {tab === 'Design' && <div className="card p-4"><ThemeSelector resume={resume} onChange={patch} /></div>}
          {tab === 'Insights' && <div className="card p-4"><WritingInsights resume={resume} resumeId={resumeId} /></div>}
        </div>

        <div className={`${mobileView === 'preview' ? '' : 'hidden'} lg:block lg:sticky lg:top-20 min-w-0`}>
          <div data-testid="resume-preview" className="rounded-xl bg-surface-2 border border-line p-3 sm:p-5 max-h-[calc(100vh-7rem)] overflow-y-auto custom-scrollbar">
            <RenderResume resumeData={previewData} showPageBreaks printRef={printRef} />
          </div>
          <p className="text-[11px] text-subtle mt-2 text-center">Preview matches the exported PDF. Dashed lines show approximate page breaks. Tip: Ctrl/⌘+S saves immediately.</p>
        </div>
      </div>

      <Modal isOpen={versionOpen} onClose={() => setVersionOpen(false)} title="Save a version" description="Snapshots are immutable — later edits won't change them. Link versions to applications to compare outcomes."
        footer={<><button type="button" className="btn-secondary" onClick={() => setVersionOpen(false)}>Cancel</button><button type="button" className="btn-primary" disabled={!versionForm.name.trim()} onClick={saveVersion}>Save version</button></>}>
        <div className="space-y-3">
          <Field label="Version name" required><input className="input" autoFocus value={versionForm.name} onChange={(e) => setVersionForm({ ...versionForm, name: e.target.value })} placeholder="Amazon SDE Resume" /></Field>
          <Field label="Note (optional)"><input className="input" value={versionForm.note} onChange={(e) => setVersionForm({ ...versionForm, note: e.target.value })} placeholder="Tailored for backend roles" /></Field>
        </div>
      </Modal>

      <Modal isOpen={Boolean(bulletCtx)} onClose={() => setBulletCtx(null)} title="Improve bullet with AI" description="Suggestions use only the facts you provide. Edit before inserting." size="lg">
        {bulletCtx && (() => {
          const replace = (text) => { updateEntry(bulletCtx.sectionId, bulletCtx.entryId, (e) => ({ ...e, bullets: e.bullets.map((b, i) => (i === bulletCtx.bulletIndex ? text : b)) })); setBulletCtx(null); };
          return (
            <>
              <Tabs tabs={[{ label: 'Rewrite' }, { label: 'Generate from facts' }]} activeTab={bulletMode} setActiveTab={setBulletMode} className="mb-4" />
              {bulletMode === 'Rewrite'
                ? <RewriteAssistant initialText={bulletCtx.text || ''} context={{ section: bulletCtx.section || '', role: resume.targetRole || '', kind: 'bullet' }} insertLabel="Replace bullet" onInsert={replace} />
                : <BulletGenerator initial={bulletCtx.initial} insertLabel="Replace bullet" onInsert={replace} />}
            </>
          );
        })()}
      </Modal>

      <Modal isOpen={pdfPreview} onClose={() => setPdfPreview(false)} title="PDF preview" description="This is the exact file Download PDF produces." size="xl">
        {pdfPreview && <iframe title="PDF preview" src={API_PATHS.RESUME.PDF(resumeId, { inline: true })} className="w-full h-[75vh] rounded-lg border border-line bg-white" />}
      </Modal>

      <Modal isOpen={Boolean(summaryAI)} onClose={() => setSummaryAI(null)} title={summaryAI === 'rewrite' ? 'Rewrite summary' : 'Generate a professional summary'} description="Written only from what your saved resume says. Review and edit before using it." size="lg">
        {summaryAI === 'generate' && <SummaryGenerator resumeId={resumeId} onInsert={(text) => { onSummary(text); setSummaryAI(null); }} />}
        {summaryAI === 'rewrite' && <RewriteAssistant initialText={resume.summary || ''} context={{ section: 'Summary', role: resume.targetRole || '', kind: 'paragraph' }} insertLabel="Use this summary" onInsert={(text) => { onSummary(text); setSummaryAI(null); }} />}
      </Modal>

      <Modal isOpen={Boolean(frameCtx)} onClose={() => setFrameCtx(null)} title="Present this experience" size="lg">
        {frameCtx && <ExperienceFraming initial={frameCtx.initial} onApply={(r) => { updateEntry(frameCtx.sectionId, frameCtx.entryId, (e) => ({ ...e, title: r.entryTitle, subtitle: r.entrySubtitle, bullets: r.bullets })); setFrameCtx(null); toast.success('Entry updated'); }} />}
      </Modal>

      <ConfirmDialog open={confirmDelete} danger title="Delete resume?" confirmText="Delete" onCancel={() => setConfirmDelete(false)} onConfirm={remove}
        message={<>“{resume.title}” and all its saved versions and reports will be permanently deleted. Applications linked to it are kept but unlinked.</>} />
    </DashboardLayout>
  );
};

export default ResumeEdit;
