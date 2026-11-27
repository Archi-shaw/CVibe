import React, { useRef, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import toast from 'react-hot-toast';
import { LuUser, LuShield, LuEye, LuDatabase, LuPalette, LuHeart, LuTrash2, LuUpload, LuDownload, LuLogOut, LuBell } from 'react-icons/lu';
import useFetch from '../../hooks/useFetch';
import ReminderSettings from './ReminderSettings';
import DashboardLayout from '../../components/layouts/DashboardLayout';
import { Avatar } from '../../components/layouts/DashboardLayout';
import axiosInstance from '../../components/utils/axiosInstance';
import { API_PATHS } from '../../components/utils/apiPaths';
import { getErrorMessage, downloadText } from '../../components/utils/helper';
import { PageHeader, Field, Select, Textarea, Toggle, Spinner, Callout, ConfirmDialog } from '../../components/ui';
import Input from '../../components/Inputs/Input';
import { useUser } from '../../context/userContext';
import { useTheme } from '../../context/themeContext';

const STAGES = [['', 'Prefer not to say'], ['student', 'Student'], ['graduate', 'Recent graduate'], ['early', 'Early career (0–3 yrs)'], ['mid', 'Mid-level (3–7 yrs)'], ['senior', 'Senior (7+ yrs)'], ['career-change', 'Changing careers'], ['returning', 'Returning after a break']];

const Section = ({ icon: Icon, title, description, children }) => (
  <section className="card p-5">
    <div className="flex items-start gap-3 mb-4"><Icon className="text-primary mt-0.5" /><div><h2 className="font-semibold">{title}</h2>{description && <p className="text-sm text-muted">{description}</p>}</div></div>
    {children}
  </section>
);

const Settings = () => {
  const { user, updateuser } = useUser();
  const { theme, setTheme } = useTheme();
  const navigate = useNavigate();
  const [form, setForm] = useState({ name: user.name, headline: user.headline || '', location: user.location || '', phone: user.phone || '', bio: user.bio || '', targetRole: user.targetRole || '', careerStage: user.careerStage || '', links: { website: '', linkedin: '', github: '', ...user.links } });
  const [saving, setSaving] = useState(null);
  const [pw, setPw] = useState({ currentPassword: '', newPassword: '' });
  const [del, setDel] = useState({ open: false, password: '' });
  const avatarRef = useRef(null);
  const caps = useFetch(API_PATHS.CAPABILITIES);

  const patch = async (body, label) => {
    setSaving(label);
    try { const r = await axiosInstance.patch(API_PATHS.USER.ME, body); updateuser(r.data.data.user); toast.success('Saved'); } catch (err) { toast.error(getErrorMessage(err)); } finally { setSaving(null); }
  };
  const uploadAvatar = async (file) => {
    if (!file) return;
    const fd = new FormData(); fd.append('image', file);
    setSaving('avatar');
    try { const r = await axiosInstance.post(API_PATHS.USER.AVATAR, fd); updateuser(r.data.data.user); toast.success('Photo updated'); } catch (err) { toast.error(getErrorMessage(err)); } finally { setSaving(null); }
  };
  const removeAvatar = async () => { try { const r = await axiosInstance.delete(API_PATHS.USER.AVATAR); updateuser(r.data.data.user); } catch (err) { toast.error(getErrorMessage(err)); } };
  const changePassword = async (e) => {
    e.preventDefault(); setSaving('pw');
    try { await axiosInstance.post(API_PATHS.AUTH.CHANGE_PASSWORD, pw); toast.success('Password changed. Other devices were signed out.'); setPw({ currentPassword: '', newPassword: '' }); } catch (err) { toast.error(getErrorMessage(err)); } finally { setSaving(null); }
  };
  const logoutAll = async () => { try { await axiosInstance.post(API_PATHS.AUTH.LOGOUT_ALL); updateuser(null); navigate('/login'); } catch (err) { toast.error(getErrorMessage(err)); } };
  const exportData = async () => { try { const r = await axiosInstance.get(API_PATHS.USER.EXPORT); downloadText('cvibe-export.json', JSON.stringify(r.data.data, null, 2), 'application/json'); } catch (err) { toast.error(getErrorMessage(err)); } };
  const deleteAccount = async () => {
    try { await axiosInstance.delete(API_PATHS.USER.ME, { data: { password: del.password, confirm: 'DELETE' } }); updateuser(null); toast.success('Your account and data were deleted'); navigate('/'); } catch (err) { toast.error(getErrorMessage(err)); throw err; }
  };
  const set = (k) => (e) => setForm({ ...form, [k]: e.target.value });

  return (
    <DashboardLayout>
      <PageHeader title="Profile & settings" />
      <div className="max-w-3xl space-y-4">
        <Section icon={LuUser} title="Profile" description="Used to prefill new resumes and your portfolio.">
          <div className="flex items-center gap-3 mb-4">
            <Avatar user={user} size={56} />
            <button type="button" className="btn-secondary btn-sm" onClick={() => avatarRef.current?.click()} disabled={saving === 'avatar'}>{saving === 'avatar' ? <Spinner /> : <LuUpload />} Upload photo</button>
            {user.avatarUrl && <button type="button" className="btn-ghost btn-sm" onClick={removeAvatar}>Remove</button>}
            <input ref={avatarRef} type="file" className="hidden" accept="image/png,image/jpeg,image/webp" onChange={(e) => { uploadAvatar(e.target.files?.[0]); e.target.value = ''; }} />
          </div>
          <div className="grid sm:grid-cols-2 gap-3">
            <Field label="Name" required><input className="input" value={form.name} onChange={set('name')} /></Field>
            <Field label="Headline"><input className="input" value={form.headline} onChange={set('headline')} /></Field>
            <Field label="Location"><input className="input" value={form.location} onChange={set('location')} /></Field>
            <Field label="Phone"><input className="input" value={form.phone} onChange={set('phone')} /></Field>
            <Field label="Target role"><input className="input" value={form.targetRole} onChange={set('targetRole')} /></Field>
            <Field label="Career stage"><Select value={form.careerStage} onChange={set('careerStage')}>{STAGES.map(([v, l]) => <option key={v} value={v}>{l}</option>)}</Select></Field>
            <Field label="Website"><input className="input" value={form.links.website} onChange={(e) => setForm({ ...form, links: { ...form.links, website: e.target.value } })} /></Field>
            <Field label="LinkedIn"><input className="input" value={form.links.linkedin} onChange={(e) => setForm({ ...form, links: { ...form.links, linkedin: e.target.value } })} /></Field>
            <Field label="GitHub"><input className="input" value={form.links.github} onChange={(e) => setForm({ ...form, links: { ...form.links, github: e.target.value } })} /></Field>
          </div>
          <div className="mt-3"><Field label="Bio"><Textarea rows={3} value={form.bio} onChange={set('bio')} /></Field></div>
          <p className="text-xs text-muted mt-2">Email: {user.email}</p>
          <button type="button" className="btn-primary mt-4" disabled={saving === 'profile' || !form.name.trim()} onClick={() => patch({ ...form, onboardingCompleted: true }, 'profile')}>{saving === 'profile' && <Spinner />} Save profile</button>
        </Section>

        <Section icon={LuHeart} title="Soft skills & personality" description="Self-assessed strengths, linked to real experience, and an optional personality snapshot.">
          <p className="text-sm text-muted mb-3">{(user.softSkills || []).length ? `${user.softSkills.length} soft skill${user.softSkills.length === 1 ? '' : 's'} rated.` : 'Nothing added yet.'} You choose separately whether each part appears on your portfolio.</p>
          <Link to="/career-profile" className="btn-secondary btn-sm">Open soft skills & personality</Link>
        </Section>

        <Section icon={LuEye} title="Privacy & recruiter visibility">
          <Toggle checked={user.recruiterVisible} onChange={(v) => patch({ recruiterVisible: v }, 'privacy')} label="Let recruiters discover my public portfolio"
            description="Only works while your portfolio is published. Recruiters see public portfolio fields only and can send interview invitations, which you may accept or decline." />
          <p className="text-xs text-muted mt-3">Resumes, applications, analyses and cover letters are always private to you. Community posts share only a redacted snapshot you explicitly choose to post.</p>
        </Section>

        <Section icon={LuBell} title="Reminders" description="Choose what you're reminded about, how early, and how often.">
          <ReminderSettings user={user} onSaved={updateuser} emailConfigured={Boolean(caps.data?.email?.configured)} />
        </Section>

        <Section icon={LuPalette} title="Appearance">
          <div className="flex gap-2">{['light', 'dark'].map((t) => <button key={t} type="button" onClick={() => setTheme(t)} aria-pressed={theme === t} className={`btn-secondary capitalize ${theme === t ? 'ring-2 ring-[var(--ring)] border-primary' : ''}`}>{t}</button>)}</div>
        </Section>

        <Section icon={LuShield} title="Security">
          <form onSubmit={changePassword} className="grid sm:grid-cols-2 gap-3 items-end">
            <Input type="password" label="Current password" value={pw.currentPassword} onChange={(e) => setPw({ ...pw, currentPassword: e.target.value })} autoComplete="current-password" />
            <Input type="password" label="New password" value={pw.newPassword} onChange={(e) => setPw({ ...pw, newPassword: e.target.value })} autoComplete="new-password" hint="8+ characters with a letter and a number." />
            <div><button type="submit" className="btn-primary" disabled={saving === 'pw' || !pw.currentPassword || pw.newPassword.length < 8}>{saving === 'pw' && <Spinner />} Change password</button></div>
          </form>
          <div className="border-t border-line mt-5 pt-4 flex items-center justify-between gap-3">
            <p className="text-sm text-muted">Sign out of every device and browser.</p>
            <button type="button" className="btn-secondary" onClick={logoutAll}><LuLogOut /> Sign out everywhere</button>
          </div>
        </Section>

        <Section icon={LuDatabase} title="Your data">
          <div className="flex flex-wrap gap-2">
            <button type="button" className="btn-secondary" onClick={exportData}><LuDownload /> Export all my data (JSON)</button>
            <button type="button" className="btn-danger" onClick={() => setDel({ open: true, password: '' })}><LuTrash2 /> Delete account</button>
          </div>
        </Section>
      </div>
      <ConfirmDialog open={del.open} danger title="Delete your account?" confirmText="Delete everything" requireText="DELETE" onCancel={() => setDel({ open: false, password: '' })} onConfirm={deleteAccount}
        message={<div className="space-y-3"><p>This permanently deletes your account, resumes, versions, reports, applications, cover letters, portfolio and uploaded files. This cannot be undone.</p><Callout tone="warn">Consider exporting your data first.</Callout><Input type="password" label="Your password" value={del.password} onChange={(e) => setDel({ ...del, password: e.target.value })} autoComplete="current-password" /></div>} />
    </DashboardLayout>
  );
};

export default Settings;
