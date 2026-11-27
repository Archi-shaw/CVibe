import React, { memo } from 'react';
import { LuSparkles } from 'react-icons/lu';
import { Field, Textarea } from '../../../components/ui';
import WritingHints from '../WritingHints';
import { analyzeSummary } from '@shared/writing.js';

// Personal details + professional summary.
const ProfileInfoForm = ({ personal, summary, targetRole, onPersonal, onSummary, onTargetRole, onSummaryAI }) => {
  const set = (k) => (e) => onPersonal(k, e.target.value);
  return (
    <div className="space-y-3">
      <div className="grid sm:grid-cols-2 gap-3">
        <Field label="Full name"><input className="input" value={personal.fullName || ''} onChange={set('fullName')} autoComplete="name" /></Field>
        <Field label="Headline"><input className="input" value={personal.headline || ''} onChange={set('headline')} placeholder="Software Engineer · React & Node.js" /></Field>
        <Field label="Email"><input className="input" type="email" value={personal.email || ''} onChange={set('email')} autoComplete="email" /></Field>
        <Field label="Phone"><input className="input" value={personal.phone || ''} onChange={set('phone')} autoComplete="tel" /></Field>
        <Field label="Location"><input className="input" value={personal.location || ''} onChange={set('location')} placeholder="City, Country" /></Field>
        <Field label="Website"><input className="input" value={personal.website || ''} onChange={set('website')} placeholder="yourname.dev" /></Field>
        <Field label="LinkedIn"><input className="input" value={personal.linkedin || ''} onChange={set('linkedin')} placeholder="linkedin.com/in/you" /></Field>
        <Field label="GitHub"><input className="input" value={personal.github || ''} onChange={set('github')} placeholder="github.com/you" /></Field>
      </div>
      <Field label="Target role (optional)" hint="Used by the analyzer and AI suggestions; not printed.">
        <input className="input" value={targetRole || ''} onChange={(e) => onTargetRole(e.target.value)} placeholder="Frontend Engineer" />
      </Field>
      <Field label="Professional summary">
        <Textarea rows={4} value={summary || ''} onChange={(e) => onSummary(e.target.value)} placeholder="2–4 sentences on your focus, strengths, and the role you're targeting." />
      </Field>
      {onSummaryAI && (
        <div className="flex flex-wrap gap-2">
          <button type="button" className="btn-secondary btn-sm" onClick={() => onSummaryAI('generate')}><LuSparkles /> Generate summary</button>
          {summary?.trim() && <button type="button" className="btn-ghost btn-sm" onClick={() => onSummaryAI('rewrite')}><LuSparkles /> Rewrite summary</button>}
        </div>
      )}
      <WritingHints issues={analyzeSummary(summary)} />
    </div>
  );
};

export default memo(ProfileInfoForm);
