import React, { useState } from 'react';
import toast from 'react-hot-toast';
import { LuHeart, LuPlus, LuTrash2, LuBrain, LuLink, LuEye } from 'react-icons/lu';
import DashboardLayout from '../../components/layouts/DashboardLayout';
import useFetch from '../../hooks/useFetch';
import axiosInstance from '../../components/utils/axiosInstance';
import { API_PATHS } from '../../components/utils/apiPaths';
import { getErrorMessage } from '../../components/utils/helper';
import { PageHeader, Field, Select, Textarea, Toggle, Spinner, Callout, Badge } from '../../components/ui';
import { RadarChart } from '../../components/Charts';
import { useUser } from '../../context/userContext';

const DEFAULTS = ['Communication', 'Leadership', 'Problem-solving', 'Teamwork', 'Collaboration', 'Adaptability', 'Time management', 'Creativity', 'Critical thinking', 'Ownership'];
const MBTI = ['INTJ', 'INTP', 'ENTJ', 'ENTP', 'INFJ', 'INFP', 'ENFJ', 'ENFP', 'ISTJ', 'ISFJ', 'ESTJ', 'ESFJ', 'ISTP', 'ISFP', 'ESTP', 'ESFP'];
const TRAITS = [['openness', 'Openness'], ['conscientiousness', 'Conscientiousness'], ['extraversion', 'Extraversion'], ['agreeableness', 'Agreeableness'], ['neuroticism', 'Neuroticism']];
const toDateInput = (d) => (d ? String(d).slice(0, 10) : '');

function SkillCard({ s, entries, onChange, onRemove }) {
  const linked = new Set((s.links || []).map((l) => `${l.resumeId}:${l.entryId}`));
  const available = (entries || []).filter((e) => !linked.has(`${e.resumeId}:${e.entryId}`));
  return (
    <div className="card p-3.5 space-y-2.5">
      <div className="flex items-center gap-2">
        <input className="input flex-1" value={s.name} onChange={(e) => onChange({ ...s, name: e.target.value })} aria-label="Skill name" maxLength={60} />
        <button type="button" className="btn-ghost p-1.5 hover:text-red-600" onClick={onRemove} aria-label={`Remove ${s.name}`}><LuTrash2 /></button>
      </div>
      <div className="flex items-center gap-1.5" role="radiogroup" aria-label={`${s.name} rating`}>
        {[1, 2, 3, 4, 5].map((n) => <button key={n} type="button" role="radio" aria-checked={s.level === n} aria-label={`${n} of 5`} onClick={() => onChange({ ...s, level: n })} className={`w-8 h-8 rounded-md text-xs font-semibold ${n <= s.level ? 'bg-primary text-white' : 'bg-surface-2 text-muted'}`}>{n}</button>)}
        <span className="text-xs text-muted ml-1">{['', 'Developing', 'Basic', 'Solid', 'Strong', 'Exceptional'][s.level]}</span>
      </div>
      <Textarea rows={2} value={s.evidence || ''} onChange={(e) => onChange({ ...s, evidence: e.target.value })} maxLength={300} placeholder="A real example that shows this skill (private, for your reference)" aria-label={`${s.name} example`} />
      <div>
        <div className="flex flex-wrap gap-1.5">
          {(s.links || []).map((l) => <span key={`${l.resumeId}:${l.entryId}`} className="chip bg-surface-2 text-muted inline-flex items-center gap-1"><LuLink />{l.label || 'Linked entry'}<button type="button" className="ml-0.5 hover:text-red-600" aria-label="Remove link" onClick={() => onChange({ ...s, links: s.links.filter((x) => x !== l) })}>×</button></span>)}
        </div>
        {available.length > 0 && (s.links || []).length < 5 && (
          <Select className="mt-1.5 text-xs" value="" aria-label={`Link ${s.name} to an experience`} onChange={(e) => { const x = available.find((a) => `${a.resumeId}:${a.entryId}` === e.target.value); if (x) onChange({ ...s, links: [...(s.links || []), { resumeId: x.resumeId, entryId: x.entryId, label: x.label }] }); }}>
            <option value="">Link to an experience or project…</option>
            {available.map((a) => <option key={`${a.resumeId}:${a.entryId}`} value={`${a.resumeId}:${a.entryId}`}>{a.label} ({a.resumeTitle})</option>)}
          </Select>
        )}
      </div>
    </div>
  );
}

