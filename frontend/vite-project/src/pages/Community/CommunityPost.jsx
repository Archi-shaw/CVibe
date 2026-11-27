import React, { useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import toast from 'react-hot-toast';
import { LuArrowLeft, LuArrowBigUp, LuFlag, LuTrash2, LuLock, LuLockOpen } from 'react-icons/lu';
import DashboardLayout from '../../components/layouts/DashboardLayout';
import useFetch from '../../hooks/useFetch';
import axiosInstance from '../../components/utils/axiosInstance';
import { API_PATHS } from '../../components/utils/apiPaths';
import { getErrorMessage, timeAgo } from '../../components/utils/helper';
import { Textarea, Badge, Spinner, PageLoader, ErrorState, ConfirmDialog, Callout } from '../../components/ui';
import Modal from '../../components/Modal';
import ReportDialog from '../../components/ReportDialog';
import RenderResume from '../../components/ResumeTemplates/RenderResume';

const CommunityPost = () => {
  const { id } = useParams();
  const navigate = useNavigate();
  const { data: p, error, setData, reload } = useFetch(API_PATHS.COMMUNITY.ONE(id));
  const [body, setBody] = useState('');
  const [busy, setBusy] = useState(false);
  const [report, setReport] = useState(null);
  const [confirmDel, setConfirmDel] = useState(false);

  if (error) return <DashboardLayout><ErrorState message={error} /></DashboardLayout>;
  if (!p) return <DashboardLayout><PageLoader /></DashboardLayout>;

  const vote = async () => { try { const r = await axiosInstance.post(API_PATHS.COMMUNITY.VOTE(id)); setData({ ...p, ...r.data.data }); } catch (err) { toast.error(getErrorMessage(err)); } };
  const voteComment = async (c) => { try { const r = await axiosInstance.post(API_PATHS.COMMUNITY.COMMENT_VOTE(id, c.id)); setData({ ...p, comments: p.comments.map((x) => (x.id === c.id ? { ...x, ...r.data.data } : x)) }); } catch (err) { toast.error(getErrorMessage(err)); } };
  const comment = async (e) => {
    e.preventDefault(); setBusy(true);
    try { const r = await axiosInstance.post(API_PATHS.COMMUNITY.COMMENTS(id), { body }); setData({ ...p, comments: [...p.comments, r.data.data], commentCount: p.commentCount + 1 }); setBody(''); } catch (err) { toast.error(getErrorMessage(err)); } finally { setBusy(false); }
  };
  const delComment = async (c) => { try { await axiosInstance.delete(API_PATHS.COMMUNITY.COMMENT(id, c.id)); setData({ ...p, comments: p.comments.filter((x) => x.id !== c.id) }); } catch (err) { toast.error(getErrorMessage(err)); } };
  const toggleStatus = async () => { try { await axiosInstance.patch(API_PATHS.COMMUNITY.ONE(id), { status: p.status === 'open' ? 'closed' : 'open' }); reload(); } catch (err) { toast.error(getErrorMessage(err)); } };
  const remove = async () => { await axiosInstance.delete(API_PATHS.COMMUNITY.ONE(id)); toast.success('Post deleted'); navigate('/community'); };

  return (
    <DashboardLayout wide>
      <Link to="/community" className="text-sm link inline-flex items-center gap-1 mb-3"><LuArrowLeft /> Community</Link>
      <div className="grid lg:grid-cols-[minmax(0,1fr)_420px] gap-6 items-start">
        <div className="rounded-xl bg-surface-2 border border-line p-4 order-2 lg:order-1"><RenderResume resumeData={p.snapshot} /></div>
        <div className="space-y-4 order-1 lg:order-2 lg:sticky lg:top-20">
          <div className="card p-4">
            <div className="flex gap-3">
              <button type="button" onClick={vote} className={`flex flex-col items-center px-2 rounded-lg hover:bg-surface-2 ${p.upvoted ? 'text-primary' : 'text-muted'}`} aria-pressed={p.upvoted} aria-label="Upvote"><LuArrowBigUp className="text-xl" /><span className="text-sm tabular-nums">{p.upvoteCount}</span></button>
              <div className="min-w-0">
                <h1 className="font-semibold text-lg">{p.title}</h1>
                <p className="text-xs text-subtle">{p.author} · {timeAgo(p.createdAt)} {p.targetRole && <Badge className="ml-1">{p.targetRole}</Badge>}</p>
                {p.question && <p className="text-sm text-muted mt-2 whitespace-pre-wrap">{p.question}</p>}
              </div>
            </div>
            <div className="flex gap-2 mt-3 justify-end">
              {p.isMine ? <>
                <button type="button" className="btn-ghost btn-sm" onClick={toggleStatus}>{p.status === 'open' ? <><LuLock /> Close</> : <><LuLockOpen /> Reopen</>}</button>
                <button type="button" className="btn-ghost btn-sm text-red-600" onClick={() => setConfirmDel(true)}><LuTrash2 /> Delete</button>
              </> : <button type="button" className="btn-ghost btn-sm" onClick={() => setReport({ kind: 'post' })}><LuFlag /> Report</button>}
            </div>
          </div>
          {p.status === 'hidden' && <Callout tone="warn">This post was hidden after multiple reports and is only visible to you.</Callout>}
          <div className="card">
            <p className="px-4 py-3 border-b border-line text-sm font-semibold">Feedback ({p.comments.length})</p>
            <ul className="divide-y divide-line max-h-[50vh] overflow-y-auto custom-scrollbar">
              {p.comments.map((c) => (
                <li key={c.id} className="px-4 py-3">
                  <div className="flex items-center justify-between text-xs text-subtle"><span>{c.author}{c.isAuthor && <Badge tone="primary" className="ml-1">OP</Badge>} · {timeAgo(c.createdAt)}</span>
                    <span className="flex gap-1">
                      <button type="button" className={`btn-ghost btn-sm ${c.upvoted ? 'text-primary' : ''}`} onClick={() => voteComment(c)} aria-label="Upvote comment"><LuArrowBigUp /> {c.upvoteCount}</button>
                      {(c.isMine || p.isMine) ? <button type="button" className="btn-ghost btn-sm" onClick={() => delComment(c)} aria-label="Delete comment"><LuTrash2 /></button> : <button type="button" className="btn-ghost btn-sm" onClick={() => setReport({ kind: 'comment', id: c.id })} aria-label="Report comment"><LuFlag /></button>}
                    </span>
                  </div>
                  <p className="text-sm mt-1 whitespace-pre-wrap">{c.body}</p>
                </li>
              ))}
              {!p.comments.length && <li className="px-4 py-6 text-sm text-muted text-center">No feedback yet. Be the first.</li>}
            </ul>
            {p.status === 'open' ? (
              <form onSubmit={comment} className="p-3 border-t border-line space-y-2">
                <Textarea rows={3} value={body} onChange={(e) => setBody(e.target.value)} placeholder="Be specific and kind. What would make this resume stronger?" aria-label="Your feedback" />
                <div className="flex justify-end"><button type="submit" className="btn-primary btn-sm" disabled={busy || body.trim().length < 2}>{busy && <Spinner />} Post feedback</button></div>
              </form>
            ) : <p className="p-3 border-t border-line text-xs text-muted">This post is closed to new feedback.</p>}
          </div>
        </div>
      </div>
      {report && <ReportDialog url={report.kind === 'post' ? API_PATHS.COMMUNITY.REPORT(id) : API_PATHS.COMMUNITY.COMMENT_REPORT(id, report.id)} title={report.kind === 'post' ? 'Report post' : 'Report comment'} onClose={() => setReport(null)} />}
      <ConfirmDialog open={confirmDel} danger title="Delete post?" confirmText="Delete" onCancel={() => setConfirmDel(false)} onConfirm={remove} message="The post and all feedback on it will be deleted." />
    </DashboardLayout>
  );
};

export default CommunityPost;
