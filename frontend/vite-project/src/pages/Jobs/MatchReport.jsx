import React from 'react';
import { Link } from 'react-router-dom';
import { LuCircleCheck, LuCircleX, LuCircleDot, LuSparkles, LuBriefcase, LuGraduationCap, LuLightbulb, LuFolderGit2, LuArrowRight, LuPlus, LuListChecks } from 'react-icons/lu';
import { ScoreRing, ProgressBar, Badge, Callout, UnverifiedNumbers } from '../../components/ui';
import { scoreTone } from '../../components/utils/helper';

const STATUS = {
  matched: { icon: LuCircleCheck, label: 'Present', cls: 'text-emerald-600 dark:text-emerald-400' },
  partial: { icon: LuCircleDot, label: 'Partial', cls: 'text-amber-600 dark:text-amber-400' },
  missing: { icon: LuCircleX, label: 'Missing', cls: 'text-red-600 dark:text-red-400' },
};

function SkillRow({ s }) {
  const st = STATUS[s.status];
  const Icon = st.icon;
  return (
    <li className="flex items-start gap-2.5 py-2 border-b border-line last:border-0">
      <Icon className={`mt-0.5 shrink-0 ${st.cls}`} aria-hidden="true" />
      <div className="flex-1 min-w-0">
        <p className="text-sm"><span className="font-medium text-fg">{s.skill}</span> <span className={`text-xs ${st.cls}`}>{st.label}</span></p>
        <p className="text-xs text-muted">{s.note}</p>
      </div>
    </li>
  );
}

function AlignmentRow({ r }) {
  const st = STATUS[r.status === 'strong' ? 'matched' : r.status === 'partial' ? 'partial' : 'missing'];
  const Icon = st.icon;
  const shown = r.evidence || r.closest;
  return (
    <li className="flex items-start gap-2.5 py-2 border-b border-line last:border-0">
      <Icon className={`mt-0.5 shrink-0 ${st.cls}`} aria-hidden="true" />
      <div className="flex-1 min-w-0">
        <p className="text-sm text-fg">{r.responsibility} <span className="text-xs tabular-nums text-muted">· similarity {r.similarity.toFixed(2)}</span></p>
        {shown && <p className="text-xs text-muted">{r.evidence ? 'Evidence' : 'Closest bullet'}: “{shown.text}” <span className="text-subtle">({shown.where})</span></p>}
        {r.reason && <p className="text-xs text-subtle mt-0.5">{r.reason}</p>}
      </div>
    </li>
  );
}

// Embedding-based responsibility alignment, split into supported and weakly supported items.
function SemanticAlignment({ semantic }) {
  const supported = semantic.items.filter((r) => r.status !== 'weak');
  const weak = semantic.items.filter((r) => r.status === 'weak');
  return (
    <div className="card p-5">
      <h3 className="font-semibold mb-1 flex items-center gap-2"><LuListChecks /> Responsibility alignment <Badge tone="neutral">semantic</Badge></h3>
      <p className="text-xs text-muted mb-2">Each responsibility in the posting is compared with your experience and project bullets using text embeddings ({semantic.provider} · {semantic.model}), which catches paraphrases that keyword checks miss. Similarity runs from 0 to 1 and measures closeness of meaning, not whether a claim is true.{semantic.thresholds && ` Strong match ≥ ${semantic.thresholds.strong.toFixed(2)}, partial ≥ ${semantic.thresholds.partial.toFixed(2)}.`}</p>
      {semantic.error ? <Callout tone="warn">{semantic.error}</Callout> : (
        <div className="grid lg:grid-cols-2 gap-x-6">
          <div><p className="text-sm font-medium mt-1">Supported ({supported.length})</p>{supported.length ? <ul>{supported.map((r) => <AlignmentRow key={r.responsibility} r={r} />)}</ul> : <p className="text-sm text-muted py-2">None of your bullets clearly describes these responsibilities.</p>}</div>
          <div><p className="text-sm font-medium mt-1">Missing or weakly supported ({weak.length})</p>{weak.length ? <ul>{weak.map((r) => <AlignmentRow key={r.responsibility} r={r} />)}</ul> : <p className="text-sm text-muted py-2">Every responsibility has supporting evidence.</p>}</div>
        </div>
      )}
    </div>
  );
}

