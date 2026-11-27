import React, { useState } from 'react';
import { LuTriangleAlert, LuLightbulb } from 'react-icons/lu';

// Non-blocking, deterministic writing feedback shown under a field.
export default function WritingHints({ issues }) {
  const [open, setOpen] = useState(false);
  if (!issues?.length) return null;
  const shown = open ? issues : issues.slice(0, 2);
  return (
    <ul className="mt-1 space-y-0.5" aria-label="Writing suggestions">
      {shown.map((i, idx) => (
        <li key={idx} className={`text-[11.5px] flex gap-1.5 ${i.severity === 'warning' ? 'text-amber-700 dark:text-amber-300' : 'text-muted'}`} title={`${i.why} ${i.suggestion}`}>
          {i.severity === 'warning' ? <LuTriangleAlert className="mt-0.5 shrink-0" /> : <LuLightbulb className="mt-0.5 shrink-0" />}
          <span><span className="font-medium">{i.message}.</span> {open && <span className="opacity-90">{i.why} {i.suggestion}</span>}</span>
        </li>
      ))}
      {(issues.length > 2 || !open) && (
        <li><button type="button" className="text-[11.5px] link" onClick={() => setOpen(!open)}>{open ? 'Show less' : issues.length > 2 ? `+${issues.length - 2} more · details` : 'Why?'}</button></li>
      )}
    </ul>
  );
}
