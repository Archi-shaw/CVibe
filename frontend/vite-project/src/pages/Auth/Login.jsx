import React, { useState } from 'react';
import { Link, useLocation, useNavigate } from 'react-router-dom';
import Input from '../../components/Inputs/Input';
import { validateEmail, getErrorMessage, postAuthPath } from '../../components/utils/helper';
import { useUser } from '../../context/userContext';
import axiosInstance from '../../components/utils/axiosInstance';
import { API_PATHS } from '../../components/utils/apiPaths';
import { Spinner } from '../../components/ui';
import AuthLayout from './AuthLayout';

const Login = () => {
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  const navigate = useNavigate();
  const location = useLocation();
  const { updateuser } = useUser();

  const handleLogin = async (e) => {
    e.preventDefault();
    if (!validateEmail(email)) { setError('Please enter a valid email address'); return; }
    if (!password) { setError('Please enter your password'); return; }
    setError(''); setBusy(true);
    try {
      const res = await axiosInstance.post(API_PATHS.AUTH.LOGIN, { email, password });
      updateuser(res.data.data.user);
      navigate(postAuthPath(res.data.data.user, location.state?.from), { replace: true });
    } catch (err) {
      setError(getErrorMessage(err, 'Something went wrong. Please try again.'));
    } finally { setBusy(false); }
  };

  return (
    <AuthLayout title="Welcome back" subtitle="Sign in to continue to your workspace.">
      <form onSubmit={handleLogin} className="space-y-4" noValidate>
        <Input value={email} onChange={(e) => setEmail(e.target.value)} label="Email address" placeholder="you@example.com" type="email" autoComplete="email" />
        <div>
          <Input value={password} onChange={(e) => setPassword(e.target.value)} label="Password" placeholder="Your password" type="password" autoComplete="current-password" />
          <div className="text-right mt-1.5"><Link to="/forgot-password" className="text-xs link">Forgot password?</Link></div>
        </div>
        {error && <p className="text-red-600 text-sm" role="alert">{error}</p>}
        <button type="submit" className="btn-primary w-full py-2.5" disabled={busy}>{busy && <Spinner />} Sign in</button>
        <p className="text-sm text-muted text-center">Don't have an account? <Link to="/signup" className="link font-medium">Create one</Link></p>
      </form>
    </AuthLayout>
  );
};

export default Login;
