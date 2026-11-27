import React, { useState } from 'react';
import { useNavigate, Link } from 'react-router-dom';
import toast from 'react-hot-toast';
import { LuUpload } from 'react-icons/lu';
import axiosInstance from '../../components/utils/axiosInstance';
import { API_PATHS } from '../../components/utils/apiPaths';
import { getErrorMessage } from '../../components/utils/helper';
import { Field, Spinner } from '../../components/ui';

const CreateResumeForm = ({ onDone }) => {
  const [title, setTitle] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const navigate = useNavigate();

  const handleCreate = async (e) => {
    e.preventDefault();
    if (!title.trim()) { setError('Please enter a resume title'); return; }
    setBusy(true); setError('');
    try {
      const res = await axiosInstance.post(API_PATHS.RESUME.CREATE, { title: title.trim() });
      toast.success('Resume created');
      onDone?.();
      navigate(`/resume/${res.data.data.id}`);
    } catch (err) {
      setError(getErrorMessage(err));
    } finally { setBusy(false); }
  };

  return (
    <form onSubmit={handleCreate} className="space-y-4">
      <div>
        <h3 className="text-lg font-semibold">Create a new resume</h3>
        <p className="text-sm text-muted mt-0.5">Give it a name you'll recognize — you can create tailored versions later.</p>
      </div>
      <Field label="Resume title" error={error}>
        <input className="input" autoFocus value={title} onChange={(e) => setTitle(e.target.value)} placeholder="e.g. General SDE Resume" maxLength={120} />
      </Field>
      <button type="submit" className="btn-primary w-full" disabled={busy}>{busy && <Spinner />} Create resume</button>
      <p className="text-center text-sm text-muted">Already have one? <Link to="/resumes/import" className="link inline-flex items-center gap-1" onClick={onDone}><LuUpload /> Import a PDF or DOCX</Link></p>
    </form>
  );
};

export default CreateResumeForm;
