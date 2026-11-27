import React, { memo, useState } from 'react';
import { LuChevronDown, LuChevronUp, LuArrowUp, LuArrowDown, LuEye, LuEyeOff, LuTrash2, LuPlus, LuSparkles, LuGripVertical, LuX, LuWandSparkles } from 'react-icons/lu';
import { SECTION_TYPES, ENTRY_KINDS, emptyEntry, formatRange } from '@shared/resumeModel.js';
import { analyzeSentence } from '@shared/writing.js';
import { Field, Textarea, Select, TagInput, Badge } from '../../../components/ui';
import WritingHints from '../WritingHints';

const KIND_LABELS = { job: 'Job', internship: 'Internship', 'part-time': 'Part-time', freelance: 'Freelance', 'open-source': 'Open source', 'career-break': 'Career break', 'self-study': 'Self-study' };

function BulletList({ bullets, onChange, onImprove }) {
  const update = (i, v) => onChange(bullets.map((b, j) => (j === i ? v : b)));
  const move = (i, d) => { const n = [...bullets]; [n[i], n[i + d]] = [n[i + d], n[i]]; onChange(n); };
  return (
    <div className="space-y-2">
      <p className="label mb-0">Bullet points</p>
      {bullets.map((b, i) => (
        <div key={i} className="group">
          <div className="flex gap-1.5 items-start">
            <span className="text-subtle mt-2.5 text-xs w-3 text-right">{i + 1}</span>
            <Textarea rows={2} value={b} onChange={(e) => update(i, e.target.value)} className="flex-1 py-1.5" aria-label={`Bullet ${i + 1}`} placeholder="Start with an action verb: Built, Led, Reduced…" />
            <div className="flex flex-col gap-0.5">
              {onImprove && <button type="button" title="Improve with AI" aria-label="Improve with AI" className="btn-ghost p-1 text-primary" onClick={() => onImprove(i, b)}><LuSparkles size={14} /></button>}
              <button type="button" title="Move up" aria-label="Move bullet up" className="btn-ghost p-1" disabled={i === 0} onClick={() => move(i, -1)}><LuArrowUp size={14} /></button>
              <button type="button" title="Move down" aria-label="Move bullet down" className="btn-ghost p-1" disabled={i === bullets.length - 1} onClick={() => move(i, 1)}><LuArrowDown size={14} /></button>
              <button type="button" title="Remove" aria-label="Remove bullet" className="btn-ghost p-1 hover:text-red-500" onClick={() => onChange(bullets.filter((_, j) => j !== i))}><LuX size={14} /></button>
            </div>
          </div>
          <div className="pl-[18px]"><WritingHints issues={analyzeSentence(b)} /></div>
        </div>
      ))}
      <button type="button" className="btn-ghost btn-sm" onClick={() => onChange([...bullets, ''])}><LuPlus /> Add bullet</button>
    </div>
  );
}

