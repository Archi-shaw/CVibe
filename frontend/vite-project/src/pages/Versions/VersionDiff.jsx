import React from 'react';
import { Badge } from '../../components/ui';

const TONE = { added: 'good', removed: 'bad', modified: 'warn', unchanged: 'neutral' };
const ADD = 'bg-emerald-50 text-emerald-800 dark:bg-emerald-950/40 dark:text-emerald-300';
const DEL = 'bg-red-50 text-red-800 line-through decoration-red-400/70 dark:bg-red-950/40 dark:text-red-300';
const FIELD = { fullName: 'Name', headline: 'Headline', email: 'Email', phone: 'Phone', location: 'Location', website: 'Website', linkedin: 'LinkedIn', github: 'GitHub' };

function Words({ words }) {
  return (
    <p className="text-sm leading-relaxed">
      {words.map((w, i) => <React.Fragment key={i}>{i > 0 && ' '}<span className={w.type === 'added' ? `${ADD} rounded px-0.5` : w.type === 'removed' ? `${DEL} rounded px-0.5` : ''}>{w.text}</span></React.Fragment>)}
    </p>
  );
}

function EntryView({ e }) {
  if (e.status === 'added' || e.status === 'removed') {
    const x = e.entry;
    return (
      <div className={`rounded-lg p-2.5 text-sm ${e.status === 'added' ? ADD : 'bg-red-50 text-red-800 dark:bg-red-950/40 dark:text-red-300'}`}>
        <p className="font-medium">{e.status === 'added' ? '+ ' : '− '}{e.label}</p>
        {(x.bullets || []).filter(Boolean).map((b, i) => <p key={i} className="text-xs mt-0.5">• {b}</p>)}
      </div>
    );
  }
  if (e.status === 'unchanged') return <p className="text-xs text-muted">{e.label}: unchanged</p>;
  const { bullets, changes, tags } = e;
  return (
    <div className="rounded-lg border border-line p-2.5 space-y-2">
      <p className="text-sm font-medium flex items-center gap-2">{e.label} <Badge tone="warn">modified</Badge></p>
      {changes.length > 0 && (
        <div className="grid grid-cols-[auto_1fr_1fr] gap-x-3 gap-y-1 text-xs">
          <span className="text-muted">Field</span><span className="text-muted">Before</span><span className="text-muted">After</span>
          {changes.map((c) => <React.Fragment key={c.field}><span className="text-muted">{c.field}</span><span className={DEL}>{String(c.before) || '—'}</span><span className={ADD}>{String(c.after) || '—'}</span></React.Fragment>)}
        </div>
      )}
      {(tags.added.length > 0 || tags.removed.length > 0) && <p className="text-xs">Technologies: {tags.added.map((t) => <span key={t} className={`${ADD} rounded px-1 mr-1`}>+{t}</span>)}{tags.removed.map((t) => <span key={t} className={`${DEL} rounded px-1 mr-1`}>{t}</span>)}</p>}
      {bullets.modified.map((m, i) => (
        <div key={`m${i}`} className="grid sm:grid-cols-2 gap-2 text-xs">
          <p className={`${DEL} rounded p-1.5`}>{m.before}</p>
          <p className={`${ADD} rounded p-1.5`}>{m.after}</p>
        </div>
      ))}
      {bullets.added.map((b, i) => <p key={`a${i}`} className={`text-xs ${ADD} rounded p-1.5`}>+ {b}</p>)}
      {bullets.removed.map((b, i) => <p key={`r${i}`} className={`text-xs ${DEL} rounded p-1.5`}>{b}</p>)}
      {bullets.unchanged > 0 && <p className="text-xs text-muted">{bullets.unchanged} bullet{bullets.unchanged === 1 ? '' : 's'} unchanged</p>}
    </div>
  );
}

// Structured comparison of two resume snapshots (from the compare API's `structured` field).
export default function VersionDiff({ d, from, to }) {
  if (d.identical) return <p className="text-sm text-muted">“{from}” and “{to}” have the same content.</p>;
  const changedSections = d.sections.filter((s) => s.status !== 'unchanged');
  return (
    <div className="space-y-5">
      <p className="text-xs text-muted">From “{from}” to “{to}”: {d.counts.added} entries added · {d.counts.removed} removed · {d.counts.modified} modified{changedSections.length ? ` · ${changedSections.length} section${changedSections.length === 1 ? '' : 's'} changed` : ''}.</p>

      <section>
        <h3 className="text-sm font-semibold mb-1.5 flex items-center gap-2">Summary <Badge tone={TONE[d.summary.status]}>{d.summary.status}</Badge></h3>
        {d.summary.status === 'unchanged' ? <p className="text-sm text-muted">No change.</p> : d.summary.words.length ? <Words words={d.summary.words} /> : <p className="text-sm text-muted">{d.summary.after || d.summary.before}</p>}
      </section>

      {d.personal.length > 0 && (
        <section>
          <h3 className="text-sm font-semibold mb-1.5">Personal details</h3>
          <div className="grid grid-cols-[auto_1fr_1fr] gap-x-3 gap-y-1 text-xs">{d.personal.map((p) => <React.Fragment key={p.field}><span className="text-muted">{FIELD[p.field] || p.field}</span><span className={DEL}>{p.before || '—'}</span><span className={ADD}>{p.after || '—'}</span></React.Fragment>)}</div>
        </section>
      )}

      <section>
        <h3 className="text-sm font-semibold mb-1.5">Skills</h3>
        {!d.skills.added.length && !d.skills.removed.length ? <p className="text-sm text-muted">No change{d.skills.unchanged.length ? ` (${d.skills.unchanged.length} skills)` : ''}.</p> : (
          <div className="flex flex-wrap gap-1.5 text-xs">
            {d.skills.added.map((s) => <span key={`+${s}`} className={`${ADD} rounded-full px-2 py-0.5`}>+ {s}</span>)}
            {d.skills.removed.map((s) => <span key={`-${s}`} className={`${DEL} rounded-full px-2 py-0.5`}>{s}</span>)}
            {d.skills.unchanged.length > 0 && <span className="text-muted self-center">{d.skills.unchanged.length} unchanged</span>}
          </div>
        )}
      </section>

      {d.sections.filter((s) => s.type !== 'skills').map((s, i) => (
        <section key={`${s.type}-${i}`}>
          <h3 className="text-sm font-semibold mb-1.5 flex items-center gap-2">{s.title}{s.previousTitle && <span className="text-xs font-normal text-muted">(was “{s.previousTitle}”)</span>} <Badge tone={TONE[s.status]}>{s.status}</Badge></h3>
          {s.status === 'unchanged' ? <p className="text-xs text-muted">No change.</p> : <div className="space-y-2">{s.entries.map((e, j) => <EntryView key={j} e={e} />)}</div>}
        </section>
      ))}
    </div>
  );
}
