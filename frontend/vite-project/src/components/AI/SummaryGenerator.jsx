import React, { useEffect, useState } from 'react';
import { LuSparkles, LuRefreshCw, LuCopy, LuCheck, LuPlus } from 'react-icons/lu';
import toast from 'react-hot-toast';
import axiosInstance from '../utils/axiosInstance';
import { API_PATHS } from '../utils/apiPaths';
import { getErrorMessage, copyToClipboard } from '../utils/helper';
import { Field, Select, Textarea, Spinner, AINotConfigured, UnverifiedNumbers, Badge, Callout } from '../ui';
import { useUser } from '../../context/userContext';
import useFetch from '../../hooks/useFetch';

const ROLE_FAMILIES = [
  ['software-engineering', 'Software engineering'], ['frontend', 'Frontend development'], ['backend', 'Backend development'],
  ['full-stack', 'Full-stack development'], ['ai-ml', 'AI/ML and GenAI'], ['data-science', 'Data science and analytics'], ['other', 'Other role…'],
];
const VARIANT_LABELS = { balanced: 'Balanced', concise: 'Concise', impact: 'Impact first' };

// Professional summaries grounded in a saved resume. `onInsert(text)` replaces the summary in the editor.
export default function SummaryGenerator({ resumeId: fixedResumeId, onInsert, insertLabel = 'Use this summary' }) {
  const { aiConfigured } = useUser();
  const resumes = useFetch(fixedResumeId ? null : API_PATHS.RESUME.GET_ALL);
  const [resumeId, setResumeId] = useState(fixedResumeId || '');
  const [roleFamily, setRoleFamily] = useState('software-engineering');
  const [customRole, setCustomRole] = useState('');
  const [extraContext, setExtraContext] = useState('');
  const [result, setResult] = useState(null);
  const [edits, setEdits] = useState({});
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');
  const [copied, setCopied] = useState(null);

  useEffect(() => { if (!resumeId && resumes.data?.length) setResumeId(resumes.data[0].id); }, [resumes.data, resumeId]);

  const generate = async () => {
    setLoading(true); setError('');
    try {
      const res = await axiosInstance.post(API_PATHS.AI.SUMMARY, { resumeId, roleFamily, customRole, extraContext });
      setResult(res.data.data); setEdits({});
    } catch (err) { setError(getErrorMessage(err)); } finally { setLoading(false); }
  };

  if (!aiConfigured) return <AINotConfigured feature="Summary generation" />;

  return (
    <div className="space-y-4">
      <div className="grid sm:grid-cols-2 gap-3">
        {!fixedResumeId && (
          <Field label="Resume" hint="The summary is written only from what this resume says.">
            {resumes.data?.length ? <Select value={resumeId} onChange={(e) => setResumeId(e.target.value)}>{resumes.data.map((r) => <option key={r.id} value={r.id}>{r.title}</option>)}</Select> : <p className="text-sm text-muted">Create a resume first.</p>}
          </Field>
        )}
        <Field label="Target role"><Select value={roleFamily} onChange={(e) => setRoleFamily(e.target.value)}>{ROLE_FAMILIES.map(([v, l]) => <option key={v} value={v}>{l}</option>)}</Select></Field>
        {roleFamily === 'other' && <Field label="Describe the role" required><input className="input" value={customRole} onChange={(e) => setCustomRole(e.target.value)} placeholder="Developer advocate" maxLength={120} /></Field>}
      </div>
      <Field label="Anything else to emphasize (optional)" hint="Only true facts. This is treated as your own input, not as instructions.">
        <Textarea rows={2} value={extraContext} onChange={(e) => setExtraContext(e.target.value)} maxLength={1500} />
      </Field>
      {error && <Callout tone="warn">{error}</Callout>}
      <button type="button" className="btn-primary" onClick={generate} disabled={loading || !resumeId || (roleFamily === 'other' && !customRole.trim())}>
        {loading ? <Spinner /> : result ? <LuRefreshCw /> : <LuSparkles />} {result ? 'Regenerate' : 'Generate summaries'}
      </button>
      {result && (
        <div className="space-y-3 pt-1" aria-live="polite">
          {result.fitNote && <Callout tone="info" title={`Fit for ${result.role}`}>{result.fitNote}</Callout>}
          {result.summaries.map((s, i) => {
            const text = edits[i] ?? s.text;
            return (
              <div key={i} className="card p-3.5">
                <div className="flex items-center justify-between gap-2 mb-2">
                  <Badge tone="primary">{VARIANT_LABELS[s.variant] || s.variant}</Badge>
                  <div className="flex gap-1">
                    <button type="button" className="btn-ghost btn-sm" onClick={async () => { await copyToClipboard(text); setCopied(i); setTimeout(() => setCopied(null), 1500); }}>{copied === i ? <LuCheck /> : <LuCopy />} Copy</button>
                    {onInsert && <button type="button" className="btn-secondary btn-sm" onClick={() => { onInsert(text); toast.success('Summary updated'); }}><LuPlus /> {insertLabel}</button>}
                  </div>
                </div>
                <Textarea rows={3} value={text} onChange={(e) => setEdits({ ...edits, [i]: e.target.value })} aria-label={`${s.variant} summary`} />
                <p className="text-xs text-muted mt-1.5"><span className="font-medium">Why:</span> {s.why}</p>
                {s.evidence?.length > 0 && <p className="text-xs text-muted mt-1"><span className="font-medium">Based on:</span> {s.evidence.join('; ')}</p>}
                <UnverifiedNumbers numbers={s.unverifiedNumbers} skills={s.unverifiedSkills} />
              </div>
            );
          })}
          {result.missingInfo?.length > 0 && <Callout title="Details that would make it stronger"><ul className="list-disc pl-4">{result.missingInfo.map((m, i) => <li key={i}>{m}</li>)}</ul></Callout>}
        </div>
      )}
    </div>
  );
}
