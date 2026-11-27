import React, { forwardRef, useEffect, useRef, useState } from 'react';
import './resume.css';
import TemplateOne from './TemplateOne';
import TemplateTwo from './TemplateTwo';
import TemplateThree from './TemplateThree';


// Legacy template ids ("01"/"02"/"03") from the original app map onto the new templates.
const LEGACY = { '01': 'modern', '02': 'minimal', '03': 'academic' };

export const ResumeDocument = forwardRef(function ResumeDocument({ resumeData }, ref) {
  const id = LEGACY[resumeData?.templateId] || resumeData?.templateId;
  const T = id === 'modern' ? TemplateTwo : id === 'academic' ? TemplateThree : TemplateOne;
  return <div ref={ref}><T resumeData={resumeData} /></div>;
});

const MM = 96 / 25.4;

// Scaled live preview of the real document, with approximate page-break markers.
const RenderResume = ({ resumeData, containerWidth, showPageBreaks = false, printRef }) => {
  const outer = useRef(null);
  const inner = useRef(null);
  const [w, setW] = useState(containerWidth || 0);
  const [h, setH] = useState(0);

  useEffect(() => {
    if (containerWidth) { setW(containerWidth); return undefined; }
    const el = outer.current;
    if (!el) return undefined;
    const ro = new ResizeObserver(([e]) => setW(e.contentRect.width));
    ro.observe(el);
    return () => ro.disconnect();
  }, [containerWidth]);

  useEffect(() => {
    const el = inner.current;
    if (!el) return undefined;
    const ro = new ResizeObserver(([e]) => setH(e.contentRect.height));
    ro.observe(el);
    return () => ro.disconnect();
  }, []);

  if (!resumeData) return null;
  const letter = resumeData.style?.pageSize === 'Letter';
  const pageW = (letter ? 215.9 : 210) * MM;
  const pageH = (letter ? 279.4 : 297) * MM;
  const scale = w ? Math.min(1.25, w / pageW) : 1;
  const pages = Math.max(1, Math.ceil((h - 1) / pageH));

  return (
    <div ref={outer} className="w-full">
      <div style={{ height: h * scale || undefined, position: 'relative' }}>
        <div style={{ transform: `scale(${scale})`, transformOrigin: 'top left', width: pageW, position: 'absolute', top: 0, left: 0 }} className="shadow-sm ring-1 ring-black/5">
          <div ref={inner}>
            <ResumeDocument ref={printRef} resumeData={resumeData} />
          </div>
          {showPageBreaks && Array.from({ length: pages - 1 }, (_, i) => (
            <div key={i} aria-hidden="true" className="absolute left-0 right-0 border-t-2 border-dashed border-primary/40" style={{ top: (i + 1) * pageH }}>
              <span className="absolute right-2 -top-5 text-[11px] text-primary/70 bg-white px-1 rounded">Page {i + 2}</span>
            </div>
          ))}
        </div>
      </div>
    </div>
  );
};

export default RenderResume;
