import React, { useState } from 'react';
import toast from 'react-hot-toast';
import { LuSearch, LuSend, LuBriefcase, LuShieldCheck } from 'react-icons/lu';
import DashboardLayout from '../../components/layouts/DashboardLayout';
import useFetch from '../../hooks/useFetch';
import axiosInstance from '../../components/utils/axiosInstance';
import { API_PATHS } from '../../components/utils/apiPaths';
import { getErrorMessage, timeAgo, formatDateTime } from '../../components/utils/helper';
import { PageHeader, EmptyState, Field, Textarea, Badge, Callout, Spinner } from '../../components/ui';
import Modal from '../../components/Modal';
import Tabs from '../../components/Tabs';
import PortfolioView from '../../components/Portfolio/PortfolioView';
import { useUser } from '../../context/userContext';

const STATUS_COPY = {
  unverified: { tone: 'neutral', text: 'Not verified' },
  pending: { tone: 'warn', text: 'Under review' },
  rejected: { tone: 'bad', text: 'Not approved' },
  verified: { tone: 'good', text: 'Verified employer' },
};

// Shown until an admin verifies the recruiter's employer; candidate search and contact stay locked.
function VerificationPanel({ user, onUpdated }) {
  const rp = user.recruiterProfile || {};
  const status = rp.verificationStatus || 'unverified';
  const [form, setForm] = useState({ company: rp.company || '', title: rp.title || '', website: rp.website || '', linkedin: rp.linkedin || '', verificationMessage: rp.verificationMessage || '' });
  const [busy, setBusy] = useState(false);
  const set = (k) => (e) => setForm({ ...form, [k]: e.target.value });
  const submit = async (e) => {
    e.preventDefault();
    setBusy(true);
    try {
      const res = await axiosInstance.post(API_PATHS.RECRUITER.VERIFICATION, form);
      onUpdated(res.data.data.user);
      toast.success('Submitted for review');
    } catch (err) { toast.error(getErrorMessage(err)); } finally { setBusy(false); }
  };
  return (
    <div className="card p-5 max-w-2xl space-y-4">
      <div className="flex items-center gap-2"><LuShieldCheck className="text-primary" /><h2 className="font-semibold">Employer verification</h2><Badge tone={STATUS_COPY[status].tone}>{STATUS_COPY[status].text}</Badge></div>
      <p className="text-sm text-muted">Candidates opted in to being seen by recruiters, so CVibe checks that you hire for a real organization before you can search for or contact anyone. An admin reviews your company details. Signing up with an email address on your company's domain makes this quicker.</p>
      {status === 'pending' && <Callout tone="info">Your request is under review. You'll get a notification when it's decided.</Callout>}
      {status === 'rejected' && <Callout tone="warn" title="Not approved yet">{rp.verificationNote || 'Update your details and submit again.'}</Callout>}
      {status === 'unverified' && rp.verificationNote && <Callout tone="warn">{rp.verificationNote}</Callout>}
      <form className="space-y-3" onSubmit={submit}>
        <div className="grid sm:grid-cols-2 gap-3">
          <Field label="Company" required><input className="input" value={form.company} onChange={set('company')} required maxLength={120} /></Field>
          <Field label="Your job title"><input className="input" value={form.title} onChange={set('title')} maxLength={120} /></Field>
        </div>
        <Field label="Company website" required hint="For example https://example.com"><input className="input" type="url" value={form.website} onChange={set('website')} required placeholder="https://" /></Field>
        <Field label="Your LinkedIn profile (optional)"><input className="input" type="url" value={form.linkedin} onChange={set('linkedin')} placeholder="https://www.linkedin.com/in/…" /></Field>
        <Field label="Anything that helps us verify you (optional)"><Textarea rows={3} value={form.verificationMessage} onChange={set('verificationMessage')} maxLength={1000} /></Field>
        <div className="flex justify-end"><button type="submit" className="btn-primary" disabled={busy}>{busy && <Spinner />} {status === 'pending' ? 'Update request' : 'Submit for verification'}</button></div>
      </form>
    </div>
  );
}

