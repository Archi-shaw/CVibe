// Small shared UI primitives used across pages.
import React, { useId, useState } from 'react';
import { LuLoaderCircle, LuSparkles, LuTriangleAlert, LuInfo, LuX } from 'react-icons/lu';
import { Link } from 'react-router-dom';
import Modal from '../Modal';

export const Spinner = ({ className = '' }) => <LuLoaderCircle className={`animate-spin ${className}`} aria-hidden="true" />;

export const PageLoader = ({ label = 'Loading…' }) => (
  <div className="flex items-center justify-center gap-2 py-24 text-muted text-sm" role="status"><Spinner /> {label}</div>
);

export const Skeleton = ({ className = '' }) => <div className={`animate-pulse rounded-md bg-surface-2 ${className}`} />;

export function PageHeader({ title, description, actions, eyebrow }) {
  return (
    <div className="flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between mb-6">
      <div className="min-w-0">
        {eyebrow && <p className="text-xs font-semibold uppercase tracking-wider text-primary mb-1">{eyebrow}</p>}
        <h1 className="text-2xl font-bold text-fg">{title}</h1>
        {description && <p className="text-sm text-muted mt-1 max-w-2xl">{description}</p>}
      </div>
      {actions && <div className="flex flex-wrap items-center gap-2">{actions}</div>}
    </div>
  );
}

export function EmptyState({ icon, title, description, action }) {
  return (
    <div className="card border-dashed flex flex-col items-center text-center px-6 py-12">
      {icon && <div className="w-11 h-11 rounded-xl bg-primary-50 dark:bg-primary/15 text-primary flex items-center justify-center text-xl mb-3">{icon}</div>}
      <h3 className="font-semibold text-fg">{title}</h3>
      {description && <p className="text-sm text-muted mt-1 max-w-md">{description}</p>}
      {action && <div className="mt-4">{action}</div>}
    </div>
  );
}

export function ErrorState({ message, onRetry }) {
  return (
    <div className="card border-red-200 dark:border-red-900/50 bg-red-50/60 dark:bg-red-950/20 px-4 py-3 flex items-center justify-between gap-3 text-sm">
      <span className="flex items-center gap-2 text-red-700 dark:text-red-300"><LuTriangleAlert /> {message}</span>
      {onRetry && <button type="button" className="btn-secondary btn-sm" onClick={onRetry}>Retry</button>}
    </div>
  );
}

const TONES = {
  neutral: 'bg-surface-2 text-muted',
  primary: 'bg-primary-50 text-primary dark:bg-primary/15 dark:text-violet-300',
  good: 'bg-emerald-50 text-emerald-700 dark:bg-emerald-500/15 dark:text-emerald-300',
  ok: 'bg-sky-50 text-sky-700 dark:bg-sky-500/15 dark:text-sky-300',
  warn: 'bg-amber-50 text-amber-700 dark:bg-amber-500/15 dark:text-amber-300',
  bad: 'bg-red-50 text-red-700 dark:bg-red-500/15 dark:text-red-300',
  muted: 'bg-surface-2 text-subtle',
};
export const Badge = ({ tone = 'neutral', children, className = '', title }) => <span title={title} className={`chip ${TONES[tone] || TONES.neutral} ${className}`}>{children}</span>;

export function Field({ label, hint, error, children, required }) {
  const id = useId();
  const child = React.isValidElement(children) ? React.cloneElement(children, { id: children.props.id || id }) : children;
  return (
    <div>
      {label && <label htmlFor={id} className="label">{label}{required && <span className="text-red-500"> *</span>}</label>}
      {child}
      {error ? <p className="text-xs text-red-500 mt-1">{error}</p> : hint && <p className="text-xs text-subtle mt-1">{hint}</p>}
    </div>
  );
}

export const Textarea = ({ className = '', rows = 4, ...props }) => <textarea rows={rows} className={`input resize-y leading-relaxed ${className}`} {...props} />;
export const Select = ({ className = '', children, ...props }) => <select className={`input pr-8 ${className}`} {...props}>{children}</select>;

