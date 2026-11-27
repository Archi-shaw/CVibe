import React, { useState } from 'react';
import { Link } from 'react-router-dom';
import toast from 'react-hot-toast';
import { LuFlag, LuSearch, LuExternalLink } from 'react-icons/lu';
import useFetch from '../../hooks/useFetch';
import axiosInstance from '../../components/utils/axiosInstance';
import { API_PATHS } from '../../components/utils/apiPaths';
import { getErrorMessage, timeAgo, formatDateTime } from '../../components/utils/helper';
import { EmptyState, Badge, Callout, Select, Textarea, Skeleton, Spinner } from '../../components/ui';
import Modal from '../../components/Modal';

const TYPE_LABEL = { post: 'Post', comment: 'Comment', user: 'User' };
const STATE_TONE = { visible: 'neutral', hidden: 'bad', active: 'neutral', suspended: 'bad', deleted: 'warn' };
const ACTION_LABEL = { hide: 'Hide', restore: 'Restore', resolve: 'Mark resolved', dismiss: 'Dismiss reports', suspend: 'Suspend', unsuspend: 'Lift suspension', 'auto-hide': 'Hidden automatically' };

function actionsFor(type, state) {
  if (type === 'user') return state === 'suspended' ? ['unsuspend'] : ['suspend', 'dismiss', 'resolve'];
  return state === 'hidden' ? ['restore', 'resolve', 'suspend'] : ['hide', 'dismiss', 'resolve', 'suspend'];
}

function ReportReview({ item, onClose, onChanged }) {
  const detail = useFetch(API_PATHS.ADMIN.REPORT(item.targetType, item.targetId));
  const [note, setNote] = useState('');
  const [busy, setBusy] = useState(null);
  const d = detail.data;
  const act = async (action) => {
    if (action === 'suspend' && !note.trim()) { toast.error('Add a note explaining the suspension.'); return; }
    setBusy(action);
    try {
      const r = await axiosInstance.post(API_PATHS.ADMIN.REPORT_ACTION(item.targetType, item.targetId), { action, note });
      toast.success(`${ACTION_LABEL[action]} done${r.data.data.reportsClosed ? ` · ${r.data.data.reportsClosed} report(s) closed` : ''}`);
      setNote(''); detail.reload(); onChanged();
    } catch (err) { toast.error(getErrorMessage(err)); } finally { setBusy(null); }
  };
  return (
    <Modal isOpen onClose={onClose} title={`Review ${TYPE_LABEL[item.targetType].toLowerCase()}`} size="xl">
      {detail.error && <Callout tone="warn">{detail.error}</Callout>}
      {!d && !detail.error && <Skeleton className="h-40" />}
      {d && (
        <div className="space-y-5">
          <section>
            <div className="flex flex-wrap items-center gap-2 mb-1.5"><Badge>{TYPE_LABEL[d.targetType]}</Badge>{d.target && <Badge tone={STATE_TONE[d.target.state]}>{d.target.state}</Badge>}</div>
            {!d.target && <p className="text-sm text-muted">This content or account no longer exists.</p>}
            {d.target && d.targetType === 'post' && <div className="rounded-lg border border-line p-3"><p className="font-medium">{d.target.title}</p>{d.target.question && <p className="text-sm text-muted mt-1 whitespace-pre-wrap">{d.target.question}</p>}<p className="text-xs text-subtle mt-2">By {d.target.authorName}{d.target.anonymous && ' (shown as Anonymous)'} · {formatDateTime(d.target.createdAt)} · <Link className="link inline-flex items-center gap-1" to={d.target.link}>Open thread <LuExternalLink /></Link></p></div>}
            {d.target && d.targetType === 'comment' && <div className="rounded-lg border border-line p-3"><p className="text-sm whitespace-pre-wrap">{d.target.body}</p><p className="text-xs text-subtle mt-2">By {d.target.authorName} on “{d.target.postTitle}” · {formatDateTime(d.target.createdAt)} · <Link className="link" to={d.target.link}>Open thread</Link></p></div>}
            {d.target && d.targetType === 'user' && <div className="rounded-lg border border-line p-3 text-sm"><p className="font-medium">{d.target.name} <span className="font-normal text-muted">&lt;{d.target.email}&gt;</span></p><p className="text-xs text-muted">Role: {d.target.role}{d.target.company && ` · ${d.target.company}`}{d.target.verificationStatus && ` · employer ${d.target.verificationStatus}`} · joined {formatDateTime(d.target.createdAt)}</p>{d.target.suspension?.reason && <p className="text-xs text-red-600 mt-1">Suspended: {d.target.suspension.reason}</p>}</div>}
          </section>
          <section>
            <p className="text-sm font-semibold mb-1.5">Reports ({d.reports.length})</p>
            <ul className="divide-y divide-line rounded-lg border border-line">{d.reports.map((r) => (
              <li key={r.id} className="p-2.5 text-sm">
                <div className="flex flex-wrap items-center gap-2"><Badge tone="warn">{r.category}</Badge><Badge tone={r.status === 'open' ? 'primary' : 'neutral'}>{r.status}</Badge><span className="text-xs text-muted">{r.reporter ? `${r.reporter.name} <${r.reporter.email}>` : 'Deleted user'} · {timeAgo(r.createdAt)}</span></div>
                <p className="mt-1">{r.reason}</p>
                {r.resolution && <p className="text-xs text-subtle mt-0.5">Closed: {r.resolution.action}{r.resolution.note && ` — ${r.resolution.note}`}</p>}
              </li>
            ))}</ul>
          </section>
          <section>
            <p className="text-sm font-semibold mb-1.5">History</p>
            {d.history.length ? <ol className="space-y-1 text-sm">{d.history.map((h, i) => <li key={i}><span className="font-medium">{ACTION_LABEL[h.action] || h.action}</span> <span className="text-xs text-muted">by {h.by} · {formatDateTime(h.at)}{h.reportCount ? ` · ${h.reportCount} report(s)` : ''}</span>{h.note && <p className="text-xs text-muted">“{h.note}”</p>}</li>)}</ol> : <p className="text-sm text-muted">No actions yet.</p>}
          </section>
          {d.target && (
            <section className="space-y-2 border-t border-line pt-4">
              <Textarea rows={2} value={note} onChange={(e) => setNote(e.target.value)} maxLength={500} placeholder="Note for the record (required to suspend; shown to the author when content is hidden)" aria-label="Moderation note" />
              <div className="flex flex-wrap gap-2 justify-end">
                {actionsFor(d.targetType, d.target.state).map((a) => (
                  <button key={a} type="button" className={a === 'hide' || a === 'suspend' ? 'btn-danger btn-sm' : 'btn-secondary btn-sm'} disabled={Boolean(busy)} onClick={() => act(a)}>
                    {busy === a && <Spinner />}{a === 'suspend' && d.targetType !== 'user' ? 'Suspend author' : ACTION_LABEL[a]}
                  </button>
                ))}
              </div>
            </section>
          )}
        </div>
      )}
    </Modal>
  );
}

