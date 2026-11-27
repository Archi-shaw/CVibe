import React, { useState } from 'react';
import { Link } from 'react-router-dom';
import Input from '../../components/Inputs/Input';
import axiosInstance from '../../components/utils/axiosInstance';
import { API_PATHS } from '../../components/utils/apiPaths';
import { getErrorMessage, validateEmail } from '../../components/utils/helper';
import { Spinner, Callout } from '../../components/ui';
import AuthLayout from './AuthLayout';

const ForgotPassword = () => {
  const [email, setEmail] = useState('');
  const [state, setState] = useState({ busy: false, done: '', error: '' });
  const submit = async (e) => {
    e.preventDefault();
    if (!validateEmail(email)) { setState({ busy: false, done: '', error: 'Please enter a valid email address' }); return; }
    setState({ busy: true, done: '', error: '' });
    try { const r = await axiosInstance.post(API_PATHS.AUTH.FORGOT, { email }); setState({ busy: false, done: r.data.data.message, error: '' }); } catch (err) { setState({ busy: false, done: '', error: getErrorMessage(err) }); }
  };
  return (
    <AuthLayout title="Reset your password" subtitle="Enter your account email and we'll send you a reset link.">
      {state.done ? <Callout title="Check your email">{state.done} The link expires in 1 hour.</Callout> : (
        <form onSubmit={submit} className="space-y-4" noValidate>
          <Input value={email} onChange={(e) => setEmail(e.target.value)} label="Email address" type="email" autoComplete="email" />
          {state.error && <p className="text-red-600 text-sm" role="alert">{state.error}</p>}
          <button type="submit" className="btn-primary w-full py-2.5" disabled={state.busy}>{state.busy && <Spinner />} Send reset link</button>
        </form>
      )}
      <p className="text-sm text-muted text-center mt-6"><Link to="/login" className="link">Back to sign in</Link></p>
    </AuthLayout>
  );
};

export default ForgotPassword;