export function Toggle({ checked, onChange, label, description }) {
  return (
    <label className="flex items-start justify-between gap-4 cursor-pointer">
      <span>
        <span className="text-sm font-medium text-fg">{label}</span>
        {description && <span className="block text-xs text-muted mt-0.5">{description}</span>}
      </span>
      <button type="button" role="switch" aria-checked={checked} onClick={() => onChange(!checked)}
        className={`relative shrink-0 w-9 h-5 rounded-full transition-colors ${checked ? 'bg-primary' : 'bg-line-strong'}`}>
        <span className={`absolute top-0.5 left-0.5 w-4 h-4 rounded-full bg-white shadow transition-transform ${checked ? 'translate-x-4' : ''}`} />
      </button>
    </label>
  );
}

const RING_COLORS = { good: '#10b981', ok: '#0ea5e9', warn: '#f59e0b', bad: '#ef4444', muted: '#9ca3af' };
export function ScoreRing({ score, size = 96, stroke = 9, label, tone }) {
  const r = (size - stroke) / 2;
  const c = 2 * Math.PI * r;
  const t = tone || (score == null ? 'muted' : score >= 80 ? 'good' : score >= 60 ? 'ok' : score >= 40 ? 'warn' : 'bad');
  return (
    <div className="relative inline-flex items-center justify-center" style={{ width: size, height: size }} role="img" aria-label={`${label || 'Score'}: ${score ?? 'not available'}`}>
      <svg width={size} height={size} className="-rotate-90">
        <circle cx={size / 2} cy={size / 2} r={r} fill="none" stroke="var(--border)" strokeWidth={stroke} />
        <circle cx={size / 2} cy={size / 2} r={r} fill="none" stroke={RING_COLORS[t]} strokeWidth={stroke} strokeLinecap="round" strokeDasharray={c} strokeDashoffset={c - ((score || 0) / 100) * c} style={{ transition: 'stroke-dashoffset .6s ease' }} />
      </svg>
      <div className="absolute inset-0 flex flex-col items-center justify-center">
        <span className="font-display font-bold text-fg" style={{ fontSize: size * 0.28 }}>{score ?? '–'}</span>
        {label && <span className="text-[10px] uppercase tracking-wide text-subtle">{label}</span>}
      </div>
    </div>
  );
}

export function ProgressBar({ value, tone = 'primary', className = '' }) {
  const colors = { primary: 'bg-primary', good: 'bg-emerald-500', ok: 'bg-sky-500', warn: 'bg-amber-500', bad: 'bg-red-500' };
  return (
    <div className={`h-1.5 w-full rounded-full bg-surface-2 overflow-hidden ${className}`} role="progressbar" aria-valuenow={Math.round(value)} aria-valuemin={0} aria-valuemax={100}>
      <div className={`h-full rounded-full ${colors[tone] || colors.primary} transition-[width] duration-500`} style={{ width: `${Math.max(0, Math.min(100, value))}%` }} />
    </div>
  );
}

export function Callout({ tone = 'info', title, children, onDismiss }) {
  const styles = {
    info: 'border-sky-200 bg-sky-50/70 text-sky-900 dark:border-sky-900/60 dark:bg-sky-950/30 dark:text-sky-200',
    warn: 'border-amber-200 bg-amber-50/70 text-amber-900 dark:border-amber-900/60 dark:bg-amber-950/30 dark:text-amber-200',
    ai: 'border-violet-200 bg-violet-50/70 text-violet-900 dark:border-violet-900/60 dark:bg-violet-950/30 dark:text-violet-200',
  };
  const Icon = tone === 'warn' ? LuTriangleAlert : tone === 'ai' ? LuSparkles : LuInfo;
  return (
    <div className={`rounded-lg border px-3.5 py-3 text-sm flex gap-2.5 ${styles[tone]}`}>
      <Icon className="mt-0.5 shrink-0" />
      <div className="flex-1 min-w-0">{title && <p className="font-medium">{title}</p>}<div className={title ? 'mt-0.5 opacity-90' : ''}>{children}</div></div>
      {onDismiss && <button type="button" onClick={onDismiss} aria-label="Dismiss" className="opacity-60 hover:opacity-100"><LuX /></button>}
    </div>
  );
}

