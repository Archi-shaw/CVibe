import React, { useState } from 'react';
import toast from 'react-hot-toast';
import Modal from './Modal';
import { Field, Select, Textarea, Spinner } from './ui';
import axiosInstance from './utils/axiosInstance';
import { getErrorMessage } from './utils/helper';

const CATEGORIES = [['spam', 'Spam or scam'], ['harassment', 'Harassment or abuse'], ['inappropriate', 'Inappropriate content'], ['privacy', 'Shares personal information'], ['impersonation', 'Impersonation'], ['other', 'Something else']];

// Report a post, comment or user. `url` is the report endpoint; moderators review every report.
export default function ReportDialog({ url, title = 'Report', onClose }) {
  const [category, setCategory] = useState('spam');
  const [reason, setReason] = useState('');
  const [busy, setBusy] = useState(false);
  const submit = async () => {
    setBusy(true);
    try { await axiosInstance.post(url, { category, reason }); toast.success('Reported. A moderator will review it.'); onClose(true); } catch (err) { toast.error(getErrorMessage(err)); } finally { setBusy(false); }
  };
  return (
    <Modal isOpen={Boolean(url)} onClose={() => onClose(false)} title={title} size="sm"
      footer={<><button type="button" className="btn-secondary" onClick={() => onClose(false)}>Cancel</button><button type="button" className="btn-danger" disabled={busy || reason.trim().length < 3} onClick={submit}>{busy && <Spinner />} Report</button></>}>
      <div className="space-y-3">
        <Field label="What kind of problem?"><Select value={category} onChange={(e) => setCategory(e.target.value)}>{CATEGORIES.map(([v, l]) => <option key={v} value={v}>{l}</option>)}</Select></Field>
        <Field label="Details" hint="A moderator reads this. At least 3 characters."><Textarea rows={3} value={reason} onChange={(e) => setReason(e.target.value)} maxLength={300} /></Field>
      </div>
    </Modal>
  );
}
