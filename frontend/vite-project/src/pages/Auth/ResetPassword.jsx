import React, { useState } from 'react';
import { Link, useNavigate, useSearchParams } from 'react-router-dom';
import toast from 'react-hot-toast';
import Input from '../../components/Inputs/Input';
import axiosInstance from '../../components/utils/axiosInstance';
import { API_PATHS } from '../../components/utils/apiPaths';
import { getErrorMessage } from '../../components/utils/helper';
import { Spinner, Callout } from '../../components/ui';
import AuthLayout from './AuthLayout';

const ResetPassword = () => {
  const [params] = useSearchParams();
  const token = params.get('token') || '';
  const [pw, setPw] = useState('');
  const [confirm, setConfirm] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const navigate = useNavigate();
  const submit = async (e) => {
    e.preventDefault();
    if (pw !== confirm) { setError('Passwords do not match'); return; }
    setBusy(true); setError('');
    try { await axiosInstance.post(API_PATHS.AUTH.RESET, { token, password: pw }); toast.success('Password updated — please sign in'); navigate('/login'); } catch (err) { setError(getErrorMessage(err)); } finally { setBusy(false); }
  };
  return (
    <AuthLayout title="Choose a new password">
      {token.length !== 64 ? <Callout tone="warn" title="Invalid link">This reset link is incomplete. <Link to="/forgot-password" className="link">Request a new one</Link>.</Callout> : (
        <form onSubmit={submit} className="space-y-4" noValidate>
          <Input type="password" label="New password" value={pw} onChange={(e) => setPw(e.target.value)} autoComplete="new-password" hint="8+ characters with a letter and a number." />
          <Input type="password" label="Confirm password" value={confirm} onChange={(e) => setConfirm(e.target.value)} autoComplete="new-password" />
          {error && <p className="text-red-600 text-sm" role="alert">{error}</p>}
          <button type="submit" className="btn-primary w-full py-2.5" disabled={busy || pw.length < 8}>{busy && <Spinner />} Update password</button>
        </form>
      )}
    </AuthLayout>
  );
};

export default ResetPassword;