function EntryEditor({ entry, def, type, onChange, onRemove, onMove, index, count, onImproveBullet, onFrame }) {
  const [open, setOpen] = useState(!entry.title && !entry.subtitle);
  const f = def.fields;
  const set = (k, v) => onChange({ ...entry, [k]: v });
  const summary = [entry.title, entry.subtitle].filter(Boolean).join(' — ') || (type === 'skills' ? (entry.tags || []).slice(0, 4).join(', ') : '') || 'New entry';
  const nonTraditional = ['career-break', 'freelance', 'open-source', 'self-study'].includes(entry.kind);
  return (
    <div className="rounded-lg border border-line bg-bg/40">
      <div className="flex items-center gap-1 px-2.5 py-2">
        <LuGripVertical className="text-subtle shrink-0" aria-hidden="true" />
        <button type="button" className="flex-1 min-w-0 text-left" onClick={() => setOpen(!open)} aria-expanded={open}>
          <p className="text-sm font-medium text-fg truncate">{summary}</p>
          {formatRange(entry) && <p className="text-xs text-muted">{formatRange(entry)}</p>}
        </button>
        {entry.kind && entry.kind !== 'job' && <Badge>{KIND_LABELS[entry.kind]}</Badge>}
        <button type="button" className="btn-ghost p-1" disabled={index === 0} onClick={() => onMove(-1)} aria-label="Move entry up"><LuArrowUp size={14} /></button>
        <button type="button" className="btn-ghost p-1" disabled={index === count - 1} onClick={() => onMove(1)} aria-label="Move entry down"><LuArrowDown size={14} /></button>
        <button type="button" className="btn-ghost p-1 hover:text-red-500" onClick={onRemove} aria-label="Delete entry"><LuTrash2 size={14} /></button>
        <button type="button" className="btn-ghost p-1" onClick={() => setOpen(!open)} aria-label={open ? 'Collapse' : 'Expand'}>{open ? <LuChevronUp /> : <LuChevronDown />}</button>
      </div>
      {open && (
        <div className="px-3 pb-3 pt-1 space-y-3 border-t border-line">
          <div className="grid sm:grid-cols-2 gap-3 pt-2">
            {f.includes('title') && <Field label={def.titleLabel}><input className="input" value={entry.title} onChange={(e) => set('title', e.target.value)} /></Field>}
            {f.includes('subtitle') && <Field label={def.subtitleLabel}><input className="input" value={entry.subtitle} onChange={(e) => set('subtitle', e.target.value)} /></Field>}
            {f.includes('location') && <Field label="Location"><input className="input" value={entry.location} onChange={(e) => set('location', e.target.value)} /></Field>}
            {f.includes('kind') && (
              <Field label="Type"><Select value={entry.kind || 'job'} onChange={(e) => set('kind', e.target.value)}>{ENTRY_KINDS.map((k) => <option key={k} value={k}>{KIND_LABELS[k]}</option>)}</Select></Field>
            )}
            {f.includes('url') && <Field label="Link"><input className="input" value={entry.url} onChange={(e) => set('url', e.target.value)} placeholder="https://" /></Field>}
          </div>
          {f.includes('dates') && (
            <div className="grid grid-cols-2 gap-3 items-end">
              <Field label="Start"><input type="month" className="input" value={/^\d{4}-\d{2}$/.test(entry.startDate) ? entry.startDate : ''} onChange={(e) => set('startDate', e.target.value)} /></Field>
              <Field label="End"><input type="month" className="input" disabled={entry.current} value={/^\d{4}-\d{2}$/.test(entry.endDate) ? entry.endDate : ''} onChange={(e) => set('endDate', e.target.value)} /></Field>
              {(entry.startDate && !/^\d{4}-\d{2}$/.test(entry.startDate)) || (entry.endDate && !/^\d{4}-\d{2}$/.test(entry.endDate)) ? <p className="col-span-2 text-xs text-muted">Imported dates: {entry.startDate} – {entry.endDate}. Pick a month to standardize.</p> : null}
              <label className="col-span-2 flex items-center gap-2 text-sm text-muted"><input type="checkbox" checked={entry.current} onChange={(e) => onChange({ ...entry, current: e.target.checked, endDate: e.target.checked ? '' : entry.endDate })} /> I currently {type === 'education' ? 'study' : 'work'} here</label>
            </div>
          )}
          {f.includes('endDate') && <Field label="Date"><input type="month" className="input" value={/^\d{4}-\d{2}$/.test(entry.endDate) ? entry.endDate : ''} onChange={(e) => set('endDate', e.target.value)} /></Field>}
          {f.includes('tags') && <Field label={def.tagsLabel || 'Tags'} hint="Press Enter or comma to add."><TagInput value={entry.tags || []} onChange={(v) => set('tags', v)} /></Field>}
          {f.includes('description') && <Field label={def.descriptionLabel || 'Description'}><Textarea rows={2} value={entry.description} onChange={(e) => set('description', e.target.value)} /></Field>}
          {f.includes('bullets') && <BulletList bullets={entry.bullets || []} onChange={(v) => set('bullets', v)} onImprove={onImproveBullet ? (bi, text) => onImproveBullet(entry, bi, text) : null} />}
          {nonTraditional && onFrame && (
            <button type="button" className="btn-ghost btn-sm text-primary" onClick={() => onFrame(entry)}><LuWandSparkles /> Get help presenting this {KIND_LABELS[entry.kind].toLowerCase()}</button>
          )}
        </div>
      )}
    </div>
  );
}