export default function MatchReport({ report, ai, aiError, resumeId, onTrack }) {
  const req = report.requiredSkills;
  const pref = report.preferredSkills;
  const missingReq = req.filter((s) => s.status === 'missing');
  return (
    <div className="space-y-4">
      <div className="card p-5 flex flex-col md:flex-row gap-5 md:items-center">
        <ScoreRing score={report.score} size={116} label="match" />
        <div className="flex-1 space-y-2.5">
          <p className="text-sm text-muted">Required skills <span className="text-fg font-medium">{req.filter((s) => s.status === 'matched').length}/{req.length}</span> present
            {pref.length > 0 && <> · preferred <span className="text-fg font-medium">{pref.filter((s) => s.status === 'matched').length}/{pref.length}</span></>}
            {report.keywords.length > 0 && <> · keywords <span className="text-fg font-medium">{report.matchedKeywords.length}/{report.keywords.length}</span></>}</p>
          <div className="grid sm:grid-cols-2 gap-x-6 gap-y-2">
            {report.breakdown.filter((b) => b.key !== 'responsibilities' || report.semantic).map((b) => (
              <div key={b.key} className={b.applied ? '' : 'opacity-50'}>
                <div className="flex justify-between text-xs mb-1"><span>{b.label} <span className="text-subtle">({b.applied ? `${b.effectiveWeight}%` : b.key === 'responsibilities' ? 'unavailable' : 'not in posting'})</span></span><span className="tabular-nums text-muted">{b.percent == null ? '—' : `${b.percent}%`}</span></div>
                <ProgressBar value={b.percent || 0} tone={scoreTone(b.percent)} />
              </div>
            ))}
          </div>
        </div>
        {onTrack && <button type="button" className="btn-primary self-start md:self-center" onClick={onTrack}><LuPlus /> Track application</button>}
      </div>
      <p className="text-xs text-muted px-1">{report.disclaimer} Weights: required skills 50, preferred 15, keywords 20, experience 10, education 5{report.semantic?.applied ? ', responsibility alignment 15' : ''}, renormalized over the criteria this posting actually states. Partial = a related skill from the same family, or one that builds on it (half credit).</p>

      <div className="grid lg:grid-cols-2 gap-4">
        <div className="card p-5">
          <h3 className="font-semibold mb-1">Required skills</h3>
          {req.length ? <ul>{req.map((s) => <SkillRow key={s.skill} s={s} />)}</ul> : <p className="text-sm text-muted">No specific required skills were detected in this posting.</p>}
        </div>
        <div className="space-y-4">
          <div className="card p-5">
            <h3 className="font-semibold mb-1">Preferred skills</h3>
            {pref.length ? <ul>{pref.map((s) => <SkillRow key={s.skill} s={s} />)}</ul> : <p className="text-sm text-muted">No preferred / nice-to-have skills detected.</p>}
          </div>
          <div className="card p-5">
            <h3 className="font-semibold mb-2">Keywords</h3>
            {report.keywords.length ? (
              <div className="flex flex-wrap gap-1.5">
                {report.keywords.map((k) => <Badge key={k.keyword} tone={k.status === 'matched' ? 'good' : k.status === 'partial' ? 'warn' : 'neutral'} title={STATUS[k.status].label}>{k.status === 'matched' ? '✓ ' : k.status === 'partial' ? '~ ' : ''}{k.keyword}</Badge>)}
              </div>
            ) : <p className="text-sm text-muted">No recurring keywords beyond skills were found.</p>}
            {report.softSkills?.length > 0 && <p className="text-xs text-muted mt-3">Soft skills mentioned: {report.softSkills.map((s) => `${s.skill}${s.present ? ' ✓' : ''}`).join(', ')}</p>}
          </div>
        </div>
      </div>

      <div className="grid md:grid-cols-2 gap-4">
        <div className="card p-5">
          <h3 className="font-semibold mb-2 flex items-center gap-2"><LuBriefcase /> Experience</h3>
          <p className="text-sm">{report.experience.scope === 'skills' ? 'Posting asks for years with specific skills.' : report.experience.required ? <>Posting asks for <b>{report.experience.required}+ years</b>.</> : 'No years-of-experience requirement detected.'}</p>
          {report.experience.note && <p className="text-sm text-muted mt-1">{report.experience.note}</p>}
          {report.experience.skills?.length > 0 && (
            <ul className="mt-2">
              {report.experience.skills.map((s) => {
                const st = STATUS[s.status === 'met' ? 'matched' : s.status === 'gap' ? 'partial' : 'missing'];
                const Icon = st.icon;
                return (
                  <li key={s.text + s.skills.join()} className="flex items-start gap-2.5 py-1.5 border-b border-line last:border-0">
                    <Icon className={`mt-0.5 shrink-0 ${s.status === 'unknown' ? 'text-subtle' : st.cls}`} aria-hidden="true" />
                    <p className="text-xs text-muted"><span className="font-medium text-fg">{s.skills.join(s.mode === 'any' ? ' or ' : ', ')} · {s.years}+ yrs</span> {s.note}</p>
                  </li>
                );
              })}
            </ul>
          )}
        </div>
        <div className="card p-5">
          <h3 className="font-semibold mb-2 flex items-center gap-2"><LuGraduationCap /> Education</h3>
          <p className="text-sm">{report.education.required ? <>Posting mentions <b>{report.education.required}</b>.</> : 'No education requirement detected.'}</p>
          {report.education.note && <p className="text-sm text-muted mt-1">{report.education.note}</p>}
        </div>
      </div>

      {report.semantic && <SemanticAlignment semantic={report.semantic} />}

      {report.projectRecommendations.length > 0 && (
        <div className="card p-5">
          <h3 className="font-semibold mb-2 flex items-center gap-2"><LuFolderGit2 /> Projects to highlight</h3>
          <ul className="space-y-2">{report.projectRecommendations.map((p) => <li key={p.id} className="text-sm"><span className="font-medium">{p.title}</span> — <span className="text-muted">{p.reason}</span></li>)}</ul>
        </div>
      )}

      <div className="card p-5">
        <div className="flex items-center justify-between mb-2">
          <h3 className="font-semibold flex items-center gap-2"><LuLightbulb /> Suggested modifications</h3>
          {resumeId && <Link to={`/resume/${resumeId}`} className="text-sm link inline-flex items-center gap-1">Edit resume <LuArrowRight /></Link>}
        </div>
        {report.suggestions.length ? (
          <ul className="space-y-2">{report.suggestions.map((s, i) => <li key={i} className="text-sm flex gap-2"><Badge className="self-start shrink-0" tone={s.priority === 'high' ? 'bad' : s.priority === 'medium' ? 'warn' : 'neutral'}>{s.priority}</Badge><span className="text-fg">{s.text}</span></li>)}</ul>
        ) : <p className="text-sm text-muted">Your resume already covers this posting well.</p>}
        {missingReq.length > 0 && <p className="text-xs text-muted mt-3">Only add skills you genuinely have. A gap you can speak to honestly in an interview beats a keyword you can't back up.</p>}
      </div>

      {aiError && <Callout tone="warn">{aiError}</Callout>}
      {ai && (
        <div className="card p-5 space-y-4 border-violet-200 dark:border-violet-900/60">
          <div className="flex items-center gap-2"><LuSparkles className="text-primary" /><h3 className="font-semibold">AI tailoring suggestions</h3><Badge tone="primary">AI-generated</Badge></div>
          {ai.summarySuggestion && <div><p className="text-sm font-semibold mb-1">Tailored summary</p><p className="text-sm text-muted">{ai.summarySuggestion}</p></div>}
          {ai.bulletImprovements?.length > 0 && (
            <div><p className="text-sm font-semibold mb-1.5">Bullet improvements</p>
              <ul className="space-y-3">{ai.bulletImprovements.map((b, i) => (
                <li key={i} className="rounded-lg border border-line p-3 text-sm">
                  <p className="text-muted line-through decoration-red-400/60">{b.original}</p>
                  <p className="text-fg mt-1">{b.suggestion}</p>
                  <p className="text-xs text-muted mt-1">{b.reason}</p>
                  <UnverifiedNumbers numbers={b.unverifiedNumbers} skills={b.unverifiedSkills} />
                </li>
              ))}</ul>
            </div>
          )}
          {ai.talkingPoints?.length > 0 && <div><p className="text-sm font-semibold mb-1">Interview talking points</p><ul className="list-disc pl-5 text-sm text-muted space-y-1">{ai.talkingPoints.map((t, i) => <li key={i}>{t}</li>)}</ul></div>}
        </div>
      )}
    </div>
  );
}