// Shown wherever an AI feature is used without a configured provider.
export const AINotConfigured = ({ feature = 'This feature' }) => (
  <Callout tone="warn" title="AI provider not configured">
    {feature} requires an AI provider. The server administrator needs to set <code className="font-mono text-xs">ANTHROPIC_API_KEY</code>. All non-AI features keep working.
  </Callout>
);

export function ConfirmDialog({ open, title, message, confirmText = 'Confirm', danger, onConfirm, onCancel, requireText }) {
  const [busy, setBusy] = useState(false);
  const [typed, setTyped] = useState('');
  const run = async () => { setBusy(true); try { await onConfirm(); } finally { setBusy(false); setTyped(''); } };
  return (
    <Modal isOpen={open} onClose={onCancel} title={title} size="sm"
      footer={<>
        <button type="button" className="btn-secondary" onClick={onCancel} disabled={busy}>Cancel</button>
        <button type="button" className={danger ? 'btn-danger' : 'btn-primary'} onClick={run} disabled={busy || (requireText && typed !== requireText)}>{busy && <Spinner />}{confirmText}</button>
      </>}>
      <div className="text-sm text-muted">{message}</div>
      {requireText && <input className="input mt-3" placeholder={`Type ${requireText} to confirm`} value={typed} onChange={(e) => setTyped(e.target.value)} />}
    </Modal>
  );
}

// Flags AI output that the user's own input does not support: numbers and technologies.
export function UnverifiedNumbers({ numbers, skills }) {
  if (!numbers?.length && !skills?.length) return null;
  const cls = 'text-xs text-amber-700 dark:text-amber-300 mt-1.5 flex items-start gap-1';
  return (
    <>
      {numbers?.length > 0 && <p className={cls}><LuTriangleAlert className="mt-0.5 shrink-0" /> Contains numbers not in your input ({numbers.join(', ')}). Only keep them if they are true.</p>}
      {skills?.length > 0 && <p className={cls}><LuTriangleAlert className="mt-0.5 shrink-0" /> Mentions technologies your input doesn't show ({skills.join(', ')}). Only keep them if you really used them.</p>}
    </>
  );
}

export const TextLink = ({ to, children }) => <Link to={to} className="link">{children}</Link>;

export function TagInput({ value = [], onChange, placeholder = 'Type and press Enter', id }) {
  const [draft, setDraft] = useState('');
  const add = (raw) => {
    const parts = raw.split(',').map((s) => s.trim()).filter(Boolean);
    if (!parts.length) return;
    const next = [...value];
    for (const p of parts) if (!next.some((v) => v.toLowerCase() === p.toLowerCase())) next.push(p);
    onChange(next);
    setDraft('');
  };
  return (
    <div className="input flex flex-wrap items-center gap-1.5 py-1.5 min-h-[38px]">
      {value.map((t, i) => (
        <span key={`${t}-${i}`} className="chip bg-surface-2 text-fg border border-line">
          {t}
          <button type="button" aria-label={`Remove ${t}`} className="text-subtle hover:text-red-500" onClick={() => onChange(value.filter((_, j) => j !== i))}><LuX size={12} /></button>
        </span>
      ))}
      <input id={id} className="flex-1 min-w-[120px] bg-transparent outline-none text-sm py-0.5" value={draft} placeholder={value.length ? '' : placeholder}
        onChange={(e) => { if (e.target.value.includes(',')) add(e.target.value); else setDraft(e.target.value); }}
        onKeyDown={(e) => {
          if (e.key === 'Enter') { e.preventDefault(); add(draft); }
          if (e.key === 'Backspace' && !draft && value.length) onChange(value.slice(0, -1));
        }}
        onBlur={() => add(draft)} />
    </div>
  );
}
