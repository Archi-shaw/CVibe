import React, { useState } from 'react';
import { LuSparkles } from 'react-icons/lu';
import axiosInstance from '../utils/axiosInstance';
import { API_PATHS } from '../utils/apiPaths';
import { getErrorMessage } from '../utils/helper';
import { Field, Textarea, Select, Spinner, AINotConfigured, UnverifiedNumbers, Callout } from '../ui';
import { useUser } from '../../context/userContext';

const FRAMING_KINDS = [
  ['career-break', 'Career break'], ['freelance', 'Freelance work'], ['open-source', 'Open-source contributions'],
  ['side-project', 'Personal project'], ['self-study', 'Independent learning'], ['volunteer', 'Volunteering'],
];

// Suggests an honest, professional way to present non-traditional experience.
export default function ExperienceFraming({ initial = {}, onApply }) {
  const { aiConfigured } = useUser();
  const [form, setForm] = useState({ kind: 'career-break', description: '', startDate: '', endDate: '', ...initial });
  const [result, setResult] = useState(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');
  if (!aiConfigured) return <AINotConfigured feature="Experience framing suggestions" />;

  const run = async () => {
    setLoading(true); setError('');
    try { setResult((await axiosInstance.post(API_PATHS.AI.FRAME_EXPERIENCE, form)).data.data); } catch (err) { setError(getErrorMessage(err)); } finally { setLoading(false); }
  };

  return (
    <div className="space-y-3">
      <div className="grid sm:grid-cols-3 gap-3">
        <Field label="Type"><Select value={form.kind} onChange={(e) => setForm({ ...form, kind: e.target.value })}>{FRAMING_KINDS.map(([k, l]) => <option key={k} value={k}>{l}</option>)}</Select></Field>
        <Field label="Start"><input type="month" className="input" value={form.startDate} onChange={(e) => setForm({ ...form, startDate: e.target.value })} /></Field>
        <Field label="End"><input type="month" className="input" value={form.endDate} onChange={(e) => setForm({ ...form, endDate: e.target.value })} /></Field>
      </div>
      <Field label="What happened during this time?" hint="Share only what you're comfortable including. You decide what goes on the resume.">
        <Textarea rows={4} value={form.description} onChange={(e) => setForm({ ...form, description: e.target.value })} placeholder="Took a year off for family caregiving. Completed an online data analytics course and built two dashboards for a local nonprofit." />
      </Field>
      {error && <Callout tone="warn">{error}</Callout>}
      <button type="button" className="btn-primary" onClick={run} disabled={loading || form.description.trim().length < 10}>{loading ? <Spinner /> : <LuSparkles />} Suggest presentation</button>
      {result && (
        <div className="card p-4 space-y-2" aria-live="polite">
          <p className="font-semibold">{result.entryTitle} <span className="text-muted font-normal">— {result.entrySubtitle}</span></p>
          <ul className="list-disc pl-5 text-sm space-y-1">{result.bullets.map((b, i) => <li key={i}>{b}</li>)}</ul>
          <UnverifiedNumbers numbers={result.unverifiedNumbers} skills={result.unverifiedSkills} />
          <p className="text-xs text-muted">{result.guidance}</p>
          {onApply && <button type="button" className="btn-secondary btn-sm" onClick={() => onApply(result)}>Use this in my resume</button>}
        </div>
      )}
    </div>
  );
}
