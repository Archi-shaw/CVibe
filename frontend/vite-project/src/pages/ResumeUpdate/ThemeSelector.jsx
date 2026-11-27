import React from 'react';
import { LuCheck } from 'react-icons/lu';
import { ResumeDocument } from '../../components/ResumeTemplates/RenderResume';
import { TEMPLATES } from '../../components/ResumeTemplates/templates';
import { Field, Select, Toggle } from '../../components/ui';

const ACCENTS = ['#4f46e5', '#7c3aed', '#0f766e', '#1d4ed8', '#b91c1c', '#c2410c', '#334155', '#111827'];

// Template + style picker. Styling options are limited to choices that keep ATS readability.
const ThemeSelector = ({ resume, onChange }) => {
  const style = resume.style || {};
  const setStyle = (k, v) => onChange({ style: { ...style, [k]: v } });
  return (
    <div className="space-y-6">
      <div>
        <p className="label">Template</p>
        <div className="grid grid-cols-3 gap-3">
          {TEMPLATES.map((t) => {
            const active = resume.templateId === t.id;
            return (
              <button key={t.id} type="button" onClick={() => onChange({ templateId: t.id })} aria-pressed={active}
                className={`text-left rounded-lg border p-2 transition ${active ? 'border-primary ring-2 ring-[var(--ring)]' : 'border-line hover:border-line-strong'}`}>
                <div className="relative h-36 overflow-hidden rounded bg-white ring-1 ring-black/5">
                  <div style={{ transform: 'scale(0.19)', transformOrigin: 'top left', width: 794, pointerEvents: 'none' }} aria-hidden="true">
                    <ResumeDocument resumeData={{ ...resume, templateId: t.id }} />
                  </div>
                  {active && <span className="absolute top-1.5 right-1.5 w-5 h-5 rounded-full bg-primary text-white flex items-center justify-center"><LuCheck size={12} /></span>}
                </div>
                <p className="text-xs font-semibold mt-2 text-fg">{t.name}</p>
                <p className="text-[11px] text-muted leading-snug">{t.description}</p>
              </button>
            );
          })}
        </div>
      </div>
      <div>
        <p className="label">Accent color</p>
        <div className="flex flex-wrap items-center gap-2">
          {ACCENTS.map((c) => (
            <button key={c} type="button" onClick={() => setStyle('accentColor', c)} aria-label={`Accent ${c}`} aria-pressed={style.accentColor === c}
              className={`w-7 h-7 rounded-full ring-offset-2 ring-offset-surface ${style.accentColor === c ? 'ring-2 ring-fg' : ''}`} style={{ background: c }} />
          ))}
          <label className="flex items-center gap-1.5 text-xs text-muted ml-1">Custom <input type="color" value={style.accentColor || '#4f46e5'} onChange={(e) => setStyle('accentColor', e.target.value)} className="w-7 h-7 rounded cursor-pointer bg-transparent" /></label>
        </div>
      </div>
      <div className="grid sm:grid-cols-3 gap-3">
        <Field label="Font"><Select value={style.fontFamily || 'sans'} onChange={(e) => setStyle('fontFamily', e.target.value)}><option value="sans">Sans-serif (Helvetica/Arial)</option><option value="serif">Serif (Georgia/Times)</option></Select></Field>
        <Field label="Spacing"><Select value={style.density || 'comfortable'} onChange={(e) => setStyle('density', e.target.value)}><option value="comfortable">Comfortable</option><option value="compact">Compact (fit more on a page)</option></Select></Field>
        <Field label="Page size"><Select value={style.pageSize || 'A4'} onChange={(e) => setStyle('pageSize', e.target.value)}><option value="A4">A4</option><option value="Letter">US Letter</option></Select></Field>
      </div>
      <Toggle checked={Boolean(style.showPhoto)} onChange={(v) => setStyle('showPhoto', v)} label="Show profile photo (Modern template)"
        description="Photos are common in some countries but discouraged in others (e.g. US/UK) and are ignored by ATS. Uses your account avatar." />
    </div>
  );
};

export default ThemeSelector;
