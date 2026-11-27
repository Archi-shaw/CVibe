import React, { useMemo, useState } from 'react';
import toast from 'react-hot-toast';
import axiosInstance from '../../components/utils/axiosInstance';
import { API_PATHS } from '../../components/utils/apiPaths';
import { getErrorMessage, timeAgo } from '../../components/utils/helper';
import { Field, Select, Toggle, Spinner, Badge } from '../../components/ui';
import useFetch from '../../hooks/useFetch';

const browserZone = () => { try { return Intl.DateTimeFormat().resolvedOptions().timeZone || 'UTC'; } catch { return 'UTC'; } };
const allZones = () => { try { return Intl.supportedValuesOf('timeZone'); } catch { return ['UTC', 'Europe/London', 'America/New_York', 'America/Los_Angeles', 'Asia/Kolkata', 'Asia/Tokyo']; } };
const hourLabel = (h) => new Date(2000, 0, 1, h).toLocaleTimeString([], { hour: 'numeric' });
const DEFAULTS = { interviews: true, followUps: true, interviewLeadHours: 24, frequency: 'immediate', dailyHour: 8 };

// Email reminder preferences: what, how early, how often, and in which time zone.
export default function ReminderSettings({ user, onSaved, emailConfigured }) {
  const [enabled, setEnabled] = useState(Boolean(user.emailReminders));
  const [timeZone, setTimeZone] = useState(user.timeZone || browserZone());
  const [prefs, setPrefs] = useState({ ...DEFAULTS, ...(user.reminderPrefs || {}) });
  const [saving, setSaving] = useState(false);
  const history = useFetch(API_PATHS.USER.REMINDERS);
  const zones = useMemo(() => { const z = allZones(); return z.includes(timeZone) ? z : [timeZone, ...z]; }, [timeZone]);
  const set = (k, v) => setPrefs((p) => ({ ...p, [k]: v }));

  const save = async () => {
    setSaving(true);
    try {
      const r = await axiosInstance.patch(API_PATHS.USER.ME, { emailReminders: enabled, timeZone, reminderPrefs: prefs });
      onSaved(r.data.data.user); toast.success('Reminder settings saved'); history.reload();
    } catch (err) { toast.error(getErrorMessage(err)); } finally { setSaving(false); }
  };

  return (
    <div className="space-y-4">
      <Toggle checked={enabled} onChange={setEnabled} label="Email me reminders" description="Off by default. In-app reminders on your dashboard and in the bell menu work either way." />
      {enabled && (
        <div className="space-y-3 pl-1">
          <div className="flex flex-wrap gap-x-5 gap-y-2">
            <label className="flex items-center gap-2 text-sm"><input type="checkbox" checked={prefs.interviews} onChange={(e) => set('interviews', e.target.checked)} /> Upcoming interviews</label>
            <label className="flex items-center gap-2 text-sm"><input type="checkbox" checked={prefs.followUps} onChange={(e) => set('followUps', e.target.checked)} /> Follow-ups that are due</label>
          </div>
          <div className="grid sm:grid-cols-2 gap-3">
            <Field label="Remind me about interviews"><Select value={prefs.interviewLeadHours} onChange={(e) => set('interviewLeadHours', Number(e.target.value))} disabled={!prefs.interviews}><option value={2}>2 hours before</option><option value={24}>1 day before</option><option value={48}>2 days before</option></Select></Field>
            <Field label="How often"><Select value={prefs.frequency} onChange={(e) => set('frequency', e.target.value)}><option value="immediate">As soon as something is due</option><option value="daily">One daily digest</option></Select></Field>
            {prefs.frequency === 'daily' && <Field label="Send the digest at" hint="Covers the next 24 hours."><Select value={prefs.dailyHour} onChange={(e) => set('dailyHour', Number(e.target.value))}>{Array.from({ length: 24 }, (_, h) => <option key={h} value={h}>{hourLabel(h)}</option>)}</Select></Field>}
            <Field label="Time zone" hint={`Your browser reports ${browserZone()}.`}><Select value={timeZone} onChange={(e) => setTimeZone(e.target.value)}>{zones.map((z) => <option key={z} value={z}>{z.replace(/_/g, ' ')}</option>)}</Select></Field>
          </div>
        </div>
      )}
      {!emailConfigured && <p className="text-xs text-amber-600 dark:text-amber-400">This server has no email service configured yet, so reminder emails will not be sent until an administrator sets up SMTP. Your settings are saved.</p>}
      <button type="button" className="btn-primary" onClick={save} disabled={saving || (enabled && !prefs.interviews && !prefs.followUps)}>{saving && <Spinner />} Save reminder settings</button>
      {history.data?.recent?.length > 0 && (
        <div>
          <p className="text-xs font-medium text-muted mb-1">Recent reminder emails</p>
          <ul className="text-xs space-y-1">{history.data.recent.map((d, i) => <li key={i} className="flex items-center gap-2"><Badge tone={d.status === 'sent' ? 'good' : 'warn'}>{d.status}</Badge> {d.items} item{d.items === 1 ? '' : 's'} · {timeAgo(d.at)}{d.error && <span className="text-subtle">({d.error}; retried automatically)</span>}</li>)}</ul>
        </div>
      )}
    </div>
  );
}
