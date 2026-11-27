import React, { useState } from 'react';
import PublicLayout from '../../components/layouts/PublicLayout';
import axiosInstance from '../../components/utils/axiosInstance';
import { API_PATHS } from '../../components/utils/apiPaths';
import { getErrorMessage } from '../../components/utils/helper';
import { Field, Select, Textarea, Spinner, Callout } from '../../components/ui';
import { useUser } from '../../context/userContext';

const Contact = () => {
  const { user } = useUser();
  const [form, setForm] = useState({ name: user?.name || '', email: user?.email || '', topic: 'general', message: '' });
  const [state, setState] = useState({ busy: false, done: false, error: '' });
  const submit = async (e) => {
    e.preventDefault();
    setState({ busy: true, done: false, error: '' });
    try { await axiosInstance.post(API_PATHS.CONTACT, form); setState({ busy: false, done: true, error: '' }); } catch (err) { setState({ busy: false, done: false, error: getErrorMessage(err) }); }
  };
  return (
    <PublicLayout>
      <div className="max-w-xl mx-auto px-4 sm:px-6 py-16">
        <h1 className="text-4xl font-extrabold">Contact us</h1>
        <p className="text-muted mt-3">Questions, feedback, privacy requests or partnership ideas — send us a message.</p>
        {state.done ? <div className="mt-8"><Callout title="Message received">Thanks for reaching out. We'll reply to {form.email}.</Callout></div> : (
          <form onSubmit={submit} className="card p-6 mt-8 space-y-4">
            <div className="grid sm:grid-cols-2 gap-3">
              <Field label="Name" required><input className="input" value={form.name} onChange={(e) => setForm({ ...form, name: e.target.value })} autoComplete="name" required /></Field>
              <Field label="Email" required><input className="input" type="email" value={form.email} onChange={(e) => setForm({ ...form, email: e.target.value })} autoComplete="email" required /></Field>
            </div>
            <Field label="Topic"><Select value={form.topic} onChange={(e) => setForm({ ...form, topic: e.target.value })}><option value="general">General</option><option value="support">Support</option><option value="feedback">Product feedback</option><option value="privacy">Privacy / data request</option><option value="partnership">Partnership</option></Select></Field>
            <Field label="Message" required hint="At least 10 characters."><Textarea rows={6} value={form.message} onChange={(e) => setForm({ ...form, message: e.target.value })} required /></Field>
            {state.error && <Callout tone="warn">{state.error}</Callout>}
            <button type="submit" className="btn-primary" disabled={state.busy}>{state.busy && <Spinner />} Send message</button>
          </form>
        )}
      </div>
    </PublicLayout>
  );
};

export default Contact;
