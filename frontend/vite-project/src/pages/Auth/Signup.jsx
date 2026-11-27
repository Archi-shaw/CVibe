import React, { useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import Input from '../../components/Inputs/Input';
import { validateEmail, getErrorMessage, postAuthPath } from '../../components/utils/helper';
import { useUser } from '../../context/userContext';
import axiosInstance from '../../components/utils/axiosInstance';
import { API_PATHS } from '../../components/utils/apiPaths';
import { Spinner } from '../../components/ui';
import AuthLayout from './AuthLayout';

const Signup = () => {
  const [form, setForm] = useState({ name: '', email: '', password: '', accountType: 'user', company: '' });
  const [agree, setAgree] = useState(false);
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  const navigate = useNavigate();
  const { updateuser } = useUser();
  const set = (k) => (e) => setForm({ ...form, [k]: e.target.value });

  const handleSignup = async (e) => {
    e.preventDefault();
    if (!form.name.trim()) return setError('Please enter your name');
    if (!validateEmail(form.email)) return setError('Please enter a valid email address');
    if (form.password.length < 8 || !/[A-Za-z]/.test(form.password) || !/\d/.test(form.password)) return setError('Password must be at least 8 characters and include a letter and a number');
    if (!agree) return setError('Please accept the terms and privacy policy');
    setError(''); setBusy(true);
    try {
      const res = await axiosInstance.post(API_PATHS.AUTH.REGISTER, form);
      updateuser(res.data.data.user);
      navigate(postAuthPath(res.data.data.user), { replace: true });
    } catch (err) {
      setError(getErrorMessage(err));
    } finally { setBusy(false); }
  };

  return (
    <AuthLayout title="Create your account" subtitle="Free to use. Your data stays private.">
      <form onSubmit={handleSignup} className="space-y-4" noValidate>
        <div className="grid grid-cols-2 gap-2" role="radiogroup" aria-label="Account type">
          {[['user', 'Job seeker'], ['recruiter', 'Recruiter']].map(([v, l]) => (
            <button key={v} type="button" role="radio" aria-checked={form.accountType === v} onClick={() => setForm({ ...form, accountType: v })}
              className={`rounded-lg border px-3 py-2 text-sm font-medium ${form.accountType === v ? 'border-primary bg-primary/10 text-primary' : 'border-line text-muted'}`}>{l}</button>
          ))}
        </div>
        <Input value={form.name} onChange={set('name')} label="Full name" placeholder="Jane Doe" autoComplete="name" />
        <Input value={form.email} onChange={set('email')} label="Email address" placeholder="you@example.com" type="email" autoComplete="email" />
        <Input value={form.password} onChange={set('password')} label="Password" placeholder="At least 8 characters" type="password" autoComplete="new-password" hint="Use 8+ characters with at least one letter and one number." />
        {form.accountType === 'recruiter' && <Input value={form.company} onChange={set('company')} label="Company" placeholder="Where you recruit for" />}
        <label className="flex items-start gap-2 text-sm text-muted"><input type="checkbox" className="mt-1" checked={agree} onChange={(e) => setAgree(e.target.checked)} /> <span>I agree to the <Link to="/terms" className="link" target="_blank">Terms</Link> and <Link to="/privacy" className="link" target="_blank">Privacy Policy</Link>.</span></label>
        {error && <p className="text-red-600 text-sm" role="alert">{error}</p>}
        <button type="submit" className="btn-primary w-full py-2.5" disabled={busy}>{busy && <Spinner />} Create account</button>
        <p className="text-sm text-muted text-center">Already have an account? <Link to="/login" className="link font-medium">Sign in</Link></p>
      </form>
    </AuthLayout>
  );
};

export default Signup;
