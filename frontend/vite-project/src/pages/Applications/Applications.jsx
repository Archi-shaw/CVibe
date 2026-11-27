import React, { useMemo, useRef, useState } from 'react';
import toast from 'react-hot-toast';
import { LuPlus, LuKanban, LuTable2, LuSearch, LuExternalLink, LuCalendarClock, LuTrash2, LuPencil, LuFileText, LuMapPin, LuHistory } from 'react-icons/lu';
import DashboardLayout from '../../components/layouts/DashboardLayout';
import useFetch from '../../hooks/useFetch';
import axiosInstance from '../../components/utils/axiosInstance';
import { API_PATHS } from '../../components/utils/apiPaths';
import { getErrorMessage, formatDate, formatDateTime, timeAgo, safeHref } from '../../components/utils/helper';
import { PageHeader, EmptyState, ErrorState, Skeleton, Badge, Select, ConfirmDialog } from '../../components/ui';
import Modal from '../../components/Modal';
import ApplicationForm from '../../components/Applications/ApplicationForm';
import { STATUSES } from '../../components/Applications/statuses';
import useBoardDrag from '../../components/Applications/useBoardDrag';

const LABEL = Object.fromEntries(STATUSES);
const TONE = { saved: 'neutral', applied: 'ok', assessment: 'primary', interview: 'primary', shortlisted: 'primary', offer: 'good', rejected: 'bad', withdrawn: 'muted' };
const SORTS = [['updated', 'Recently updated'], ['applied', 'Applied date'], ['interview', 'Interview date'], ['company', 'Company A–Z']];

const ORDER = STATUSES.map(([v]) => v);

function AppCard({ a, onOpen, dragProps, onKeyMove, pending, dragging }) {
  const soon = a.interviewAt && new Date(a.interviewAt) > new Date() && new Date(a.interviewAt) - Date.now() < 7 * 864e5;
  return (
    <button type="button" {...dragProps} onClick={() => onOpen(a)} data-app-id={a.id}
      onKeyDown={(e) => { if (e.altKey && (e.key === 'ArrowRight' || e.key === 'ArrowLeft')) { e.preventDefault(); onKeyMove(a, e.key === 'ArrowRight' ? 1 : -1); } }}
      aria-label={`${a.company}, ${a.title}. ${LABEL[a.status]}. Press Enter for details, or Alt plus Left or Right arrow to move between columns.`}
      className={`w-full text-left card p-3 hover:border-line-strong transition cursor-grab active:cursor-grabbing select-none ${dragging ? 'opacity-40' : ''} ${pending ? 'animate-pulse' : ''}`}>
      <p className="text-sm font-semibold text-fg truncate">{a.company}</p>
      <p className="text-xs text-muted truncate">{a.title}</p>
      <div className="flex flex-wrap gap-1 mt-2">
        {soon && <Badge tone="primary"><LuCalendarClock /> {formatDateTime(a.interviewAt)}</Badge>}
        {a.resumeVersion && <Badge title="Resume version"><LuFileText /> {a.resumeVersion.name}</Badge>}
        {a.location && <Badge><LuMapPin /> {a.location}</Badge>}
      </div>
      <p className="text-[11px] text-subtle mt-2">{a.appliedAt ? `Applied ${formatDate(a.appliedAt)}` : `Added ${timeAgo(a.createdAt)}`}</p>
    </button>
  );
}

