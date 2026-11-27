import React, { useState } from 'react';
import { LuSparkles, LuCopy, LuCheck, LuRefreshCw, LuPlus } from 'react-icons/lu';
import toast from 'react-hot-toast';
import axiosInstance from '../utils/axiosInstance';
import { API_PATHS } from '../utils/apiPaths';
import { getErrorMessage, copyToClipboard } from '../utils/helper';
import { Field, Textarea, Spinner, AINotConfigured, UnverifiedNumbers, Badge, Callout } from '../ui';
import { useUser } from '../../context/userContext';

const STYLE_LABELS = { professional: 'Professional', impact: 'Impact-driven', achievement: 'Achievement-oriented', concise: 'Concise', technical: 'Technical', leadership: 'Leadership' };

// AI bullet generation. `onInsert(text)` is provided when used from the resume editor.
export default function BulletGenerator({ initial = {}, onInsert, insertLabel = 'Insert' }) {
  const { aiConfigured } = useUser();
  const [form, setForm] = useState({ jobTitle: '', company: '', description: '', responsibilities: '', technologies: '', achievements: '', current: false, ...initial });
  const [styles, setStyles] = useState(Object.keys(STYLE_LABELS));
  const [result, setResult] = useState(null);
  const [edits, setEdits] = useState({});
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');
  const [copied, setCopied] = useState(null);
  const set = (k) => (e) => setForm({ ...form, [k]: e.target.value });

  const generate = async () => {
    setLoading(true); setError('');
    try {
      const res = await axiosInstance.post(API_PATHS.AI.BULLETS, { ...form, styles });
      setResult(res.data.data);
      setEdits({});
    } catch (err) {
      setError(getErrorMessage(err));
    } finally { setLoading(false); }
  };

  if (!aiConfigured) return <AINotConfigured feature="Bullet point generation" />;

  return (
    <div className="space-y-4">
      <div className="grid sm:grid-cols-2 gap-3">
        <Field label="Job title"><input className="input" value={form.jobTitle} onChange={set('jobTitle')} placeholder="Frontend Intern" /></Field>
        <Field label="Company or industry"><input className="input" value={form.company} onChange={set('company')} placeholder="Fintech startup" /></Field>
      </div>
      <Field label="What did you work on?" required hint="Plain words are fine — e.g. “Worked on React dashboard and integrated APIs.”">
        <Textarea rows={3} value={form.description} onChange={set('description')} />
      </Field>
      <div className="grid sm:grid-cols-2 gap-3">
        <Field label="Your actual responsibilities"><Textarea rows={2} value={form.responsibilities} onChange={set('responsibilities')} /></Field>
        <Field label="Technologies used"><Textarea rows={2} value={form.technologies} onChange={set('technologies')} placeholder="React, Node.js, PostgreSQL" /></Field>
      </div>
      <Field label="Known outcomes (optional)" hint="Only real results. CVibe never invents numbers — leave blank if you don't know them.">
        <Textarea rows={2} value={form.achievements} onChange={set('achievements')} placeholder="Cut page load from ~4s to ~1.5s" />
      </Field>
      <div>
        <p className="label">Styles</p>
        <div className="flex flex-wrap gap-1.5">
          {Object.entries(STYLE_LABELS).map(([k, label]) => {
            const on = styles.includes(k);
            return <button key={k} type="button" aria-pressed={on} onClick={() => setStyles(on ? styles.filter((s) => s !== k) : [...styles, k])} className={`chip border cursor-pointer ${on ? 'bg-primary/10 border-primary/40 text-primary' : 'border-line text-muted'}`}>{label}</button>;
          })}
        </div>
      </div>
      <label className="flex items-center gap-2 text-sm text-muted"><input type="checkbox" checked={form.current} onChange={(e) => setForm({ ...form, current: e.target.checked })} /> This is my current role (present tense)</label>
      {error && <Callout tone="warn">{error}</Callout>}
      <button type="button" className="btn-primary" onClick={generate} disabled={loading || form.description.trim().length < 10 || !styles.length}>
        {loading ? <Spinner /> : result ? <LuRefreshCw /> : <LuSparkles />} {result ? 'Regenerate' : 'Generate bullets'}
      </button>

      {result && (
        <div className="space-y-3 pt-2" aria-live="polite">
          {result.variants.map((v, i) => {
            const text = edits[i] ?? v.text;
            return (
              <div key={i} className="card p-3.5">
                <div className="flex items-center justify-between gap-2 mb-2">
                  <Badge tone="primary">{STYLE_LABELS[v.style] || v.style}</Badge>
                  <div className="flex gap-1">
                    <button type="button" className="btn-ghost btn-sm" onClick={async () => { await copyToClipboard(text); setCopied(i); setTimeout(() => setCopied(null), 1500); }}>{copied === i ? <LuCheck /> : <LuCopy />} Copy</button>
                    {onInsert && <button type="button" className="btn-secondary btn-sm" onClick={() => { onInsert(text); toast.success('Inserted into resume'); }}><LuPlus /> {insertLabel}</button>}
                  </div>
                </div>
                <Textarea rows={2} value={text} onChange={(e) => setEdits({ ...edits, [i]: e.target.value })} aria-label={`${v.style} bullet`} />
                <p className="text-xs text-muted mt-1.5"><span className="font-medium">Why it's stronger:</span> {v.why}</p>
                <UnverifiedNumbers numbers={v.unverifiedNumbers} skills={v.unverifiedSkills} />
              </div>
            );
          })}
          {result.missingInfo?.length > 0 && (
            <Callout title="Make it stronger with real details">
              <ul className="list-disc pl-4">{result.missingInfo.map((m, i) => <li key={i}>{m}</li>)}</ul>
            </Callout>
          )}
        </div>
      )}
    </div>
  );
}
