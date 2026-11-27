import React, { useState } from 'react';
import toast from 'react-hot-toast';
import { LuShieldCheck, LuCheck, LuX, LuExternalLink } from 'react-icons/lu';
import DashboardLayout from '../../components/layouts/DashboardLayout';
import useFetch from '../../hooks/useFetch';
import axiosInstance from '../../components/utils/axiosInstance';
import { API_PATHS } from '../../components/utils/apiPaths';
import { getErrorMessage, timeAgo } from '../../components/utils/helper';
import { PageHeader, EmptyState, Badge, Callout, Select, Textarea, Skeleton } from '../../components/ui';
import Tabs from '../../components/Tabs';
import ModerationPanel from './ModerationPanel';
import ContactInbox from './ContactInbox';
import EmailPanel from './EmailPanel';

const STATUS_TONE = { pending: 'warn', verified: 'good', rejected: 'bad', unverified: 'neutral' };

function Signal({ ok, children }) {
  return <span className={`inline-flex items-center gap-1 text-xs ${ok ? 'text-emerald-600 dark:text-emerald-400' : 'text-amber-600 dark:text-amber-400'}`}>{ok ? <LuCheck aria-hidden="true" /> : <LuX aria-hidden="true" />}{children}</span>;
}

function Recruiters({ onChange }) {
  const [status, setStatus] = useState('pending');
  const { data, loading, error, reload } = useFetch(`${API_PATHS.ADMIN.RECRUITERS}${status ? `?status=${status}` : ''}`);
  const [notes, setNotes] = useState({});
  const decide = async (r, decision) => {
    if (decision === 'rejected' && !(notes[r.id] || '').trim()) { toast.error('Add a note so the recruiter knows what to fix.'); return; }
    try {
      await axiosInstance.post(API_PATHS.ADMIN.VERIFY(r.id), { status: decision, note: notes[r.id] || '' });
      toast.success(decision === 'verified' ? `${r.name} verified` : 'Request rejected');
      reload(); onChange();
    } catch (err) { toast.error(getErrorMessage(err)); }
  };
  return (
    <div className="space-y-3">
      <div className="flex items-center gap-2">
        <label htmlFor="rstatus" className="text-sm text-muted">Show</label>
        <Select id="rstatus" className="w-44" value={status} onChange={(e) => setStatus(e.target.value)}>
          <option value="pending">Pending review</option><option value="verified">Verified</option><option value="rejected">Rejected</option><option value="unverified">Not submitted</option><option value="">All recruiters</option>
        </Select>
      </div>
      {error && <Callout tone="warn">{error}</Callout>}
      {loading && !data && <Skeleton className="h-28" />}
      {data && !data.length && <EmptyState icon={<LuShieldCheck />} title="Nothing to review" description="Recruiter verification requests will appear here." />}
      {data?.map((r) => (
        <div key={r.id} className="card p-4 space-y-2">
          <div className="flex flex-wrap items-start justify-between gap-2">
            <div>
              <p className="font-semibold">{r.name} <span className="font-normal text-muted">· {r.title || 'Recruiter'} at {r.company || '—'}</span></p>
              <p className="text-xs text-muted">{r.email} · joined {timeAgo(r.createdAt)}{r.requestedAt && ` · requested ${timeAgo(r.requestedAt)}`}</p>
            </div>
            <Badge tone={STATUS_TONE[r.status]}>{r.status}</Badge>
          </div>
          <div className="flex flex-wrap gap-x-4 gap-y-1 text-sm">
            {r.website && <a className="link inline-flex items-center gap-1" href={r.website} target="_blank" rel="noopener noreferrer nofollow">{r.signals.siteDomain || r.website} <LuExternalLink aria-hidden="true" /></a>}
            {r.linkedin && <a className="link inline-flex items-center gap-1" href={r.linkedin} target="_blank" rel="noopener noreferrer nofollow">LinkedIn <LuExternalLink aria-hidden="true" /></a>}
          </div>
          <div className="flex flex-wrap gap-x-4 gap-y-1">
            <Signal ok={r.signals.domainMatch}>{r.signals.domainMatch ? `Email domain matches ${r.signals.siteDomain}` : `Email domain (${r.signals.emailDomain}) does not match the website`}</Signal>
            {r.signals.freeEmail && <Signal ok={false}>Free email provider</Signal>}
          </div>
          <p className="text-xs text-subtle">A matching domain is a helpful signal, not proof. Check the website and profile before approving.</p>
          {r.message && <p className="text-sm whitespace-pre-wrap border-l-2 border-line pl-3">{r.message}</p>}
          {r.note && <p className="text-xs text-muted">Last note: {r.note}</p>}
          {r.status !== 'verified' && r.status !== 'unverified' && (
            <div className="space-y-2 pt-1">
              <Textarea rows={2} placeholder="Note to the recruiter (required when rejecting)" value={notes[r.id] || ''} onChange={(e) => setNotes({ ...notes, [r.id]: e.target.value })} maxLength={500} />
              <div className="flex justify-end gap-2">
                <button type="button" className="btn-secondary btn-sm" onClick={() => decide(r, 'rejected')}><LuX /> Reject</button>
                <button type="button" className="btn-primary btn-sm" onClick={() => decide(r, 'verified')}><LuCheck /> Verify employer</button>
              </div>
            </div>
          )}
          {r.status === 'verified' && <div className="flex justify-end"><button type="button" className="btn-secondary btn-sm" onClick={() => decide(r, 'rejected')}>Revoke verification</button></div>}
        </div>
      ))}
    </div>
  );
}

const Admin = () => {
  const overview = useFetch(API_PATHS.ADMIN.OVERVIEW);
  const o = overview.data;
  const [tab, setTab] = useState('Employer verification');
  const tabs = [
    { label: 'Employer verification', count: o?.pendingRecruiters || null },
    { label: 'Moderation', count: o?.openReports || null },
    { label: 'Contact inbox', count: o?.newMessages || null },
    { label: 'Email' },
  ];
  return (
    <DashboardLayout>
      <PageHeader title="Admin" description="Verify recruiters, moderate reports, answer contact messages and check email delivery." />
      {o && (
        <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-3 mb-4">
          {[['Candidates', o.users], ['Recruiters', o.recruiters], ['Pending verification', o.pendingRecruiters], ['Open reports', o.openReports], ['Unread messages', o.newMessages], ['Suspended', o.suspendedUsers]].map(([label, n]) => (
            <div key={label} className="card p-3"><p className="text-xs text-muted">{label}</p><p className="text-xl font-semibold tabular-nums">{n}</p></div>
          ))}
        </div>
      )}
      <Tabs tabs={tabs} activeTab={tab} setActiveTab={setTab} className="mb-4" />
      {tab === 'Employer verification' && <Recruiters onChange={overview.reload} />}
      {tab === 'Moderation' && <ModerationPanel onChange={overview.reload} />}
      {tab === 'Contact inbox' && <ContactInbox onChange={overview.reload} />}
      {tab === 'Email' && <EmailPanel />}
    </DashboardLayout>
  );
};

export default Admin;
