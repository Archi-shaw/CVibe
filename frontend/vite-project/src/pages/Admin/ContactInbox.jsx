import React, { useState } from 'react';
import toast from 'react-hot-toast';
import { LuInbox, LuSearch, LuArchive, LuMail, LuMailOpen } from 'react-icons/lu';
import useFetch from '../../hooks/useFetch';
import axiosInstance from '../../components/utils/axiosInstance';
import { API_PATHS } from '../../components/utils/apiPaths';
import { getErrorMessage, timeAgo, formatDateTime } from '../../components/utils/helper';
import { EmptyState, Badge, Callout, Select, Textarea, Skeleton, Spinner } from '../../components/ui';

const RESPONSE = { pending: ['Awaiting reply', 'warn'], responded: ['Responded', 'good'], 'not-needed': ['No reply needed', 'neutral'] };
const TOPICS = ['general', 'support', 'feedback', 'privacy', 'partnership'];

function MessageDetail({ id, onChanged }) {
  const m = useFetch(API_PATHS.ADMIN.MESSAGE(id));
  const [note, setNote] = useState(null);
  const [busy, setBusy] = useState(false);
  const patch = async (body, msg) => {
    setBusy(true);
    try { const r = await axiosInstance.patch(API_PATHS.ADMIN.MESSAGE(id), body); m.setData(r.data.data); toast.success(msg); onChanged(); } catch (err) { toast.error(getErrorMessage(err)); } finally { setBusy(false); }
  };
  if (m.error) return <Callout tone="warn">{m.error}</Callout>;
  if (!m.data) return <Skeleton className="h-48" />;
  const d = m.data;
  return (
    <div className="card p-4 space-y-3" aria-live="polite">
      <div className="flex flex-wrap items-start justify-between gap-2">
        <div><p className="font-semibold">{d.name} <span className="font-normal text-muted">&lt;{d.email}&gt;</span></p><p className="text-xs text-muted">{d.topic} · received {formatDateTime(d.createdAt)}{d.fromUser && ' · signed-in user'}{d.respondedAt && ` · responded ${formatDateTime(d.respondedAt)}`}</p></div>
        <Badge tone={RESPONSE[d.responseStatus][1]}>{RESPONSE[d.responseStatus][0]}</Badge>
      </div>
      <p className="text-sm whitespace-pre-wrap rounded-lg bg-surface-2 p-3">{d.message}</p>
      <div className="flex flex-wrap gap-2">
        <a className="btn-primary btn-sm" href={`mailto:${d.email}?subject=${encodeURIComponent(`Re: your CVibe message (${d.topic})`)}`}><LuMail /> Reply by email</a>
        <Select aria-label="Response status" className="w-48" value={d.responseStatus} disabled={busy} onChange={(e) => patch({ responseStatus: e.target.value }, 'Response status updated')}>{Object.entries(RESPONSE).map(([v, [l]]) => <option key={v} value={v}>{l}</option>)}</Select>
        <button type="button" className="btn-secondary btn-sm" disabled={busy} onClick={() => patch({ read: !d.read }, d.read ? 'Marked unread' : 'Marked read')}>{d.read ? <LuMail /> : <LuMailOpen />} {d.read ? 'Mark unread' : 'Mark read'}</button>
        <button type="button" className="btn-secondary btn-sm" disabled={busy} onClick={() => patch({ archived: !d.archived }, d.archived ? 'Moved to inbox' : 'Archived')}><LuArchive /> {d.archived ? 'Unarchive' : 'Archive'}</button>
      </div>
      <div>
        <Textarea rows={2} value={note ?? d.adminNote} onChange={(e) => setNote(e.target.value)} maxLength={1000} placeholder="Internal note (only admins see this)" aria-label="Internal note" />
        {note !== null && note !== d.adminNote && <button type="button" className="btn-secondary btn-sm mt-2" disabled={busy} onClick={() => patch({ adminNote: note }, 'Note saved').then(() => setNote(null))}>{busy && <Spinner />} Save note</button>}
      </div>
    </div>
  );
}

