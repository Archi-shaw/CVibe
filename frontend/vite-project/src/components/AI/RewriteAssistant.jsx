import React, { useState } from 'react';
import { LuWandSparkles, LuCopy, LuCheck, LuPlus } from 'react-icons/lu';
import toast from 'react-hot-toast';
import axiosInstance from '../utils/axiosInstance';
import { API_PATHS } from '../utils/apiPaths';
import { getErrorMessage, copyToClipboard } from '../utils/helper';
import { Field, Select, Textarea, Spinner, AINotConfigured, UnverifiedNumbers, Callout } from '../ui';
import { useUser } from '../../context/userContext';

const REWRITE_MODES = [
  ['rewrite', 'Rewrite'], ['clarity', 'Improve clarity'], ['concise', 'Make concise'], ['impact', 'Improve impact'],
  ['tone', 'Change tone'], ['grammar', 'Fix grammar'], ['verbs', 'Stronger action verbs'],
];
const TONES = [['professional', 'Professional'], ['confident', 'Confident'], ['formal', 'Formal'], ['friendly', 'Friendly']];

// Rewrites a piece of existing text without changing its facts. `onInsert(text)` applies it in the editor.
export default function RewriteAssistant({ initialText = '', context, onInsert, insertLabel = 'Apply' }) {
  const { aiConfigured } = useUser();
  const [text, setText] = useState(initialText);
  const [mode, setMode] = useState('rewrite');
  const [tone, setTone] = useState('professional');
  const [result, setResult] = useState(null);
  const [edited, setEdited] = useState('');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');
  const [copied, setCopied] = useState(false);

  const run = async () => {
    setLoading(true); setError('');
    try {
      const res = await axiosInstance.post(API_PATHS.AI.REWRITE, { text, mode, ...(mode === 'tone' ? { tone } : {}), ...(context ? { context } : {}) });
      setResult(res.data.data); setEdited(res.data.data.text);
    } catch (err) { setError(getErrorMessage(err)); } finally { setLoading(false); }
  };

  if (!aiConfigured) return <AINotConfigured feature="AI rewriting" />;

  return (
    <div className="space-y-4">
      <Field label="Text to improve" hint={`${text.length} / 2,000 characters. Facts stay the same; nothing is added.`}>
        <Textarea rows={4} value={text} onChange={(e) => setText(e.target.value)} maxLength={2000} />
      </Field>
      <div className="flex flex-wrap gap-1.5" role="radiogroup" aria-label="Rewrite mode">
        {REWRITE_MODES.map(([v, l]) => <button key={v} type="button" role="radio" aria-checked={mode === v} onClick={() => setMode(v)} className={`chip border cursor-pointer ${mode === v ? 'bg-primary/10 border-primary/40 text-primary' : 'border-line text-muted'}`}>{l}</button>)}
      </div>
      {mode === 'tone' && <Field label="Tone"><Select value={tone} onChange={(e) => setTone(e.target.value)} className="w-48">{TONES.map(([v, l]) => <option key={v} value={v}>{l}</option>)}</Select></Field>}
      {error && <Callout tone="warn">{error}</Callout>}
      <button type="button" className="btn-primary" onClick={run} disabled={loading || text.trim().length < 3}>{loading ? <Spinner /> : <LuWandSparkles />} {result ? 'Run again' : 'Improve text'}</button>
      {result && (
        <div className="card p-3.5 space-y-2" aria-live="polite">
          <div className="flex items-center justify-between gap-2">
            <p className="text-sm font-semibold">Suggestion <span className="text-xs font-normal text-muted">(edit before using)</span></p>
            <div className="flex gap-1">
              <button type="button" className="btn-ghost btn-sm" onClick={async () => { await copyToClipboard(edited); setCopied(true); setTimeout(() => setCopied(false), 1500); }}>{copied ? <LuCheck /> : <LuCopy />} Copy</button>
              {onInsert && <button type="button" className="btn-secondary btn-sm" onClick={() => { onInsert(edited); toast.success('Applied'); }}><LuPlus /> {insertLabel}</button>}
            </div>
          </div>
          <Textarea rows={3} value={edited} onChange={(e) => setEdited(e.target.value)} aria-label="Rewritten text" />
          <UnverifiedNumbers numbers={result.unverifiedNumbers} skills={result.unverifiedSkills} />
          {result.changes?.length > 0 && <div><p className="text-xs font-medium text-muted">What changed</p><ul className="list-disc pl-4 text-xs text-muted">{result.changes.map((c, i) => <li key={i}>{c}</li>)}</ul></div>}
          {result.verbSuggestions?.length > 0 && <div><p className="text-xs font-medium text-muted">Stronger verbs</p><ul className="text-xs text-muted">{result.verbSuggestions.map((v, i) => <li key={i}><span className="line-through">{v.weak}</span> → {v.stronger.join(', ')}</li>)}</ul></div>}
          {result.remainingIssues?.length > 0 && <p className="text-xs text-amber-700 dark:text-amber-300">Still flagged by the writing checker: {result.remainingIssues.join('; ')}</p>}
        </div>
      )}
    </div>
  );
}