export default function ModerationPanel({ onChange }) {
  const [status, setStatus] = useState('open');
  const [type, setType] = useState('');
  const [search, setSearch] = useState('');
  const [q, setQ] = useState('');
  const [selected, setSelected] = useState(null);
  const qs = new URLSearchParams(Object.entries({ status, type, q }).filter(([, v]) => v)).toString();
  const { data, loading, error, reload } = useFetch(`${API_PATHS.ADMIN.REPORTS}?${qs}`);
  return (
    <div className="space-y-3">
      <form className="flex flex-wrap items-end gap-2" onSubmit={(e) => { e.preventDefault(); setQ(search.trim()); }}>
        <Select aria-label="Report status" className="w-40" value={status} onChange={(e) => setStatus(e.target.value)}><option value="open">Open</option><option value="resolved">Resolved</option><option value="dismissed">Dismissed</option><option value="all">All</option></Select>
        <Select aria-label="Reported item type" className="w-40" value={type} onChange={(e) => setType(e.target.value)}><option value="">Posts, comments and users</option><option value="post">Posts</option><option value="comment">Comments</option><option value="user">Users</option></Select>
        <div className="relative flex-1 min-w-[12rem]"><LuSearch className="absolute left-3 top-1/2 -translate-y-1/2 text-subtle" /><input className="input pl-9" placeholder="Search content, reasons or owners" value={search} onChange={(e) => setSearch(e.target.value)} aria-label="Search reports" /></div>
        <button type="submit" className="btn-secondary">Search</button>
      </form>
      <p className="text-xs text-muted">Posts and comments are hidden automatically after 3 reports. Hiding notifies the author; every action is recorded.</p>
      {error && <Callout tone="warn">{error}</Callout>}
      {loading && !data && <Skeleton className="h-24" />}
      {data && !data.length && <EmptyState icon={<LuFlag />} title={status === 'open' ? 'No open reports' : 'Nothing here'} description="Reported posts, comments and users appear here." />}
      <ul className="space-y-2">
        {data?.map((r) => (
          <li key={`${r.targetType}:${r.targetId}`} className="card p-3.5 flex flex-col sm:flex-row sm:items-center gap-3">
            <div className="flex-1 min-w-0">
              <div className="flex flex-wrap items-center gap-1.5"><Badge>{TYPE_LABEL[r.targetType]}</Badge><Badge tone={STATE_TONE[r.state]}>{r.state}</Badge>{r.categories.map((c) => <Badge key={c} tone="warn">{c}</Badge>)}</div>
              <p className="font-medium mt-1 truncate">{r.summary}</p>
              <p className="text-xs text-muted truncate">{r.reportCount} report{r.reportCount === 1 ? '' : 's'} · latest “{r.latestReason}” · {timeAgo(r.lastReportedAt)}{r.owner && ` · owner ${r.owner.name}`}</p>
            </div>
            <button type="button" className="btn-primary btn-sm self-start sm:self-center" onClick={() => setSelected(r)}>Review</button>
          </li>
        ))}
      </ul>
      {selected && <ReportReview item={selected} onClose={() => setSelected(null)} onChanged={() => { reload(); onChange(); }} />}
    </div>
  );
}
