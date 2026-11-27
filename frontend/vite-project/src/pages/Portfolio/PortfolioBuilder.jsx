import React, { useEffect, useRef, useState } from 'react';
import toast from 'react-hot-toast';
import { LuGlobe, LuEye, LuExternalLink, LuWandSparkles, LuPlus, LuTrash2, LuImagePlus, LuCopy, LuArrowUp, LuArrowDown } from 'react-icons/lu';
import DashboardLayout from '../../components/layouts/DashboardLayout';
import useFetch from '../../hooks/useFetch';
import axiosInstance from '../../components/utils/axiosInstance';
import { API_PATHS, fileUrl } from '../../components/utils/apiPaths';
import { getErrorMessage, copyToClipboard } from '../../components/utils/helper';
import { PageHeader, Field, Select, Textarea, Toggle, TagInput, Spinner, Callout, Badge, PageLoader, ErrorState, ConfirmDialog } from '../../components/ui';
import Modal from '../../components/Modal';
import Tabs from '../../components/Tabs';
import PortfolioView from '../../components/Portfolio/PortfolioView';

// Same shape the public page receives (see portfolioController.publicPersonality).
function previewPersonality(x) {
  if (!x) return null;
  const big = x.bigFive || {};
  const scores = Object.fromEntries(['openness', 'conscientiousness', 'extraversion', 'agreeableness', 'neuroticism'].filter((k) => big[k] != null).map((k) => [k, big[k]]));
  const out = { mbti: x.mbti?.code ? { code: x.mbti.code, source: x.mbti.source || '' } : null, bigFive: Object.keys(scores).length ? { scores, source: big.source || '' } : null, other: x.other || [] };
  return out.mbti || out.bigFive || out.other.length ? out : null;
}
import { makeId } from '@shared/resumeModel.js';
import { useUser } from '../../context/userContext';

const EDITABLE = ['slug', 'templateId', 'accentColor', 'displayName', 'headline', 'bio', 'location', 'contactEmail', 'showEmail', 'showSoftSkills', 'links', 'skills', 'projects', 'experience'];
const pick = (p) => Object.fromEntries(EDITABLE.map((k) => [k, p[k]]));