function Details({ a, onEdit, onDelete, onStatus }) {
  return (
    <div className="space-y-4 text-sm">
      <div className="flex flex-wrap items-center gap-2">
        <Select value={a.status} onChange={(e) => onStatus(a, e.target.value)} className="w-auto" aria-label="Status">{STATUSES.map(([v, l]) => <option key={v} value={v}>{l}</option>)}</Select>
        {safeHref(a.jobUrl) && <a href={safeHref(a.jobUrl)} target="_blank" rel="noopener noreferrer" className="btn-secondary btn-sm"><LuExternalLink /> Posting</a>}
        <button type="button" className="btn-secondary btn-sm" onClick={onEdit}><LuPencil /> Edit</button>
        <button type="button" className="btn-ghost btn-sm text-red-600" onClick={onDelete}><LuTrash2 /> Delete</button>
      </div>
      <dl className="grid grid-cols-2 gap-3">
        {[['Location', a.location], ['Applied', formatDate(a.appliedAt)], ['Interview', formatDateTime(a.interviewAt)], ['Follow-up', formatDate(a.followUpAt)],
          ['Salary', a.salaryMin || a.salaryMax ? `${a.salaryMin ?? '?'}–${a.salaryMax ?? '?'} ${a.currency}` : ''], ['Resume', a.resume ? `${a.resume.title || 'Resume'}${a.resumeVersion ? ` · ${a.resumeVersion.name}` : ''}` : ''], ['Cover letter', a.coverLetter?.title]]
          .map(([k, v]) => <div key={k}><dt className="text-xs text-muted">{k}</dt><dd className="text-fg">{v || '—'}</dd></div>)}
      </dl>
      {a.notes && <div><p className="text-xs text-muted mb-1">Notes</p><p className="whitespace-pre-wrap">{a.notes}</p></div>}
      <div>
        <p className="text-xs text-muted mb-2 flex items-center gap-1"><LuHistory /> Status history</p>
        <ol className="relative border-l border-line ml-1.5 space-y-2.5">
          {[...a.statusHistory].reverse().map((h, i) => (
            <li key={i} className="ml-4"><span className="absolute -left-[5px] mt-1.5 w-2.5 h-2.5 rounded-full bg-primary" /><p><Badge tone={TONE[h.status]}>{LABEL[h.status]}</Badge> <span className="text-xs text-muted">{formatDateTime(h.at)}</span></p>{h.note && <p className="text-xs text-muted mt-0.5">{h.note}</p>}</li>
          ))}
        </ol>
      </div>
      {a.jobDescription && <details><summary className="cursor-pointer text-muted">Job description</summary><pre className="whitespace-pre-wrap font-sans text-xs mt-2 max-h-60 overflow-auto custom-scrollbar">{a.jobDescription}</pre></details>}
    </div>
  );
}