export default function ContactInbox({ onChange }) {
  const [filters, setFilters] = useState({ box: 'inbox', read: '', response: '', topic: '' });
  const [search, setSearch] = useState('');
  const [q, setQ] = useState('');
  const [selected, setSelected] = useState(null);
  const qs = new URLSearchParams(Object.entries({ ...filters, q }).filter(([, v]) => v)).toString();
  const list = useFetch(`${API_PATHS.ADMIN.MESSAGES}?${qs}`);
  const set = (k) => (e) => { setFilters({ ...filters, [k]: e.target.value }); setSelected(null); };
  const counts = list.meta?.counts;
  return (
    <div className="space-y-3">
      <form className="flex flex-wrap items-end gap-2" onSubmit={(e) => { e.preventDefault(); setQ(search.trim()); setSelected(null); }}>
        <Select aria-label="Mailbox" className="w-40" value={filters.box} onChange={set('box')}><option value="inbox">Inbox{counts ? ` (${counts.inbox})` : ''}</option><option value="archived">Archived{counts ? ` (${counts.archived})` : ''}</option></Select>
        <Select aria-label="Read state" className="w-32" value={filters.read} onChange={set('read')}><option value="">All</option><option value="unread">Unread</option><option value="read">Read</option></Select>
        <Select aria-label="Response status filter" className="w-44" value={filters.response} onChange={set('response')}><option value="">Any response status</option>{Object.entries(RESPONSE).map(([v, [l]]) => <option key={v} value={v}>{l}</option>)}</Select>
        <Select aria-label="Topic" className="w-36" value={filters.topic} onChange={set('topic')}><option value="">All topics</option>{TOPICS.map((t) => <option key={t} value={t}>{t}</option>)}</Select>
        <div className="relative flex-1 min-w-[12rem]"><LuSearch className="absolute left-3 top-1/2 -translate-y-1/2 text-subtle" /><input className="input pl-9" placeholder="Search name, email or message" value={search} onChange={(e) => setSearch(e.target.value)} aria-label="Search messages" /></div>
        <button type="submit" className="btn-secondary">Search</button>
      </form>
      {list.error && <Callout tone="warn">{list.error}</Callout>}
      {list.loading && !list.data && <Skeleton className="h-24" />}
      {list.data && !list.data.length && <EmptyState icon={<LuInbox />} title={filters.box === 'archived' ? 'No archived messages' : 'Inbox zero'} description="Messages from the contact form appear here." />}
      {list.data?.length > 0 && (
        <div className="grid lg:grid-cols-[minmax(0,2fr)_minmax(0,3fr)] gap-3 items-start">
          <ul className="card divide-y divide-line">
            {list.data.map((m) => (
              <li key={m.id}>
                <button type="button" onClick={() => { setSelected(m.id); if (!m.read) { list.setData((items) => items.map((x) => (x.id === m.id ? { ...x, read: true } : x))); setTimeout(onChange, 300); } }} aria-current={selected === m.id} className={`w-full text-left p-3 hover:bg-surface-2 ${selected === m.id ? 'bg-primary/5' : ''}`}>
                  <div className="flex items-center gap-2">{!m.read && <span className="w-2 h-2 rounded-full bg-primary shrink-0" aria-label="Unread" />}<span className={`text-sm truncate ${m.read ? '' : 'font-semibold'}`}>{m.name}</span><span className="text-xs text-subtle ml-auto shrink-0">{timeAgo(m.createdAt)}</span></div>
                  <p className="text-xs text-muted truncate mt-0.5">{m.topic} · {m.preview}</p>
                  <Badge className="mt-1" tone={RESPONSE[m.responseStatus][1]}>{RESPONSE[m.responseStatus][0]}</Badge>
                </button>
              </li>
            ))}
          </ul>
          <div>{selected ? <MessageDetail key={selected} id={selected} onChanged={() => { list.reload(); onChange(); }} /> : <p className="text-sm text-muted p-4">Select a message to read it. Opening a message marks it read.</p>}</div>
        </div>
      )}
    </div>
  );
}
