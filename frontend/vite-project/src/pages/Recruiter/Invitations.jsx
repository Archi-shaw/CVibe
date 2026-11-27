import React, { useState } from 'react';
import toast from 'react-hot-toast';
import { LuInbox, LuCheck, LuX, LuShieldCheck, LuFlag } from 'react-icons/lu';
import ReportDialog from '../../components/ReportDialog';
import DashboardLayout from '../../components/layouts/DashboardLayout';
import useFetch from '../../hooks/useFetch';
import axiosInstance from '../../components/utils/axiosInstance';
import { API_PATHS } from '../../components/utils/apiPaths';
import { getErrorMessage, timeAgo, formatDateTime } from '../../components/utils/helper';
import { PageHeader, EmptyState, Badge, Textarea } from '../../components/ui';

// Candidate inbox for recruiter interview invitations.
const Invitations = () => {
  const { data, reload } = useFetch(API_PATHS.INVITATIONS.LIST);
  const [responses, setResponses] = useState({});
  const [reporting, setReporting] = useState(null);
  const respond = async (inv, status) => {
    try { await axiosInstance.post(API_PATHS.INVITATIONS.RESPOND(inv.id), { status, response: responses[inv.id] || '' }); toast.success(status === 'accepted' ? 'Accepted — the recruiter has been notified' : 'Declined'); reload(); } catch (err) { toast.error(getErrorMessage(err)); }
  };
  return (
    <DashboardLayout>
      <PageHeader title="Interview invitations" description="Invitations from recruiters who found your public portfolio. Visibility is controlled in Settings." />
      {data && !data.length && <EmptyState icon={<LuInbox />} title="No invitations" description="If you enable recruiter visibility and publish your portfolio, invitations will appear here." />}
      <div className="space-y-3 max-w-3xl">
        {data?.map((i) => (
          <div key={i.id} className="card p-4">
            <div className="flex items-start justify-between gap-3">
              <div><p className="font-semibold">{i.role} at {i.company}</p><p className="text-xs text-muted flex flex-wrap items-center gap-1">From {i.recruiter}{i.recruiterCompany && ` (${i.recruiterCompany})`} {i.recruiterVerified ? <Badge tone="good" title="An admin verified this recruiter's employer"><LuShieldCheck aria-hidden="true" /> Verified employer</Badge> : <Badge tone="warn" title="This recruiter's employer is not currently verified">Unverified</Badge>} · {timeAgo(i.createdAt)}{i.proposedTime && ` · proposed ${formatDateTime(i.proposedTime)}`}</p></div>
              <div className="flex items-center gap-1 shrink-0"><Badge tone={i.status === 'accepted' ? 'good' : i.status === 'declined' ? 'bad' : 'primary'}>{i.status}</Badge><button type="button" className="btn-ghost btn-sm" onClick={() => setReporting(i)} aria-label={`Report ${i.recruiter}`} title="Report this recruiter"><LuFlag /></button></div>
            </div>
            <p className="text-sm mt-3 whitespace-pre-wrap">{i.message}</p>
            {i.status === 'pending' ? (
              <div className="mt-3 space-y-2">
                <Textarea rows={2} placeholder="Optional reply (e.g. your availability)" value={responses[i.id] || ''} onChange={(e) => setResponses({ ...responses, [i.id]: e.target.value })} />
                <div className="flex gap-2 justify-end"><button type="button" className="btn-secondary btn-sm" onClick={() => respond(i, 'declined')}><LuX /> Decline</button><button type="button" className="btn-primary btn-sm" onClick={() => respond(i, 'accepted')}><LuCheck /> Accept</button></div>
              </div>
            ) : i.response && <p className="text-xs text-muted mt-2">Your reply: {i.response}</p>}
          </div>
        ))}
      </div>
      {reporting && <ReportDialog url={API_PATHS.INVITATIONS.REPORT(reporting.id)} title={`Report ${reporting.recruiter}`} onClose={() => setReporting(null)} />}
    </DashboardLayout>
  );
};

export default Invitations;