const CareerProfile = () => {
  const { user, updateuser } = useUser();
  const entries = useFetch(API_PATHS.USER.EXPERIENCE_ENTRIES);
  const portfolio = useFetch(API_PATHS.PORTFOLIO.ME);
  const [skills, setSkills] = useState(() => (user.softSkills || []).map((s) => ({ ...s, links: s.links || [] })));
  const p0 = user.personality || {};
  const [mbti, setMbti] = useState({ code: p0.mbti?.code || '', source: p0.mbti?.source || '', takenAt: toDateInput(p0.mbti?.takenAt) });
  const [big, setBig] = useState(() => ({ source: p0.bigFive?.source || '', takenAt: toDateInput(p0.bigFive?.takenAt), ...Object.fromEntries(TRAITS.map(([k]) => [k, p0.bigFive?.[k] ?? null])) }));
  const [other, setOther] = useState(p0.other || []);
  const [saving, setSaving] = useState(null);

  const saveSkills = async () => {
    setSaving('skills');
    try {
      const r = await axiosInstance.patch(API_PATHS.USER.ME, { softSkills: skills.map((s) => ({ name: s.name.trim(), level: s.level, evidence: s.evidence || '', links: (s.links || []).map(({ resumeId, entryId }) => ({ resumeId, entryId })) })) });
      updateuser(r.data.data.user); setSkills(r.data.data.user.softSkills); toast.success('Soft skills saved');
    } catch (err) { toast.error(getErrorMessage(err)); } finally { setSaving(null); }
  };
  const savePersonality = async () => {
    setSaving('personality');
    const date = (d) => (d ? new Date(`${d}T00:00:00Z`).toISOString() : null);
    try {
      const r = await axiosInstance.patch(API_PATHS.USER.ME, { personality: {
        mbti: { code: mbti.code, source: mbti.source, takenAt: date(mbti.takenAt) },
        bigFive: { ...Object.fromEntries(TRAITS.map(([k]) => [k, big[k] == null || big[k] === '' ? null : Number(big[k])])), source: big.source, takenAt: date(big.takenAt) },
        other: other.filter((o) => o.name.trim() && o.result.trim()),
      } });
      updateuser(r.data.data.user); toast.success('Personality snapshot saved');
    } catch (err) { toast.error(getErrorMessage(err)); } finally { setSaving(null); }
  };
  const toggle = async (key, value) => {
    try { const r = await axiosInstance.put(API_PATHS.PORTFOLIO.ME, { [key]: value }); portfolio.setData(r.data.data); toast.success(value ? 'Shown on your portfolio' : 'Hidden from your portfolio'); } catch (err) { toast.error(getErrorMessage(err)); }
  };

  const rated = skills.filter((s) => s.name.trim());
  const hasPersonality = mbti.code || TRAITS.some(([k]) => big[k] != null) || other.length > 0;
  return (
    <DashboardLayout>
      <PageHeader title="Soft skills & personality" description="An optional, self-reported side of your profile. You decide what, if anything, appears on your portfolio." />
      <div className="max-w-4xl space-y-6">
        <section className="space-y-3">
          <div className="flex items-start gap-2"><LuHeart className="text-primary mt-1" /><div><h2 className="font-semibold">Soft skills</h2><p className="text-sm text-muted">Rate yourself honestly and back each rating with a real example. These are your own assessments, not tests.</p></div></div>
          <div className="grid lg:grid-cols-[minmax(0,1fr)_300px] gap-4 items-start">
            <div className="space-y-3">
              {skills.map((s, i) => <SkillCard key={i} s={s} entries={entries.data} onChange={(n) => setSkills(skills.map((x, j) => (j === i ? n : x)))} onRemove={() => setSkills(skills.filter((_, j) => j !== i))} />)}
              <div className="flex flex-wrap gap-1.5">
                {DEFAULTS.filter((d) => !skills.some((s) => s.name === d)).map((d) => <button key={d} type="button" className="btn-secondary btn-sm" onClick={() => setSkills([...skills, { name: d, level: 3, evidence: '', links: [] }])}><LuPlus /> {d}</button>)}
                {skills.length < 15 && <button type="button" className="btn-ghost btn-sm" onClick={() => setSkills([...skills, { name: 'New skill', level: 3, evidence: '', links: [] }])}><LuPlus /> Custom</button>}
              </div>
              <button type="button" className="btn-primary" disabled={saving === 'skills' || skills.some((s) => !s.name.trim())} onClick={saveSkills}>{saving === 'skills' && <Spinner />} Save soft skills</button>
            </div>
            <div className="card p-4 lg:sticky lg:top-20">
              <p className="text-xs font-medium text-muted mb-2 flex items-center gap-1"><LuEye /> Preview <Badge>self-assessed</Badge></p>
              {rated.length >= 3 ? <RadarChart items={rated.map((s) => ({ name: s.name, value: s.level }))} label="Self-assessed soft skills" /> : <p className="text-xs text-muted">Add at least three skills to see the radar view.</p>}
              <ul className="space-y-1.5 mt-3">{rated.map((s, i) => <li key={i}><div className="flex justify-between text-xs mb-0.5"><span>{s.name}</span><span className="text-muted">{s.level}/5</span></div><div className="h-1.5 rounded-full bg-surface-2"><div className="h-full rounded-full bg-[var(--series-1)]" style={{ width: `${s.level * 20}%` }} /></div></li>)}</ul>
              {portfolio.data && <div className="mt-4 pt-3 border-t border-line"><Toggle checked={Boolean(portfolio.data.showSoftSkills)} onChange={(v) => toggle('showSoftSkills', v)} label="Show on my portfolio" description="Only names and ratings, labeled self-assessed. Examples and links stay private." /></div>}
            </div>
          </div>
        </section>

        <section className="card p-5 space-y-4">
          <div className="flex items-start gap-2"><LuBrain className="text-primary mt-1" /><div><h2 className="font-semibold">Personality snapshot <span className="text-sm font-normal text-muted">(optional)</span></h2><p className="text-sm text-muted">Record results from assessments you took yourself.</p></div></div>
          <Callout tone="info" title="Self-reported, and never inferred">CVibe does not analyze your resume or writing to guess your personality, and it never uses these labels to score or rank you. Self-assessments are not scientifically precise and say little about job performance, so they are best shared only if you want to.</Callout>
          <div className="grid sm:grid-cols-3 gap-3">
            <Field label="MBTI type"><Select value={mbti.code} onChange={(e) => setMbti({ ...mbti, code: e.target.value })}><option value="">Not provided</option>{MBTI.map((t) => <option key={t} value={t}>{t}</option>)}</Select></Field>
            <Field label="Where you took it"><input className="input" value={mbti.source} onChange={(e) => setMbti({ ...mbti, source: e.target.value })} maxLength={120} placeholder="e.g. official MBTI, 16Personalities" /></Field>
            <Field label="When"><input type="date" className="input" value={mbti.takenAt} onChange={(e) => setMbti({ ...mbti, takenAt: e.target.value })} /></Field>
          </div>
          <div>
            <p className="label">Big Five (0–100, as your report gave them)</p>
            <div className="grid sm:grid-cols-2 gap-x-6 gap-y-2">
              {TRAITS.map(([k, l]) => (
                <div key={k} className="flex items-center gap-2">
                  <label className="text-sm w-36 shrink-0" htmlFor={`bf-${k}`}>{l}</label>
                  <input id={`bf-${k}`} type="range" min="0" max="100" value={big[k] ?? 50} disabled={big[k] == null} onChange={(e) => setBig({ ...big, [k]: Number(e.target.value) })} className="flex-1" aria-label={`${l} score`} />
                  <span className="w-8 text-xs tabular-nums text-muted">{big[k] ?? '—'}</span>
                  <input type="checkbox" checked={big[k] != null} onChange={(e) => setBig({ ...big, [k]: e.target.checked ? 50 : null })} aria-label={`Include ${l}`} title="Include this trait" />
                </div>
              ))}
            </div>
            <div className="grid sm:grid-cols-2 gap-3 mt-2">
              <Field label="Source"><input className="input" value={big.source} onChange={(e) => setBig({ ...big, source: e.target.value })} maxLength={120} placeholder="e.g. IPIP-NEO, Truity" /></Field>
              <Field label="When"><input type="date" className="input" value={big.takenAt} onChange={(e) => setBig({ ...big, takenAt: e.target.value })} /></Field>
            </div>
          </div>
          <div>
            <p className="label">Other assessments</p>
            <div className="space-y-2">
              {other.map((o, i) => (
                <div key={i} className="grid sm:grid-cols-[1fr_1.5fr_1fr_auto] gap-2">
                  <input className="input" value={o.name} onChange={(e) => setOther(other.map((x, j) => (j === i ? { ...x, name: e.target.value } : x)))} placeholder="Assessment (e.g. CliftonStrengths)" maxLength={80} aria-label="Assessment name" />
                  <input className="input" value={o.result} onChange={(e) => setOther(other.map((x, j) => (j === i ? { ...x, result: e.target.value } : x)))} placeholder="Your result" maxLength={200} aria-label="Assessment result" />
                  <input className="input" value={o.source || ''} onChange={(e) => setOther(other.map((x, j) => (j === i ? { ...x, source: e.target.value } : x)))} placeholder="Source (optional)" maxLength={120} aria-label="Assessment source" />
                  <button type="button" className="btn-ghost p-1.5 hover:text-red-600" onClick={() => setOther(other.filter((_, j) => j !== i))} aria-label="Remove assessment"><LuTrash2 /></button>
                </div>
              ))}
              {other.length < 5 && <button type="button" className="btn-ghost btn-sm" onClick={() => setOther([...other, { name: '', result: '', source: '' }])}><LuPlus /> Add assessment</button>}
            </div>
          </div>
          <div className="flex flex-wrap items-center justify-between gap-3 pt-2 border-t border-line">
            {portfolio.data ? <Toggle checked={Boolean(portfolio.data.showPersonality)} onChange={(v) => toggle('showPersonality', v)} label="Show on my portfolio" description={hasPersonality ? 'Off by default. Shown with a self-reported label.' : 'Add a result first.'} /> : <span />}
            <button type="button" className="btn-primary" disabled={saving === 'personality'} onClick={savePersonality}>{saving === 'personality' && <Spinner />} Save snapshot</button>
          </div>
        </section>
      </div>
    </DashboardLayout>
  );
};

export default CareerProfile;