const Recruiter = () => {
  const { user, updateuser } = useUser();
  const canDiscover = user?.role === 'admin' || user?.recruiterProfile?.verificationStatus === 'verified';
  const [tab, setTab] = useState('Candidates');
  const [filters, setFilters] = useState({ q: '', skill: '', location: '' });
  const [applied, setApplied] = useState(filters);
  const qs = new URLSearchParams(Object.entries(applied).filter(([, v]) => v)).toString();
  const candidates = useFetch(canDiscover && tab === 'Candidates' ? `${API_PATHS.RECRUITER.CANDIDATES}${qs ? `?${qs}` : ''}` : null);
  const sent = useFetch(tab === 'Sent invitations' ? API_PATHS.RECRUITER.INVITATIONS : null);
  const [view, setView] = useState(null);
  const [invite, setInvite] = useState(null);
  const [busy, setBusy] = useState(false);

  const sendInvite = async () => {
    setBusy(true);
    try {
      await axiosInstance.post(API_PATHS.RECRUITER.INVITATIONS, { ...invite, proposedTime: invite.proposedTime ? new Date(invite.proposedTime).toISOString() : null });
      toast.success('Invitation sent'); setInvite(null);
    } catch (err) { toast.error(getErrorMessage(err)); } finally { setBusy(false); }
  };

  return (
    <DashboardLayout wide>
      <PageHeader title="Recruiter mode" description="Discover candidates who opted in to recruiter visibility and published a portfolio." />
      <Callout>You only see what candidates chose to make public. Resumes, contact details (unless shown publicly), applications and analyses are never visible. Candidates can decline any invitation.</Callout>
      <Tabs tabs={[{ label: 'Candidates' }, { label: 'Sent invitations' }]} activeTab={tab} setActiveTab={setTab} className="my-4" />
      {tab === 'Candidates' && !canDiscover ? <VerificationPanel user={user} onUpdated={updateuser} /> : tab === 'Candidates' ? (
        <>
          <form className="card p-3 grid sm:grid-cols-[1fr_200px_200px_auto] gap-2 mb-4" onSubmit={(e) => { e.preventDefault(); setApplied(filters); }}>
            <input className="input" placeholder="Search name, headline, bio, skills" value={filters.q} onChange={(e) => setFilters({ ...filters, q: e.target.value })} />
            <input className="input" placeholder="Exact skill (e.g. React)" value={filters.skill} onChange={(e) => setFilters({ ...filters, skill: e.target.value })} />
            <input className="input" placeholder="Location" value={filters.location} onChange={(e) => setFilters({ ...filters, location: e.target.value })} />
            <button type="submit" className="btn-primary"><LuSearch /> Search</button>
          </form>
          {candidates.data && !candidates.data.length && <EmptyState icon={<LuBriefcase />} title="No visible candidates" description="No opted-in candidates match. Try broader filters." />}
          <div className="grid sm:grid-cols-2 lg:grid-cols-3 gap-4">
            {candidates.data?.map((c) => (
              <div key={c.candidateId} className="card p-4 flex flex-col">
                <p className="font-semibold">{c.displayName}</p>
                <p className="text-sm text-muted">{c.headline}</p>
                {c.location && <p className="text-xs text-subtle mt-0.5">{c.location}</p>}
                <div className="flex flex-wrap gap-1 mt-2">{c.skills.slice(0, 8).map((s) => <Badge key={s}>{s}</Badge>)}</div>
                <div className="flex gap-2 mt-auto pt-3">
                  <button type="button" className="btn-secondary btn-sm flex-1" onClick={() => setView(c)}>View portfolio</button>
                  <button type="button" className="btn-primary btn-sm flex-1" onClick={() => setInvite({ candidateId: c.candidateId, name: c.displayName, company: user.recruiterProfile?.company || '', role: '', message: '', proposedTime: '' })}><LuSend /> Invite</button>
                </div>
              </div>
            ))}
          </div>
        </>
      ) : (
        <div className="card divide-y divide-line">
          {sent.data?.map((i) => (
            <div key={i.id} className="p-4 text-sm flex flex-col sm:flex-row sm:items-center gap-2 justify-between">
              <div><p className="font-medium">{i.candidate} · {i.role} at {i.company}</p><p className="text-xs text-muted">Sent {timeAgo(i.createdAt)}{i.proposedTime && ` · proposed ${formatDateTime(i.proposedTime)}`}{i.response && ` · “${i.response}”`}</p></div>
              <Badge tone={i.status === 'accepted' ? 'good' : i.status === 'declined' ? 'bad' : 'neutral'}>{i.status}</Badge>
            </div>
          ))}
          {sent.data && !sent.data.length && <p className="p-6 text-sm text-muted text-center">No invitations sent yet.</p>}
        </div>
      )}
      <Modal isOpen={Boolean(view)} onClose={() => setView(null)} title={view?.displayName} fullWidth><div className="-mx-5 -my-4">{view && <PortfolioView p={view} embedded />}</div></Modal>
      <Modal isOpen={Boolean(invite)} onClose={() => setInvite(null)} title={`Invite ${invite?.name} to interview`} footer={<><button type="button" className="btn-secondary" onClick={() => setInvite(null)}>Cancel</button><button type="button" className="btn-primary" disabled={busy || !invite?.company || !invite?.role || (invite?.message || '').length < 10} onClick={sendInvite}>{busy && <Spinner />} Send</button></>}>
        {invite && <div className="space-y-3">
          <div className="grid grid-cols-2 gap-3"><Field label="Company" required><input className="input" value={invite.company} onChange={(e) => setInvite({ ...invite, company: e.target.value })} /></Field><Field label="Role" required><input className="input" value={invite.role} onChange={(e) => setInvite({ ...invite, role: e.target.value })} /></Field></div>
          <Field label="Proposed time (optional)"><input type="datetime-local" className="input" value={invite.proposedTime} onChange={(e) => setInvite({ ...invite, proposedTime: e.target.value })} /></Field>
          <Field label="Message" required hint="At least 10 characters."><Textarea rows={4} value={invite.message} onChange={(e) => setInvite({ ...invite, message: e.target.value })} /></Field>
        </div>}
      </Modal>
    </DashboardLayout>
  );
};

export default Recruiter;
