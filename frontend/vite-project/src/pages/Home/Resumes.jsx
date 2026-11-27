import React, { useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import toast from 'react-hot-toast';
import { LuPlus, LuUpload, LuFileText, LuCopy, LuTrash2, LuHistory, LuEllipsisVertical } from 'react-icons/lu';
import DashboardLayout from '../../components/layouts/DashboardLayout';
import Modal from '../../components/Modal';
import CreateResumeForm from './CreateResumeForm';
import useFetch from '../../hooks/useFetch';
import axiosInstance from '../../components/utils/axiosInstance';
import { API_PATHS } from '../../components/utils/apiPaths';
import { getErrorMessage, timeAgo, scoreTone } from '../../components/utils/helper';
import { PageHeader, EmptyState, ErrorState, Skeleton, Badge, ConfirmDialog } from '../../components/ui';
import { TEMPLATES } from '../../components/ResumeTemplates/templates';

function ResumeCard({ r, onDuplicate, onDelete }) {
  const [menu, setMenu] = useState(false);
  const template = TEMPLATES.find((t) => t.id === r.templateId);
  return (
    <div className="card group relative overflow-hidden hover:border-line-strong transition">
      <Link to={`/resume/${r.id}`} className="block p-4">
        <div className="h-28 rounded-lg mb-3 relative overflow-hidden bg-surface-2 flex items-end p-3" style={{ backgroundImage: `linear-gradient(135deg, ${r.accentColor || '#4f46e5'}22, transparent 70%)` }}>
          <div className="space-y-1.5 w-full" aria-hidden="true">
            <div className="h-2.5 w-1/2 rounded" style={{ background: r.accentColor || '#4f46e5' }} />
            <div className="h-1.5 w-3/4 rounded bg-line-strong" /><div className="h-1.5 w-2/3 rounded bg-line-strong" /><div className="h-1.5 w-1/2 rounded bg-line-strong" />
          </div>
          {r.lastScore != null && <Badge tone={scoreTone(r.lastScore)} className="absolute top-2.5 right-2.5" title="Latest quality score">{r.lastScore}/100</Badge>}
        </div>
        <h3 className="font-semibold text-fg truncate">{r.title}</h3>
        <p className="text-xs text-muted truncate">{r.headline || r.fullName || 'No headline yet'}</p>
        <div className="flex items-center gap-2 mt-2 text-[11px] text-subtle">
          <span>{template?.name || 'Template'}</span><span>·</span><span>Edited {timeAgo(r.updatedAt)}</span>
          {r.versionCount > 0 && <><span>·</span><span>{r.versionCount} version{r.versionCount > 1 ? 's' : ''}</span></>}
        </div>
      </Link>
      <div className="absolute top-6 left-6">
        <button type="button" className="btn-secondary p-1.5 opacity-0 group-hover:opacity-100 focus:opacity-100" onClick={() => setMenu(!menu)} aria-label="Resume actions"><LuEllipsisVertical /></button>
        {menu && (
          <div className="absolute left-0 mt-1 w-44 card shadow-xl z-10 py-1" onMouseLeave={() => setMenu(false)}>
            <Link to={`/resume/${r.id}/versions`} className="flex items-center gap-2 px-3 py-1.5 text-sm hover:bg-surface-2"><LuHistory /> Versions</Link>
            <button type="button" className="w-full flex items-center gap-2 px-3 py-1.5 text-sm hover:bg-surface-2" onClick={() => { setMenu(false); onDuplicate(r); }}><LuCopy /> Duplicate</button>
            <button type="button" className="w-full flex items-center gap-2 px-3 py-1.5 text-sm hover:bg-surface-2 text-red-600" onClick={() => { setMenu(false); onDelete(r); }}><LuTrash2 /> Delete</button>
          </div>
        )}
      </div>
    </div>
  );
}

const Resumes = () => {
  const { data, loading, error, reload } = useFetch(API_PATHS.RESUME.GET_ALL);
  const [createOpen, setCreateOpen] = useState(false);
  const [toDelete, setToDelete] = useState(null);
  const navigate = useNavigate();

  const duplicate = async (r) => {
    try { const res = await axiosInstance.post(API_PATHS.RESUME.DUPLICATE(r.id)); toast.success('Duplicated'); navigate(`/resume/${res.data.data.id}`); } catch (err) { toast.error(getErrorMessage(err)); }
  };
  const remove = async () => {
    try { await axiosInstance.delete(API_PATHS.RESUME.DELETE(toDelete.id)); toast.success('Resume deleted'); setToDelete(null); reload(); } catch (err) { toast.error(getErrorMessage(err)); }
  };

  return (
    <DashboardLayout>
      <PageHeader title="Resumes" description="Create, import, and tailor resumes. Every change autosaves." actions={<>
        <Link to="/resumes/import" className="btn-secondary"><LuUpload /> Import</Link>
        <button type="button" className="btn-primary" onClick={() => setCreateOpen(true)}><LuPlus /> New resume</button>
      </>} />
      {error && <ErrorState message={error} onRetry={reload} />}
      {loading && !data && <div className="grid sm:grid-cols-2 lg:grid-cols-3 gap-4">{[0, 1, 2].map((i) => <Skeleton key={i} className="h-56" />)}</div>}
      {data && !data.length && (
        <EmptyState icon={<LuFileText />} title="No resumes yet" description="Start from scratch with a guided editor, or import an existing PDF/DOCX and review what we extract."
          action={<div className="flex gap-2"><button type="button" className="btn-primary" onClick={() => setCreateOpen(true)}><LuPlus /> Create resume</button><Link to="/resumes/import" className="btn-secondary"><LuUpload /> Import</Link></div>} />
      )}
      {data?.length > 0 && (
        <div className="grid sm:grid-cols-2 lg:grid-cols-3 gap-4">
          {data.map((r) => <ResumeCard key={r.id} r={r} onDuplicate={duplicate} onDelete={setToDelete} />)}
        </div>
      )}
      <Modal isOpen={createOpen} onClose={() => setCreateOpen(false)} hideHeader size="sm"><CreateResumeForm onDone={() => setCreateOpen(false)} /></Modal>
      <ConfirmDialog open={Boolean(toDelete)} danger title="Delete resume?" confirmText="Delete" onCancel={() => setToDelete(null)} onConfirm={remove}
        message={<>“{toDelete?.title}” and its versions and reports will be permanently deleted.</>} />
    </DashboardLayout>
  );
};

export default Resumes;
