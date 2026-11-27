import React, { useEffect, useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import toast from 'react-hot-toast';
import { LuArrowLeft, LuRotateCcw, LuCopy, LuTrash2, LuGitCompare, LuEye, LuSave, LuBriefcase } from 'react-icons/lu';
import DashboardLayout from '../../components/layouts/DashboardLayout';
import useFetch from '../../hooks/useFetch';
import axiosInstance from '../../components/utils/axiosInstance';
import { API_PATHS } from '../../components/utils/apiPaths';
import { getErrorMessage, formatDateTime, scoreTone } from '../../components/utils/helper';
import { PageHeader, EmptyState, Badge, Select, Field, Spinner, ConfirmDialog, ErrorState, Callout } from '../../components/ui';
import Modal from '../../components/Modal';
import RenderResume from '../../components/ResumeTemplates/RenderResume';
import ApplicationForm from '../../components/Applications/ApplicationForm';
import VersionDiff from './VersionDiff';

function Outcomes({ o }) {
  if (!o) return <span className="text-muted">—</span>;
  return <span>{o.submitted} sent · {o.responses} responses · {o.interviews} interviews</span>;
}

const ResumeVersions = () => {
  const { resumeId } = useParams();
  const navigate = useNavigate();
  const resume = useFetch(API_PATHS.RESUME.GET_BY_ID(resumeId));
  const versions = useFetch(API_PATHS.RESUME.VERSIONS(resumeId));
  const [a, setA] = useState('');
  const [b, setB] = useState('current');
  const [cmp, setCmp] = useState(null);
  const [busy, setBusy] = useState(false);
  const [preview, setPreview] = useState(null);
  const [confirm, setConfirm] = useState(null);
  const [newOpen, setNewOpen] = useState(false);
  const [form, setForm] = useState({ name: '', note: '' });
  const [linkTo, setLinkTo] = useState(null);

  useEffect(() => { if (!a && versions.data?.length) setA(versions.data[0].id); }, [versions.data, a]);

  const compare = async () => {
    setBusy(true);
    try { setCmp((await axiosInstance.get(API_PATHS.RESUME.VERSION_COMPARE(resumeId, a, b))).data.data); } catch (err) { toast.error(getErrorMessage(err)); } finally { setBusy(false); }
  };
  const open = async (v) => {
    try { setPreview((await axiosInstance.get(API_PATHS.RESUME.VERSION(resumeId, v.id))).data.data); } catch (err) { toast.error(getErrorMessage(err)); }
  };
  const act = async () => {
    const { kind, v } = confirm;
    try {
      if (kind === 'restore') { await axiosInstance.post(API_PATHS.RESUME.VERSION_RESTORE(resumeId, v.id)); toast.success(`Restored “${v.name}”. Your previous draft was backed up as a version.`); resume.reload(); }
      if (kind === 'delete') { await axiosInstance.delete(API_PATHS.RESUME.VERSION(resumeId, v.id)); toast.success('Version deleted'); }
      setConfirm(null); versions.reload(); setCmp(null);
    } catch (err) { toast.error(getErrorMessage(err)); }
  };
  const duplicate = async (v) => {
    try { const r = await axiosInstance.post(API_PATHS.RESUME.VERSION_DUPLICATE(resumeId, v.id)); toast.success('New resume created from version'); navigate(`/resume/${r.data.data.id}`); } catch (err) { toast.error(getErrorMessage(err)); }
  };
  const create = async () => {
    try { await axiosInstance.post(API_PATHS.RESUME.VERSIONS(resumeId), form); toast.success('Version saved'); setNewOpen(false); setForm({ name: '', note: '' }); versions.reload(); } catch (err) { toast.error(getErrorMessage(err)); }
  };

  if (resume.error) return <DashboardLayout><ErrorState message={resume.error} /></DashboardLayout>;
  const list = versions.data || [];
  const options = [<option key="current" value="current">Current draft</option>, ...list.map((v) => <option key={v.id} value={v.id}>{v.name} · {formatDateTime(v.createdAt)}</option>)];

  return (
    <DashboardLayout>
      <Link to={`/resume/${resumeId}`} className="text-sm link inline-flex items-center gap-1 mb-3"><LuArrowLeft /> Back to editor</Link>
      <PageHeader title={`Versions of “${resume.data?.title || '…'}”`} description="Immutable snapshots. Name them for the roles you target, link them to applications, and compare outcomes."
        actions={<button type="button" className="btn-primary" onClick={() => setNewOpen(true)}><LuSave /> Save current as version</button>} />

      {versions.data && !list.length ? (
        <EmptyState icon={<LuGitCompare />} title="No versions yet" description="Save a version before tailoring a resume for a specific company, e.g. “Amazon SDE Resume”." action={<button type="button" className="btn-primary" onClick={() => setNewOpen(true)}>Save first version</button>} />
      ) : (
        <div className="space-y-6">
          <div className="card overflow-x-auto custom-scrollbar">
            <table className="w-full text-sm">
              <thead><tr className="text-left text-xs text-muted border-b border-line">{['Version', 'Saved', 'Score', 'Used in', ''].map((h) => <th key={h} className="px-4 py-2.5 font-medium">{h}</th>)}</tr></thead>
              <tbody>
                {list.map((v) => (
                  <tr key={v.id} className="border-b border-line last:border-0">
                    <td className="px-4 py-3"><p className="font-medium">{v.name} {v.auto && <Badge>Auto-backup</Badge>}</p>{v.note && <p className="text-xs text-muted">{v.note}</p>}</td>
                    <td className="px-4 py-3 text-muted whitespace-nowrap">{formatDateTime(v.createdAt)}</td>
                    <td className="px-4 py-3">{v.score != null ? <Badge tone={scoreTone(v.score)}>{v.score}</Badge> : '—'}</td>
                    <td className="px-4 py-3 text-muted">{v.applicationCount} application{v.applicationCount === 1 ? '' : 's'}</td>
                    <td className="px-4 py-3">
                      <div className="flex justify-end gap-1">
                        <button type="button" className="btn-ghost btn-sm" onClick={() => open(v)} title="Preview"><LuEye /></button>
                        <button type="button" className="btn-ghost btn-sm" onClick={() => setConfirm({ kind: 'restore', v })} title="Restore"><LuRotateCcw /></button>
                        <button type="button" className="btn-ghost btn-sm" onClick={() => duplicate(v)} title="Duplicate as new resume"><LuCopy /></button>
                        <button type="button" className="btn-ghost btn-sm" onClick={() => setLinkTo(v)} title="Use in an application" aria-label={`Use ${v.name} in an application`}><LuBriefcase /></button>
                        <button type="button" className="btn-ghost btn-sm hover:text-red-600" onClick={() => setConfirm({ kind: 'delete', v })} title="Delete"><LuTrash2 /></button>
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>

          <div className="card p-5">
            <h2 className="font-semibold mb-3 flex items-center gap-2"><LuGitCompare /> Compare</h2>
            <div className="grid sm:grid-cols-[1fr_1fr_auto] gap-3 items-end">
              <Field label="From"><Select value={a} onChange={(e) => setA(e.target.value)}>{options}</Select></Field>
              <Field label="To"><Select value={b} onChange={(e) => setB(e.target.value)}>{options}</Select></Field>
              <button type="button" className="btn-primary" onClick={compare} disabled={busy || !a || a === b}>{busy && <Spinner />} Compare</button>
            </div>
            {cmp && (
              <div className="mt-5 space-y-4">
                <div className="grid sm:grid-cols-2 gap-3">
                  {[cmp.a, cmp.b].map((x, i) => (
                    <div key={i} className="rounded-lg border border-line p-3 text-sm">
                      <p className="text-xs text-muted">{i === 0 ? 'From' : 'To'}</p>
                      <p className="font-medium">{x.label}</p>
                      {x.note && <p className="text-xs text-muted">{x.note}</p>}
                      <p className="text-xs text-muted mt-1">{x.id === 'current' ? `Last edited ${formatDateTime(x.updatedAt)}` : `Saved ${formatDateTime(x.createdAt)} (versions never change)`}</p>
                      <p className="text-xs text-muted">Quality score: <span className="text-fg">{x.score ?? '—'}</span></p>
                      <p className="text-xs text-muted">Recorded outcomes: <Outcomes o={x.outcomes} /></p>
                    </div>
                  ))}
                </div>
                {(cmp.a.outcomes || cmp.b.outcomes) && <Callout>Outcomes are counts you recorded in the application tracker. For a fair comparison with sample sizes and a significance check, use <Link className="link" to="/ab-testing">Resume A/B testing</Link>.</Callout>}
                {cmp.structured && <VersionDiff d={cmp.structured} from={cmp.a.label} to={cmp.b.label} />}
                <details className="rounded-lg border border-line">
                  <summary className="cursor-pointer px-3 py-2 text-sm text-muted">Full text diff ({cmp.diff.stats.added} lines added · {cmp.diff.stats.removed} removed{cmp.diff.meta.map((m) => ` · ${m.field}: ${m.from} → ${m.to}`).join('')})</summary>
                  <div className="font-mono text-xs max-h-[60vh] overflow-auto custom-scrollbar border-t border-line">
                    {cmp.diff.lines.map((l, i) => (
                      <div key={i} className={`px-3 py-0.5 whitespace-pre-wrap ${l.op === 'added' ? 'bg-emerald-50 text-emerald-800 dark:bg-emerald-950/40 dark:text-emerald-300' : l.op === 'removed' ? 'bg-red-50 text-red-800 dark:bg-red-950/40 dark:text-red-300' : 'text-muted'}`}>
                        <span className="select-none inline-block w-4">{l.op === 'added' ? '+' : l.op === 'removed' ? '−' : ' '}</span>{l.text || ' '}
                      </div>
                    ))}
                  </div>
                </details>
              </div>
            )}
          </div>
        </div>
      )}

      <Modal isOpen={Boolean(preview)} onClose={() => setPreview(null)} title={preview?.name} description={preview && `Saved ${formatDateTime(preview.createdAt)}`} size="xl">
        {preview && <div className="bg-surface-2 rounded-lg p-4"><RenderResume resumeData={preview.snapshot} /></div>}
      </Modal>
      <Modal isOpen={Boolean(linkTo)} onClose={() => setLinkTo(null)} title={`Track an application sent with “${linkTo?.name}”`} description="The application is linked to this exact version, so its outcome counts toward this version in A/B comparisons." size="xl">
        {linkTo && <ApplicationForm initial={{ resumeId, resumeVersionId: linkTo.id, status: 'applied' }} onCancel={() => setLinkTo(null)} onSaved={() => { toast.success(`Application linked to “${linkTo.name}”`); setLinkTo(null); versions.reload(); }} />}
      </Modal>
      <Modal isOpen={newOpen} onClose={() => setNewOpen(false)} title="Save current draft as a version" footer={<><button type="button" className="btn-secondary" onClick={() => setNewOpen(false)}>Cancel</button><button type="button" className="btn-primary" onClick={create} disabled={!form.name.trim()}>Save</button></>}>
        <div className="space-y-3">
          <Field label="Name" required><input className="input" autoFocus value={form.name} onChange={(e) => setForm({ ...form, name: e.target.value })} placeholder="Frontend Developer Resume" /></Field>
          <Field label="Note"><input className="input" value={form.note} onChange={(e) => setForm({ ...form, note: e.target.value })} /></Field>
        </div>
      </Modal>
      <ConfirmDialog open={Boolean(confirm)} danger={confirm?.kind === 'delete'} title={confirm?.kind === 'restore' ? 'Restore this version?' : 'Delete this version?'} confirmText={confirm?.kind === 'restore' ? 'Restore' : 'Delete'}
        onCancel={() => setConfirm(null)} onConfirm={act}
        message={confirm?.kind === 'restore' ? `Your current draft will be replaced by “${confirm?.v.name}”. The current draft is saved as an auto-backup version first.` : `“${confirm?.v.name}” will be deleted. Applications linked to it will be unlinked.`} />
    </DashboardLayout>
  );
};

export default ResumeVersions;
