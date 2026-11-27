import React, { useMemo } from 'react';
import { Link } from 'react-router-dom';
import { LuCircleCheck, LuCircleAlert, LuArrowRight } from 'react-icons/lu';
import { scoreResume } from '@shared/resumeScore.js';
import { ScoreRing, ProgressBar, Badge } from '../../components/ui';
import { scoreTone } from '../../components/utils/helper';

// Live deterministic score while editing (no AI call per keystroke).
export default function WritingInsights({ resume, resumeId }) {
  const report = useMemo(() => scoreResume(resume), [resume]);
  return (
    <div className="space-y-5">
      <div className="flex items-center gap-4">
        <ScoreRing score={report.score} label={report.grade} />
        <div className="text-sm text-muted">
          <p>Live quality score from {report.checks.length} transparent checks. It updates as you type and never calls an AI.</p>
          <Link to={`/analyzer?resume=${resumeId}`} className="link inline-flex items-center gap-1 mt-1">Full analysis &amp; AI review <LuArrowRight /></Link>
        </div>
      </div>
      <div className="space-y-2.5">
        {report.categories.map((c) => (
          <div key={c.key}>
            <div className="flex justify-between text-xs mb-1"><span className="text-fg">{c.label}</span><span className="text-muted tabular-nums">{c.earned} / {c.possible}</span></div>
            <ProgressBar value={c.percent} tone={scoreTone(c.percent)} />
          </div>
        ))}
      </div>
      <div>
        <p className="text-xs font-semibold uppercase tracking-wider text-subtle mb-2">Top improvements</p>
        <ul className="space-y-2">
          {report.improvements.slice(0, 6).map((i) => (
            <li key={i.id} className="flex gap-2 text-sm">
              <LuCircleAlert className="text-amber-500 mt-0.5 shrink-0" />
              <span><span className="font-medium text-fg">{i.label}</span> <Badge tone="warn">−{i.lost}</Badge><br /><span className="text-muted text-xs">{i.suggestion}</span></span>
            </li>
          ))}
          {!report.improvements.length && <li className="flex gap-2 text-sm text-emerald-600"><LuCircleCheck className="mt-0.5" /> Every check passes.</li>}
        </ul>
      </div>
    </div>
  );
}