// Editor for one resume section. Receives stable callbacks keyed by section id.
const SectionForm = ({ section, index, count, onChange, onMove, onRemove, onImproveBullet, onFrame }) => {
  const [open, setOpen] = useState(true);
  const def = SECTION_TYPES[section.type] || SECTION_TYPES.custom;
  const items = section.items || [];
  const setItems = (next) => onChange(section.id, { ...section, items: next });
  const moveItem = (i, d) => { const n = [...items]; [n[i], n[i + d]] = [n[i + d], n[i]]; setItems(n); };
  return (
    <div className={`card ${section.visible === false ? 'opacity-60' : ''}`}>
      <div className="flex items-center gap-1.5 px-3.5 py-2.5 border-b border-line">
        <input className="flex-1 min-w-0 bg-transparent font-semibold text-sm text-fg outline-none rounded px-1 -mx-1 focus:ring-2 focus:ring-[var(--ring)]" value={section.title} onChange={(e) => onChange(section.id, { ...section, title: e.target.value })} aria-label="Section title" />
        <span className="hidden sm:inline text-[11px] text-subtle mr-1">{items.length} {items.length === 1 ? 'entry' : 'entries'}</span>
        <button type="button" className="btn-ghost p-1.5" disabled={index === 0} onClick={() => onMove(section.id, -1)} aria-label="Move section up"><LuArrowUp size={15} /></button>
        <button type="button" className="btn-ghost p-1.5" disabled={index === count - 1} onClick={() => onMove(section.id, 1)} aria-label="Move section down"><LuArrowDown size={15} /></button>
        <button type="button" className="btn-ghost p-1.5" onClick={() => onChange(section.id, { ...section, visible: section.visible === false })} aria-label={section.visible === false ? 'Show section' : 'Hide section'} title={section.visible === false ? 'Hidden from resume' : 'Visible'}>{section.visible === false ? <LuEyeOff size={15} /> : <LuEye size={15} />}</button>
        <button type="button" className="btn-ghost p-1.5 hover:text-red-500" onClick={() => onRemove(section.id)} aria-label="Delete section"><LuTrash2 size={15} /></button>
        <button type="button" className="btn-ghost p-1.5" onClick={() => setOpen(!open)} aria-label={open ? 'Collapse section' : 'Expand section'}>{open ? <LuChevronUp /> : <LuChevronDown />}</button>
      </div>
      {open && (
        <div className="p-3 space-y-2">
          {items.map((e, i) => (
            <EntryEditor key={e.id} entry={e} def={def} type={section.type} index={i} count={items.length}
              onChange={(ne) => setItems(items.map((x) => (x.id === e.id ? ne : x)))}
              onRemove={() => setItems(items.filter((x) => x.id !== e.id))}
              onMove={(d) => moveItem(i, d)}
              onImproveBullet={onImproveBullet ? (entry, bi, text) => onImproveBullet(section.id, entry.id, bi, text, entry) : null}
              onFrame={onFrame ? (entry) => onFrame(section.id, entry) : null} />
          ))}
          {!items.length && <p className="text-sm text-subtle px-1 py-2">No entries yet.</p>}
          <button type="button" className="btn-secondary btn-sm" onClick={() => setItems([...items, emptyEntry({ kind: section.type === 'experience' ? 'job' : '', bullets: def.fields.includes('bullets') ? [''] : [] })])}><LuPlus /> Add {section.type === 'skills' ? 'skill group' : 'entry'}</button>
        </div>
      )}
    </div>
  );
};

export default memo(SectionForm);
