import React, { useRef, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import toast from 'react-hot-toast';
import { LuUpload, LuFileText, LuSparkles, LuArrowLeft, LuCheck } from 'react-icons/lu';
import DashboardLayout from '../../components/layouts/DashboardLayout';
import axiosInstance from '../../components/utils/axiosInstance';
import { API_PATHS } from '../../components/utils/apiPaths';
import { getErrorMessage } from '../../components/utils/helper';
import { PageHeader, Callout, Spinner, Field, Toggle } from '../../components/ui';
import ProfileInfoForm from '../ResumeUpdate/Forms/ProfileInfoForm';
import SectionForm from '../ResumeUpdate/Forms/SectionForm';
import RenderResume from '../../components/ResumeTemplates/RenderResume';
import { useUser } from '../../context/userContext';
import { blankResume } from '@shared/resumeModel.js';

const MAX = 5 * 1024 * 1024;

// Upload → extract → REVIEW → save. Nothing is stored until the user confirms.
const ResumeImport = () => {
  const { aiConfigured } = useUser();
  const navigate = useNavigate();
  const input = useRef(null);
  const [useAI, setUseAI] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [result, setResult] = useState(null);
  const [draft, setDraft] = useState(null);
  const [drag, setDrag] = useState(false);
  const [saving, setSaving] = useState(false);

  const upload = async (file) => {
    setError('');
    if (!file) return;
    if (!/\.(pdf|docx)$/i.test(file.name)) { setError('Please choose a .pdf or .docx file.'); return; }
    if (file.size > MAX) { setError('File is larger than 5 MB.'); return; }
    const fd = new FormData();
    fd.append('file', file);
    setBusy(true);
    try {
      const res = await axiosInstance.post(`${API_PATHS.RESUME.IMPORT_PARSE}${useAI ? '?ai=true' : ''}`, fd);
      const d = res.data.data;
      setResult(d);
      setDraft({ ...blankResume(file.name.replace(/\.(pdf|docx)$/i, '')), personal: { ...blankResume().personal, ...d.parsed.personal }, summary: d.parsed.summary, sections: d.parsed.sections });
    } catch (err) {
      setError(getErrorMessage(err, 'Could not read this file.'));
    } finally { setBusy(false); }
  };

  const save = async () => {
    setSaving(true);
    try {
      const res = await axiosInstance.post(API_PATHS.RESUME.CREATE, { title: draft.title || 'Imported resume', personal: draft.personal, summary: draft.summary, sections: draft.sections, sourceFileName: result.fileName, sourceMethod: result.method });
      toast.success('Resume created from import');
      navigate(`/resume/${res.data.data.id}`);
    } catch (err) { toast.error(getErrorMessage(err)); } finally { setSaving(false); }
  };

  if (draft) {
    return (
      <DashboardLayout wide>
        <PageHeader eyebrow="Step 2 of 2" title="Review extracted information" description="Check every section — automatic extraction is never perfect. Nothing is saved until you click “Create resume”."
          actions={<>
            <button type="button" className="btn-secondary" onClick={() => { setDraft(null); setResult(null); }}><LuArrowLeft /> Start over</button>
            <button type="button" className="btn-primary" onClick={save} disabled={saving}>{saving ? <Spinner /> : <LuCheck />} Create resume</button>
          </>} />
        <div className="space-y-2 mb-4">
          <Callout tone={result.method === 'ai' ? 'ai' : 'info'} title={`Extracted from ${result.fileName} using ${result.method === 'ai' ? 'AI structuring' : 'the built-in parser'}`}>
            {result.method === 'ai' ? 'AI organized the text into sections; verify that nothing was changed or omitted.' : 'The built-in parser detects common headings, dates and bullets.'}
          </Callout>
          {result.aiError && <Callout tone="warn">{result.aiError}</Callout>}
          {result.warnings?.length > 0 && <Callout tone="warn" title="Please check"><ul className="list-disc pl-4">{result.warnings.map((w) => <li key={w}>{w}</li>)}</ul></Callout>}
        </div>
        <div className="grid lg:grid-cols-2 gap-6 items-start">
          <div className="space-y-4">
            <div className="card p-4">
              <Field label="Resume title"><input className="input" value={draft.title} onChange={(e) => setDraft({ ...draft, title: e.target.value })} /></Field>
            </div>
            <div className="card p-4">
              <ProfileInfoForm personal={draft.personal} summary={draft.summary} targetRole=""
                onPersonal={(k, v) => setDraft((d) => ({ ...d, personal: { ...d.personal, [k]: v } }))}
                onSummary={(v) => setDraft((d) => ({ ...d, summary: v }))} onTargetRole={() => {}} />
            </div>
            {draft.sections.map((s, i) => (
              <SectionForm key={s.id} section={s} index={i} count={draft.sections.length}
                onChange={(id, next) => setDraft((d) => ({ ...d, sections: d.sections.map((x) => (x.id === id ? next : x)) }))}
                onMove={(id, dir) => setDraft((d) => { const n = [...d.sections]; const a = n.findIndex((x) => x.id === id); const b = a + dir; if (b < 0 || b >= n.length) return d; [n[a], n[b]] = [n[b], n[a]]; return { ...d, sections: n }; })}
                onRemove={(id) => setDraft((d) => ({ ...d, sections: d.sections.filter((x) => x.id !== id) }))} />
            ))}
            <details className="card p-4 text-sm">
              <summary className="cursor-pointer font-medium">Raw extracted text</summary>
              <pre className="mt-3 whitespace-pre-wrap text-xs text-muted max-h-80 overflow-auto custom-scrollbar">{result.text}</pre>
            </details>
          </div>
          <div className="lg:sticky lg:top-20 rounded-xl bg-surface-2 border border-line p-4 max-h-[calc(100vh-7rem)] overflow-y-auto custom-scrollbar">
            <RenderResume resumeData={draft} />
          </div>
        </div>
      </DashboardLayout>
    );
  }

  return (
    <DashboardLayout>
      <PageHeader eyebrow="Step 1 of 2" title="Import an existing resume" description="Upload a PDF or DOCX. We extract the text, detect sections, and let you review everything before anything is saved." />
      <div className="max-w-2xl space-y-4">
        <div
          className={`card border-2 border-dashed p-10 text-center transition ${drag ? 'border-primary bg-primary/5' : ''}`}
          onDragOver={(e) => { e.preventDefault(); setDrag(true); }} onDragLeave={() => setDrag(false)}
          onDrop={(e) => { e.preventDefault(); setDrag(false); upload(e.dataTransfer.files?.[0]); }}>
          <div className="w-12 h-12 rounded-xl bg-primary/10 text-primary mx-auto flex items-center justify-center text-xl mb-3">{busy ? <Spinner /> : <LuUpload />}</div>
          <p className="font-medium">{busy ? 'Reading your resume… (scans can take up to a minute)' : 'Drop your resume here'}</p>
          <p className="text-sm text-muted mt-1">PDF or DOCX, up to 5 MB. Scanned PDFs are read with OCR, which takes a little longer and needs a careful review.</p>
          <button type="button" className="btn-primary mt-4" disabled={busy} onClick={() => input.current?.click()}><LuFileText /> Choose file</button>
          <input ref={input} type="file" accept=".pdf,.docx,application/pdf,application/vnd.openxmlformats-officedocument.wordprocessingml.document" className="hidden" onChange={(e) => { upload(e.target.files?.[0]); e.target.value = ''; }} />
        </div>
        {error && <Callout tone="warn">{error}</Callout>}
        <div className="card p-4">
          {aiConfigured
            ? <Toggle checked={useAI} onChange={setUseAI} label={<span className="inline-flex items-center gap-1.5"><LuSparkles className="text-primary" /> Use AI to structure sections</span>} description="Better for unusual layouts. Your resume text is sent to the configured AI provider. Falls back to the built-in parser on failure." />
            : <p className="text-sm text-muted">The built-in parser will be used. AI structuring isn't configured on this server.</p>}
        </div>
        <p className="text-xs text-subtle">Privacy: the uploaded file is processed in memory and not stored. Only the information you confirm is saved.</p>
      </div>
    </DashboardLayout>
  );
};

export default ResumeImport;
