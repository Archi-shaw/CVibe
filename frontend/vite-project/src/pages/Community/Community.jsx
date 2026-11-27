import React, { useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import toast from 'react-hot-toast';
import { LuUsers, LuPlus, LuArrowBigUp, LuMessageSquare } from 'react-icons/lu';
import DashboardLayout from '../../components/layouts/DashboardLayout';
import useFetch from '../../hooks/useFetch';
import axiosInstance from '../../components/utils/axiosInstance';
import { API_PATHS } from '../../components/utils/apiPaths';
import { getErrorMessage, timeAgo } from '../../components/utils/helper';
import { PageHeader, EmptyState, Field, Select, Textarea, Toggle, Badge, Callout, Spinner, ErrorState } from '../../components/ui';
import Modal from '../../components/Modal';
import Tabs from '../../components/Tabs';

function ShareForm({ onDone }) {
  const resumes = useFetch(API_PATHS.RESUME.GET_ALL);
  const [form, setForm] = useState({ resumeId: '', title: '', question: '', targetRole: '', anonymous: true });
  const [busy, setBusy] = useState(false);
  const navigate = useNavigate();
  const resumeId = form.resumeId || resumes.data?.[0]?.id || '';
  const submit = async (e) => {
    e.preventDefault(); setBusy(true);
    try { const r = await axiosInstance.post(API_PATHS.COMMUNITY.LIST, { ...form, resumeId }); toast.success('Shared with the community'); onDone(); navigate(`/community/${r.data.data.id}`); } catch (err) { toast.error(getErrorMessage(err)); } finally { setBusy(false); }
  };
  if (resumes.data && !resumes.data.length) return <p className="text-sm text-muted">Create a resume first.</p>;
  return (
    <form onSubmit={submit} className="space-y-3">
      <Field label="Resume"><Select value={resumeId} onChange={(e) => setForm({ ...form, resumeId: e.target.value })}>{resumes.data?.map((r) => <option key={r.id} value={r.id}>{r.title}</option>)}</Select></Field>
      <Field label="Title" required><input className="input" value={form.title} onChange={(e) => setForm({ ...form, title: e.target.value })} placeholder="New grad SWE resume — feedback on projects?" /></Field>
      <Field label="Target role"><input className="input" value={form.targetRole} onChange={(e) => setForm({ ...form, targetRole: e.target.value })} /></Field>
      <Field label="What feedback do you want?"><Textarea rows={3} value={form.question} onChange={(e) => setForm({ ...form, question: e.target.value })} /></Field>
      <Toggle checked={form.anonymous} onChange={(v) => setForm({ ...form, anonymous: v })} label="Post anonymously" description="Hides your name, links and location in addition to email and phone." />
      <Callout>A snapshot of the resume is shared — later edits are not. Email, phone and photo are always removed.</Callout>
      <div className="flex justify-end"><button type="submit" className="btn-primary" disabled={busy || form.title.trim().length < 3}>{busy && <Spinner />} Share for feedback</button></div>
    </form>
  );
}

const Community = () => {
  const [tab, setTab] = useState('Latest');
  const url = tab === 'Mine' ? `${API_PATHS.COMMUNITY.LIST}?mine=true` : `${API_PATHS.COMMUNITY.LIST}?sort=${tab === 'Top' ? 'top' : 'new'}`;
  const { data, error, reload } = useFetch(url);
  const [open, setOpen] = useState(false);
  return (
    <DashboardLayout>
      <PageHeader title="Community feedback" description="Get honest feedback on your resume from other CVibe members — and help others." actions={<button type="button" className="btn-primary" onClick={() => setOpen(true)}><LuPlus /> Share resume</button>} />
      <Tabs tabs={[{ label: 'Latest' }, { label: 'Top' }, { label: 'Mine' }]} activeTab={tab} setActiveTab={setTab} className="mb-4" />
      {error && <ErrorState message={error} onRetry={reload} />}
      {data && !data.length && <EmptyState icon={<LuUsers />} title={tab === 'Mine' ? "You haven't shared anything yet" : 'No posts yet'} description="Share a resume to get feedback. Contact details are always removed." action={<button type="button" className="btn-primary" onClick={() => setOpen(true)}>Share resume</button>} />}
      <ul className="space-y-3">
        {data?.map((p) => (
          <li key={p.id}><Link to={`/community/${p.id}`} className="card p-4 flex gap-4 hover:border-line-strong">
            <div className="flex flex-col items-center text-muted w-10 shrink-0"><LuArrowBigUp className={p.upvoted ? 'text-primary' : ''} /><span className="text-sm tabular-nums">{p.upvoteCount}</span></div>
            <div className="min-w-0 flex-1">
              <p className="font-semibold truncate">{p.title}</p>
              {p.question && <p className="text-sm text-muted line-clamp-2">{p.question}</p>}
              <div className="flex flex-wrap items-center gap-2 mt-1.5 text-xs text-subtle">
                <span>{p.author}</span><span>·</span><span>{timeAgo(p.createdAt)}</span>
                {p.targetRole && <Badge>{p.targetRole}</Badge>}{p.status !== 'open' && <Badge tone={p.status === 'hidden' ? 'bad' : 'neutral'}>{p.status}</Badge>}
                <span className="inline-flex items-center gap-1"><LuMessageSquare /> {p.commentCount}</span>
              </div>
            </div>
          </Link></li>
        ))}
      </ul>
      <Modal isOpen={open} onClose={() => setOpen(false)} title="Share a resume for feedback">{open && <ShareForm onDone={() => setOpen(false)} />}</Modal>
    </DashboardLayout>
  );
};

export default Community;
