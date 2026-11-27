import React, { useEffect, useState } from 'react';
import toast from 'react-hot-toast';
import axiosInstance from '../utils/axiosInstance';
import { API_PATHS } from '../utils/apiPaths';
import { getErrorMessage, toLocalInput } from '../utils/helper';
import { Field, Select, Textarea, Spinner } from '../ui';
import { STATUSES } from './statuses';


const EMPTY = { company: '', title: '', status: 'saved', location: '', jobUrl: '', salaryMin: '', salaryMax: '', currency: 'USD', appliedAt: '', interviewAt: '', followUpAt: '', resumeId: '', resumeVersionId: '', coverLetterId: '', jobDescriptionId: '', notes: '' };

// Create or edit an application. `initial` may come from a job match.
export default function ApplicationForm({ initial, application, onSaved, onCancel }) {
  const [form, setForm] = useState(() => {
    if (application) {
      return { ...EMPTY, ...application, salaryMin: application.salaryMin ?? '', salaryMax: application.salaryMax ?? '', appliedAt: toLocalInput(application.appliedAt, false), interviewAt: toLocalInput(application.interviewAt), followUpAt: toLocalInput(application.followUpAt, false), resumeId: application.resume?.id || '', resumeVersionId: application.resumeVersion?.id || '', coverLetterId: application.coverLetter?.id || '', jobDescriptionId: application.jobDescriptionId || '' };
    }
    return { ...EMPTY, ...initial };
  });
  const [resumes, setResumes] = useState([]);
  const [versions, setVersions] = useState([]);
  const [letters, setLetters] = useState([]);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const set = (k) => (e) => setForm((f) => ({ ...f, [k]: e.target.value }));

  useEffect(() => {
    axiosInstance.get(API_PATHS.RESUME.GET_ALL).then((r) => setResumes(r.data.data)).catch(() => {});
    axiosInstance.get(API_PATHS.COVER_LETTERS.LIST).then((r) => setLetters(r.data.data)).catch(() => {});
  }, []);
  useEffect(() => {
    if (!form.resumeId) { setVersions([]); return; }
    axiosInstance.get(API_PATHS.RESUME.VERSIONS(form.resumeId)).then((r) => setVersions(r.data.data.filter((v) => !v.auto))).catch(() => setVersions([]));
  }, [form.resumeId]);

  const submit = async (e) => {
    e.preventDefault();
    setError('');
    if (!form.company.trim() || !form.title.trim()) { setError('Company and job title are required.'); return; }
    const num = (v) => (v === '' || v == null ? null : Number(v));
    const payload = {
      ...form,
      salaryMin: num(form.salaryMin), salaryMax: num(form.salaryMax),
      appliedAt: form.appliedAt || null, interviewAt: form.interviewAt ? new Date(form.interviewAt).toISOString() : null, followUpAt: form.followUpAt || null,
      resumeId: form.resumeId || null, resumeVersionId: form.resumeVersionId || null, coverLetterId: form.coverLetterId || null, jobDescriptionId: form.jobDescriptionId || null,
    };
    for (const k of ['id', 'resume', 'resumeVersion', 'coverLetter', 'statusHistory', 'createdAt', 'updatedAt', 'jobDescription']) delete payload[k];
    setBusy(true);
    try {
      const res = application
        ? await axiosInstance.patch(API_PATHS.APPLICATIONS.ONE(application.id), payload)
        : await axiosInstance.post(API_PATHS.APPLICATIONS.LIST, payload);
      toast.success(application ? 'Application updated' : 'Application added');
      onSaved?.(res.data.data);
    } catch (err) { setError(getErrorMessage(err)); } finally { setBusy(false); }
  };

  return (
    <form onSubmit={submit} className="space-y-3">
      <div className="grid sm:grid-cols-2 gap-3">
        <Field label="Company" required><input className="input" value={form.company} onChange={set('company')} autoFocus /></Field>
        <Field label="Job title" required><input className="input" value={form.title} onChange={set('title')} /></Field>
        <Field label="Status"><Select value={form.status} onChange={set('status')}>{STATUSES.map(([v, l]) => <option key={v} value={v}>{l}</option>)}</Select></Field>
        <Field label="Location"><input className="input" value={form.location} onChange={set('location')} placeholder="Remote / City" /></Field>
        <Field label="Job URL"><input className="input" value={form.jobUrl} onChange={set('jobUrl')} placeholder="https://" /></Field>
        <div className="grid grid-cols-[1fr_1fr_80px] gap-2">
          <Field label="Salary min"><input className="input" type="number" min="0" value={form.salaryMin} onChange={set('salaryMin')} /></Field>
          <Field label="Salary max"><input className="input" type="number" min="0" value={form.salaryMax} onChange={set('salaryMax')} /></Field>
          <Field label="Currency"><input className="input" value={form.currency} maxLength={8} onChange={set('currency')} /></Field>
        </div>
        <Field label="Applied on"><input className="input" type="date" value={form.appliedAt} onChange={set('appliedAt')} /></Field>
        <Field label="Interview date & time"><input className="input" type="datetime-local" value={form.interviewAt} onChange={set('interviewAt')} /></Field>
        <Field label="Follow up on"><input className="input" type="date" value={form.followUpAt} onChange={set('followUpAt')} /></Field>
        <Field label="Cover letter"><Select value={form.coverLetterId} onChange={set('coverLetterId')}><option value="">None</option>{letters.map((l) => <option key={l.id} value={l.id}>{l.title}</option>)}</Select></Field>
        <Field label="Resume"><Select value={form.resumeId} onChange={(e) => setForm((f) => ({ ...f, resumeId: e.target.value, resumeVersionId: '' }))}><option value="">None</option>{resumes.map((r) => <option key={r.id} value={r.id}>{r.title}</option>)}</Select></Field>
        <Field label="Resume version" hint={form.resumeId && !versions.length ? 'No saved versions — save one from the editor to lock the exact content you sent.' : 'The exact snapshot you sent.'}>
          <Select value={form.resumeVersionId} onChange={set('resumeVersionId')} disabled={!form.resumeId}><option value="">Latest (no snapshot)</option>{versions.map((v) => <option key={v.id} value={v.id}>{v.name}</option>)}</Select>
        </Field>
      </div>
      <Field label="Notes"><Textarea rows={3} value={form.notes} onChange={set('notes')} placeholder="Recruiter name, referral, prep notes…" /></Field>
      {error && <p className="text-sm text-red-600">{error}</p>}
      <div className="flex justify-end gap-2 pt-1">
        {onCancel && <button type="button" className="btn-secondary" onClick={onCancel}>Cancel</button>}
        <button type="submit" className="btn-primary" disabled={busy}>{busy && <Spinner />}{application ? 'Save changes' : 'Add application'}</button>
      </div>
    </form>
  );
}