const Applications = () => {
  const [view, setView] = useState(() => { try { return localStorage.getItem('cvibe:apps-view') || 'board'; } catch { return 'board'; } });
  const [q, setQ] = useState('');
  const [status, setStatus] = useState('');
  const [sort, setSort] = useState('updated');
  const url = `${API_PATHS.APPLICATIONS.LIST}?sort=${sort}${q ? `&q=${encodeURIComponent(q)}` : ''}${status ? `&status=${status}` : ''}`;
  const { data, loading, error, reload, setData } = useFetch(url);
  const [formOpen, setFormOpen] = useState(false);
  const [editing, setEditing] = useState(null);
  const [selected, setSelected] = useState(null);
  const [toDelete, setToDelete] = useState(null);
  const [pending, setPending] = useState(() => new Set());
  const [announce, setAnnounce] = useState('');
  const boardRef = useRef(null);

  const setViewPersist = (v) => { setView(v); try { localStorage.setItem('cvibe:apps-view', v); } catch { /* ignore */ } };

  const stats = useMemo(() => {
    const all = data || [];
    const submitted = all.filter((a) => a.status !== 'saved').length;
    const active = all.filter((a) => ['applied', 'assessment', 'interview', 'shortlisted'].includes(a.status)).length;
    const interviews = all.filter((a) => ['interview', 'shortlisted', 'offer'].includes(a.status) || a.statusHistory.some((h) => ['interview', 'shortlisted', 'offer'].includes(h.status))).length;
    const offers = all.filter((a) => a.status === 'offer').length;
    return { total: all.length, submitted, active, interviews, offers };
  }, [data]);

  // Optimistic status change. Only the moved card is reverted if the save fails, and a card with a
  // save in flight ignores further moves, so a double drop never sends duplicate updates.
  const changeStatus = async (a, next) => {
    if (a.status === next || pending.has(a.id)) return;
    const before = a.status;
    setPending((p) => new Set(p).add(a.id));
    setData((list) => list.map((x) => (x.id === a.id ? { ...x, status: next } : x)));
    try {
      const r = await axiosInstance.patch(API_PATHS.APPLICATIONS.ONE(a.id), { status: next });
      setData((list) => list.map((x) => (x.id === a.id ? r.data.data : x)));
      if (selected?.id === a.id) setSelected(r.data.data);
      setAnnounce(`Moved ${a.company} to ${LABEL[next]}.`);
      toast.success(`Moved to ${LABEL[next]}`);
    } catch (err) {
      setData((list) => list.map((x) => (x.id === a.id ? { ...x, status: before } : x)));
      setAnnounce(`Could not move ${a.company}. It stays in ${LABEL[before]}.`);
      toast.error(`Couldn't move ${a.company}: ${getErrorMessage(err)}`);
    } finally {
      setPending((p) => { const n = new Set(p); n.delete(a.id); return n; });
    }
  };
  const { drag, cardProps } = useBoardDrag({ boardRef, onMove: (id, status) => { const a = data.find((x) => x.id === id); if (a) changeStatus(a, status); } });
  const keyMove = (a, dir) => {
    const i = ORDER.indexOf(a.status) + dir;
    if (i >= 0 && i < ORDER.length) changeStatus(a, ORDER[i]).then(() => document.querySelector(`[data-app-id="${a.id}"]`)?.focus());
  };
  const remove = async () => {
    try { await axiosInstance.delete(API_PATHS.APPLICATIONS.ONE(toDelete.id)); toast.success('Application deleted'); setToDelete(null); setSelected(null); reload(); } catch (err) { toast.error(getErrorMessage(err)); }
  };

  const hasFilters = q || status;
  return (
    <DashboardLayout wide>
      <PageHeader title="Applications" description="Track every opportunity from saved to offer. Drag cards between columns (on touch screens, press and hold a card first) or use Alt + arrow keys."
        actions={<button type="button" className="btn-primary" onClick={() => { setEditing(null); setFormOpen(true); }}><LuPlus /> Add application</button>} />

      <div className="grid grid-cols-2 sm:grid-cols-5 gap-3 mb-4">
        {[['Total', stats.total], ['Submitted', stats.submitted], ['Active', stats.active], ['Reached interview', stats.interviews], ['Offers', stats.offers]].map(([l, v]) => (
          <div key={l} className="card px-4 py-3"><p className="text-xs text-muted">{l}</p><p className="text-xl font-display font-bold tabular-nums">{v}</p></div>
        ))}
      </div>

      <div className="flex flex-col sm:flex-row gap-2 mb-4">
        <div className="relative flex-1"><LuSearch className="absolute left-3 top-1/2 -translate-y-1/2 text-subtle" /><input className="input pl-9" placeholder="Search company, title, location, notes" value={q} onChange={(e) => setQ(e.target.value)} /></div>
        <Select value={status} onChange={(e) => setStatus(e.target.value)} className="sm:w-44" aria-label="Filter by status"><option value="">All statuses</option>{STATUSES.map(([v, l]) => <option key={v} value={v}>{l}</option>)}</Select>
        <Select value={sort} onChange={(e) => setSort(e.target.value)} className="sm:w-48" aria-label="Sort">{SORTS.map(([v, l]) => <option key={v} value={v}>{l}</option>)}</Select>
        <div className="flex rounded-lg border border-line p-0.5 bg-surface">
          <button type="button" className={`btn-sm btn ${view === 'board' ? 'bg-surface-2 text-fg' : 'text-muted'}`} onClick={() => setViewPersist('board')} aria-pressed={view === 'board'}><LuKanban /> Board</button>
          <button type="button" className={`btn-sm btn ${view === 'table' ? 'bg-surface-2 text-fg' : 'text-muted'}`} onClick={() => setViewPersist('table')} aria-pressed={view === 'table'}><LuTable2 /> Table</button>
        </div>
      </div>

      {error && <ErrorState message={error} onRetry={reload} />}
      {loading && !data && <div className="grid grid-cols-4 gap-3">{[0, 1, 2, 3].map((i) => <Skeleton key={i} className="h-64" />)}</div>}
      {data && !data.length && !hasFilters && (
        <EmptyState icon={<LuKanban />} title="No applications yet" description="Add jobs you've saved or applied to. Link the exact resume version and cover letter you sent so you can compare what works."
          action={<button type="button" className="btn-primary" onClick={() => setFormOpen(true)}><LuPlus /> Add application</button>} />
      )}
      {data && !data.length && hasFilters && <p className="text-sm text-muted py-10 text-center">No applications match these filters.</p>}

      {data?.length > 0 && view === 'board' && (
        <div ref={boardRef} className="flex gap-3 overflow-x-auto custom-scrollbar pb-3 -mx-1 px-1" role="list" aria-label="Application board">
          {STATUSES.filter(([s]) => !status || s === status).map(([s, label]) => {
            const items = data.filter((a) => a.status === s);
            const target = drag && drag.over === s && drag.from !== s;
            return (
              <div key={s} data-status={s} role="listitem" aria-label={`${label} column, ${items.length} applications`} className={`w-64 shrink-0 rounded-xl border p-2 transition ${target ? 'border-primary bg-primary/5 ring-2 ring-[var(--ring)]' : 'border-line bg-surface-2/50'}`}>
                <div className="flex items-center justify-between px-1.5 py-1 mb-1"><span className="text-xs font-semibold text-fg">{label}</span><span className="text-xs text-subtle tabular-nums">{items.length}</span></div>
                <div className="space-y-2 min-h-16">{items.map((a) => <AppCard key={a.id} a={a} onOpen={setSelected} dragProps={cardProps(a, s, `${a.company} · ${a.title}`)} onKeyMove={keyMove} pending={pending.has(a.id)} dragging={drag?.id === a.id} />)}</div>
              </div>
            );
          })}
        </div>
      )}

      {drag && <div aria-hidden="true" className="fixed z-50 pointer-events-none card px-3 py-2 text-sm font-medium shadow-xl rotate-2" style={{ left: drag.x + 12, top: drag.y + 12, maxWidth: 240 }}>{drag.label}</div>}
      <p className="sr-only" aria-live="polite">{announce}</p>

      {data?.length > 0 && view === 'table' && (
        <div className="card overflow-x-auto custom-scrollbar">
          <table className="w-full text-sm">
            <thead><tr className="text-left text-xs text-muted border-b border-line">{['Company', 'Role', 'Status', 'Applied', 'Interview', 'Resume version', ''].map((h) => <th key={h} className="px-4 py-2.5 font-medium">{h}</th>)}</tr></thead>
            <tbody>
              {data.map((a) => (
                <tr key={a.id} className="border-b border-line last:border-0 hover:bg-surface-2/60">
                  <td className="px-4 py-2.5 font-medium"><button type="button" className="hover:text-primary text-left" onClick={() => setSelected(a)}>{a.company}</button></td>
                  <td className="px-4 py-2.5 text-muted">{a.title}</td>
                  <td className="px-4 py-2.5"><Select value={a.status} onChange={(e) => changeStatus(a, e.target.value)} className="py-1 w-36" aria-label={`Status for ${a.company}`}>{STATUSES.map(([v, l]) => <option key={v} value={v}>{l}</option>)}</Select></td>
                  <td className="px-4 py-2.5 text-muted whitespace-nowrap">{formatDate(a.appliedAt) || '—'}</td>
                  <td className="px-4 py-2.5 text-muted whitespace-nowrap">{formatDateTime(a.interviewAt) || '—'}</td>
                  <td className="px-4 py-2.5 text-muted">{a.resumeVersion?.name || (a.resume ? 'Latest' : '—')}</td>
                  <td className="px-4 py-2.5 text-right"><button type="button" className="btn-ghost btn-sm" onClick={() => { setEditing(a); setFormOpen(true); }} aria-label="Edit"><LuPencil /></button></td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}

      <Modal isOpen={formOpen} onClose={() => setFormOpen(false)} title={editing ? 'Edit application' : 'Add application'} size="xl">
        {formOpen && <ApplicationForm application={editing} onCancel={() => setFormOpen(false)} onSaved={(a) => { setFormOpen(false); if (selected?.id === a.id) setSelected(a); reload(); }} />}
      </Modal>
      <Modal isOpen={Boolean(selected)} onClose={() => setSelected(null)} title={selected ? `${selected.company} — ${selected.title}` : ''} size="lg">
        {selected && <Details a={selected} onStatus={changeStatus} onEdit={() => { setEditing(selected); setSelected(null); setFormOpen(true); }} onDelete={() => setToDelete(selected)} />}
      </Modal>
      <ConfirmDialog open={Boolean(toDelete)} danger title="Delete application?" confirmText="Delete" onCancel={() => setToDelete(null)} onConfirm={remove} message={`${toDelete?.company} — ${toDelete?.title} and its history will be permanently deleted.`} />
    </DashboardLayout>
  );
};

export default Applications;
