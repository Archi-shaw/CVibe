import React, { useState } from 'react';
import toast from 'react-hot-toast';
import { LuSend, LuPlay, LuCheck, LuX } from 'react-icons/lu';
import useFetch from '../../hooks/useFetch';
import axiosInstance from '../../components/utils/axiosInstance';
import { API_PATHS } from '../../components/utils/apiPaths';
import { getErrorMessage } from '../../components/utils/helper';
import { Callout, Skeleton, Spinner } from '../../components/ui';

// Email delivery health: configuration, a live SMTP check, and reminder delivery counts.
export default function EmailPanel() {
  const status = useFetch(API_PATHS.ADMIN.EMAIL);
  const [busy, setBusy] = useState(null);
  const [sweep, setSweep] = useState(null);
  const run = async (kind) => {
    setBusy(kind);
    try {
      if (kind === 'test') { await axiosInstance.post(API_PATHS.ADMIN.EMAIL_TEST); toast.success('Test email sent to the configured test address'); }
      else { const r = await axiosInstance.post(API_PATHS.ADMIN.RUN_REMINDERS); setSweep(r.data.data); }
      status.reload();
    } catch (err) { toast.error(getErrorMessage(err)); } finally { setBusy(null); }
  };
  const s = status.data;
  if (status.error) return <Callout tone="warn">{status.error}</Callout>;
  if (!s) return <Skeleton className="h-32" />;
  const Row = ({ ok, children }) => <li className="flex items-center gap-2 text-sm">{ok ? <LuCheck className="text-emerald-600" /> : <LuX className="text-red-600" />}{children}</li>;
  return (
    <div className="space-y-4 max-w-2xl">
      <ul className="card p-4 space-y-1.5">
        <Row ok={s.configured}>{s.configured ? 'SMTP is configured' : 'SMTP is not configured (set SMTP_HOST and related variables)'}</Row>
        {s.configured && <Row ok={s.connection.ok}>{s.connection.ok ? 'Connection and login succeed' : `Connection failed (${s.connection.error})`}</Row>}
        {s.configured && <Row ok={s.testRecipientConfigured}>{s.testRecipientConfigured ? 'A test recipient (SMTP_TEST_TO) is configured' : 'No SMTP_TEST_TO, so test emails are disabled'}</Row>}
        <li className="text-sm text-muted pt-1">Reminder emails in the last 7 days: {s.last7Days.sent} sent, {s.last7Days.failed} failed.</li>
      </ul>
      {s.problems.length > 0 && <Callout tone="warn" title="Configuration warnings"><ul className="list-disc pl-4">{s.problems.map((p) => <li key={p}>{p}</li>)}</ul></Callout>}
      <div className="flex flex-wrap gap-2">
        <button type="button" className="btn-secondary" disabled={busy || !s.configured || !s.testRecipientConfigured} onClick={() => run('test')}>{busy === 'test' ? <Spinner /> : <LuSend />} Send test email</button>
        <button type="button" className="btn-secondary" disabled={busy || !s.configured} onClick={() => run('sweep')}>{busy === 'sweep' ? <Spinner /> : <LuPlay />} Run reminder sweep now</button>
      </div>
      {sweep && <p className="text-sm text-muted">{sweep.skipped ? 'Skipped: SMTP is not configured.' : `Checked ${sweep.users} user(s): ${sweep.sent} reminder(s) sent, ${sweep.failed} failed${sweep.paused ? `, ${sweep.paused} paused after repeated failures` : ''}.`}</p>}
    </div>
  );
}