const PortfolioBuilder = () => {
  const { user } = useUser();
  const { data, error, reload, setData } = useFetch(API_PATHS.PORTFOLIO.ME);
  const resumes = useFetch(API_PATHS.RESUME.GET_ALL);
  const [p, setP] = useState(null);
  const [tab, setTab] = useState('Profile');
  const [saving, setSaving] = useState(false);
  const [slugState, setSlugState] = useState(null);
  const [previewOpen, setPreviewOpen] = useState(false);
  const [genFrom, setGenFrom] = useState('');
  const [confirmGen, setConfirmGen] = useState(false);
  const [uploading, setUploading] = useState(null);
  const fileRef = useRef(null);
  const uploadTarget = useRef(null);

  useEffect(() => { if (data && !p) setP(data); }, [data, p]);
  useEffect(() => { if (resumes.data?.length && !genFrom) setGenFrom(resumes.data[0].id); }, [resumes.data, genFrom]);
  useEffect(() => {
    if (!p || !data || p.slug === data.slug) { setSlugState(null); return undefined; }
    const t = setTimeout(async () => { try { setSlugState((await axiosInstance.get(API_PATHS.PORTFOLIO.SLUG(p.slug))).data.data); } catch { setSlugState(null); } }, 400);
    return () => clearTimeout(t);
  }, [p, data]);

  if (error) return <DashboardLayout><ErrorState message={error} onRetry={reload} /></DashboardLayout>;
  if (!p) return <DashboardLayout><PageLoader /></DashboardLayout>;

  const set = (k, v) => setP((x) => ({ ...x, [k]: v }));
  const dirty = JSON.stringify(pick(p)) !== JSON.stringify(pick(data));
  const publicUrl = `${window.location.origin}/p/${data.slug}`;

  const save = async () => {
    setSaving(true);
    try {
      const body = pick(p);
      body.projects = body.projects.map(({ imageUrl, ...x }) => x); // eslint-disable-line no-unused-vars
      const r = await axiosInstance.put(API_PATHS.PORTFOLIO.ME, body);
      setData(r.data.data); setP(r.data.data);
      toast.success('Portfolio saved');
      return true;
    } catch (err) { toast.error(getErrorMessage(err)); return false; } finally { setSaving(false); }
  };
  const publish = async (on) => {
    if (dirty && !(await save())) return;
    try { const r = await axiosInstance.post(on ? API_PATHS.PORTFOLIO.PUBLISH : API_PATHS.PORTFOLIO.UNPUBLISH); setData(r.data.data); setP(r.data.data); toast.success(on ? 'Portfolio is live' : 'Portfolio unpublished'); } catch (err) { toast.error(getErrorMessage(err)); }
  };
  const generate = async () => {
    try { const r = await axiosInstance.post(API_PATHS.PORTFOLIO.FROM_RESUME(genFrom)); setData(r.data.data); setP(r.data.data); setConfirmGen(false); toast.success('Filled from resume — review and save'); } catch (err) { toast.error(getErrorMessage(err)); }
  };
  const upload = async (file) => {
    if (!file) return;
    const target = uploadTarget.current;
    const fd = new FormData(); fd.append('image', file);
    setUploading(target);
    try {
      const r = await axiosInstance.post(`${API_PATHS.PORTFOLIO.IMAGE}${target === 'avatar' ? '?target=avatar' : ''}`, fd);
      if (target === 'avatar') { setP((x) => ({ ...x, avatarUrl: r.data.data.url, avatarFileId: r.data.data.fileId })); setData((x) => ({ ...x, avatarUrl: r.data.data.url })); }
      else setP((x) => ({ ...x, projects: x.projects.map((pr) => (pr.id === target ? { ...pr, imageFileId: r.data.data.fileId, imageUrl: r.data.data.url } : pr)) }));
      toast.success('Image uploaded');
    } catch (err) { toast.error(getErrorMessage(err)); } finally { setUploading(null); }
  };
  const pickImage = (target) => { uploadTarget.current = target; fileRef.current?.click(); };
  const updateItem = (k, id, patch) => set(k, p[k].map((x) => (x.id === id ? { ...x, ...patch } : x)));
  const moveItem = (k, i, d) => { const n = [...p[k]]; [n[i], n[i + d]] = [n[i + d], n[i]]; set(k, n); };
  const previewData = { ...p, email: p.showEmail ? p.contactEmail : null, softSkills: p.showSoftSkills ? user?.softSkills || [] : [], personality: p.showPersonality ? previewPersonality(user?.personality) : null };

  return (
    <DashboardLayout wide>
      <PageHeader title="Portfolio" description="Generate a personal site from your resume, customize it, and publish it at a shareable URL."
        actions={<>
          <button type="button" className="btn-secondary" onClick={() => setPreviewOpen(true)}><LuEye /> Preview</button>
          <button type="button" className="btn-secondary" disabled={!dirty || saving} onClick={save}>{saving && <Spinner />} Save</button>
          {data.published
            ? <button type="button" className="btn-secondary" onClick={() => publish(false)}>Unpublish</button>
            : <button type="button" className="btn-primary" onClick={() => publish(true)}><LuGlobe /> Publish</button>}
        </>} />

      <div className="card p-4 mb-4 flex flex-col md:flex-row md:items-center gap-3">
        <div className="flex-1 min-w-0">
          <p className="text-sm flex items-center gap-2">{data.published ? <Badge tone="good">Live</Badge> : <Badge>Not published</Badge>} <span className="truncate text-muted">{publicUrl}</span></p>
          <p className="text-xs text-subtle mt-0.5">{data.published ? `${data.views} view${data.views === 1 ? '' : 's'}. Only the fields shown in the preview are public.` : 'Nothing is public until you publish. Your resumes and account email stay private.'}</p>
        </div>
        {data.published && <div className="flex gap-2"><button type="button" className="btn-secondary btn-sm" onClick={async () => { await copyToClipboard(publicUrl); toast.success('Link copied'); }}><LuCopy /> Copy link</button><a href={`/p/${data.slug}`} target="_blank" rel="noopener noreferrer" className="btn-secondary btn-sm"><LuExternalLink /> Open</a></div>}
      </div>

      <div className="grid xl:grid-cols-[minmax(0,1fr)_minmax(0,1fr)] gap-6 items-start">
        <div className="space-y-4 min-w-0">
          <div className="card p-4 flex flex-col sm:flex-row gap-3 sm:items-end">
            <div className="flex-1"><Field label="Generate from resume">{resumes.data?.length ? <Select value={genFrom} onChange={(e) => setGenFrom(e.target.value)}>{resumes.data.map((r) => <option key={r.id} value={r.id}>{r.title}</option>)}</Select> : <p className="text-sm text-muted">Create a resume first.</p>}</Field></div>
            <button type="button" className="btn-secondary" disabled={!genFrom} onClick={() => setConfirmGen(true)}><LuWandSparkles /> Fill from resume</button>
          </div>
          <Tabs tabs={[{ label: 'Profile' }, { label: 'Projects', count: p.projects.length }, { label: 'Experience', count: p.experience.length }, { label: 'Design & privacy' }]} activeTab={tab} setActiveTab={setTab} />
          {tab === 'Profile' && (
            <div className="card p-4 space-y-3">
              <div className="flex items-center gap-3">
                {p.avatarUrl ? <img src={fileUrl(p.avatarUrl)} alt="" className="w-14 h-14 rounded-full object-cover" /> : <div className="w-14 h-14 rounded-full bg-surface-2" />}
                <button type="button" className="btn-secondary btn-sm" onClick={() => pickImage('avatar')} disabled={uploading === 'avatar'}>{uploading === 'avatar' ? <Spinner /> : <LuImagePlus />} Profile picture</button>
              </div>
              <div className="grid sm:grid-cols-2 gap-3">
                <Field label="Display name" required><input className="input" value={p.displayName} onChange={(e) => set('displayName', e.target.value)} /></Field>
                <Field label="Headline"><input className="input" value={p.headline} onChange={(e) => set('headline', e.target.value)} /></Field>
                <Field label="Location"><input className="input" value={p.location} onChange={(e) => set('location', e.target.value)} /></Field>
                <Field label="Contact email" hint="Only shown if enabled under Design & privacy."><input className="input" type="email" value={p.contactEmail} onChange={(e) => set('contactEmail', e.target.value)} /></Field>
                <Field label="GitHub"><input className="input" value={p.links.github} onChange={(e) => set('links', { ...p.links, github: e.target.value })} /></Field>
                <Field label="LinkedIn"><input className="input" value={p.links.linkedin} onChange={(e) => set('links', { ...p.links, linkedin: e.target.value })} /></Field>
                <Field label="Website"><input className="input" value={p.links.website} onChange={(e) => set('links', { ...p.links, website: e.target.value })} /></Field>
              </div>
              <Field label="About"><Textarea rows={5} value={p.bio} onChange={(e) => set('bio', e.target.value)} /></Field>
              <Field label="Skills"><TagInput value={p.skills} onChange={(v) => set('skills', v)} /></Field>
            </div>
          )}
          {tab === 'Projects' && (
            <div className="space-y-3">
              {p.projects.map((x, i) => (
                <div key={x.id} className="card p-4 space-y-3">
                  <div className="flex items-center gap-2">
                    <input className="input font-medium" value={x.name} placeholder="Project name" onChange={(e) => updateItem('projects', x.id, { name: e.target.value })} />
                    <button type="button" className="btn-ghost p-1.5" disabled={i === 0} onClick={() => moveItem('projects', i, -1)} aria-label="Move up"><LuArrowUp /></button>
                    <button type="button" className="btn-ghost p-1.5" disabled={i === p.projects.length - 1} onClick={() => moveItem('projects', i, 1)} aria-label="Move down"><LuArrowDown /></button>
                    <button type="button" className="btn-ghost p-1.5 hover:text-red-600" onClick={() => set('projects', p.projects.filter((y) => y.id !== x.id))} aria-label="Remove project"><LuTrash2 /></button>
                  </div>
                  <Textarea rows={3} value={x.description} placeholder="What it does and your role" onChange={(e) => updateItem('projects', x.id, { description: e.target.value })} />
                  <div className="grid sm:grid-cols-2 gap-3">
                    <Field label="Live URL"><input className="input" value={x.url} onChange={(e) => updateItem('projects', x.id, { url: e.target.value })} /></Field>
                    <Field label="Repository"><input className="input" value={x.repo} onChange={(e) => updateItem('projects', x.id, { repo: e.target.value })} /></Field>
                  </div>
                  <Field label="Technologies"><TagInput value={x.technologies} onChange={(v) => updateItem('projects', x.id, { technologies: v })} /></Field>
                  <div className="flex items-center gap-3">
                    {x.imageUrl && <img src={fileUrl(x.imageUrl)} alt="" className="h-14 rounded-md object-cover" />}
                    <button type="button" className="btn-secondary btn-sm" onClick={() => pickImage(x.id)} disabled={uploading === x.id}>{uploading === x.id ? <Spinner /> : <LuImagePlus />} {x.imageUrl ? 'Replace image' : 'Add image'}</button>
                    {x.imageUrl && <button type="button" className="btn-ghost btn-sm" onClick={() => updateItem('projects', x.id, { imageFileId: null, imageUrl: null })}>Remove image</button>}
                  </div>
                </div>
              ))}
              <button type="button" className="btn-secondary" onClick={() => set('projects', [...p.projects, { id: makeId('pp'), name: '', description: '', url: '', repo: '', technologies: [], imageFileId: null }])}><LuPlus /> Add project</button>
            </div>
          )}
          {tab === 'Experience' && (
            <div className="space-y-3">
              {p.experience.map((x, i) => (
                <div key={x.id} className="card p-4 space-y-3">
                  <div className="grid sm:grid-cols-[1fr_1fr_auto] gap-2 items-start">
                    <input className="input" value={x.role} placeholder="Role" onChange={(e) => updateItem('experience', x.id, { role: e.target.value })} />
                    <input className="input" value={x.organization} placeholder="Organization" onChange={(e) => updateItem('experience', x.id, { organization: e.target.value })} />
                    <div className="flex">
                      <button type="button" className="btn-ghost p-1.5" disabled={i === 0} onClick={() => moveItem('experience', i, -1)} aria-label="Move up"><LuArrowUp /></button>
                      <button type="button" className="btn-ghost p-1.5" disabled={i === p.experience.length - 1} onClick={() => moveItem('experience', i, 1)} aria-label="Move down"><LuArrowDown /></button>
                      <button type="button" className="btn-ghost p-1.5 hover:text-red-600" onClick={() => set('experience', p.experience.filter((y) => y.id !== x.id))} aria-label="Remove"><LuTrash2 /></button>
                    </div>
                  </div>
                  <input className="input" value={x.period} placeholder="Jan 2022 – Present" onChange={(e) => updateItem('experience', x.id, { period: e.target.value })} />
                  <Textarea rows={2} value={x.summary} placeholder="One or two sentences" onChange={(e) => updateItem('experience', x.id, { summary: e.target.value })} />
                </div>
              ))}
              <button type="button" className="btn-secondary" onClick={() => set('experience', [...p.experience, { id: makeId('px'), role: '', organization: '', period: '', summary: '' }])}><LuPlus /> Add experience</button>
            </div>
          )}
          {tab === 'Design & privacy' && (
            <div className="card p-4 space-y-4">
              <Field label="Public URL" error={slugState && !slugState.available ? slugState.reason : ''} hint={slugState?.available ? '✓ Available' : `${window.location.origin}/p/${p.slug}`}>
                <div className="flex items-center"><span className="text-sm text-muted mr-1">/p/</span><input className="input" value={p.slug} onChange={(e) => set('slug', e.target.value.toLowerCase().replace(/[^a-z0-9-]/g, ''))} maxLength={40} /></div>
              </Field>
              <div className="grid sm:grid-cols-2 gap-3">
                <Field label="Template"><Select value={p.templateId} onChange={(e) => set('templateId', e.target.value)}><option value="clean">Clean</option><option value="bold">Bold header</option><option value="terminal">Terminal (dark)</option></Select></Field>
                <Field label="Accent color"><input type="color" className="h-10 w-full rounded-lg border border-line bg-surface cursor-pointer" value={p.accentColor} onChange={(e) => set('accentColor', e.target.value)} /></Field>
              </div>
              <Toggle checked={p.showEmail} onChange={(v) => set('showEmail', v)} label="Show contact email publicly" description="Off by default to reduce spam." />
              <Toggle checked={p.showSoftSkills} onChange={(v) => set('showSoftSkills', v)} label="Show self-assessed strengths" description="Names and ratings from Soft skills & personality, labeled self-assessed. Your examples stay private." />
              <Toggle checked={Boolean(p.showPersonality)} onChange={(v) => set('showPersonality', v)} label="Show personality snapshot" description="Off by default. Shows the MBTI, Big Five or other results you entered yourself, labeled self-reported." />
              <Callout>Recruiter visibility is controlled in Settings. Recruiters only ever see this public portfolio — never your resumes, applications or analyses.</Callout>
            </div>
          )}
        </div>
        <div className="hidden xl:block sticky top-20 rounded-xl border border-line overflow-hidden h-[calc(100vh-7rem)] overflow-y-auto custom-scrollbar"><PortfolioView p={previewData} embedded /></div>
      </div>
      <input ref={fileRef} type="file" accept="image/png,image/jpeg,image/webp" className="hidden" onChange={(e) => { upload(e.target.files?.[0]); e.target.value = ''; }} />
      <Modal isOpen={previewOpen} onClose={() => setPreviewOpen(false)} title="Preview" fullWidth><div className="-mx-5 -my-4"><PortfolioView p={previewData} embedded /></div></Modal>
      <ConfirmDialog open={confirmGen} title="Fill portfolio from resume?" confirmText="Fill from resume" onCancel={() => setConfirmGen(false)} onConfirm={generate}
        message="Name, headline, about, skills, projects and experience will be replaced with content from the selected resume. Your URL, design and privacy settings are kept." />
    </DashboardLayout>
  );
};

export default PortfolioBuilder;
