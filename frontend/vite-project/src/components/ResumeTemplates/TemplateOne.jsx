import React from 'react';
import { ContactLine, Sections } from './parts';
import { rootClass, rootStyle } from './templates';

// Minimal Professional — clean, single column, ATS-first.
const TemplateOne = ({ resumeData }) => {
  const p = resumeData.personal || {};
  return (
    <div className={rootClass(resumeData, 't-minimal')} style={rootStyle(resumeData)}>
      <header>
        <h1 className="cv-name">{p.fullName || 'Your Name'}</h1>
        {p.headline && <p className="cv-headline">{p.headline}</p>}
        <ContactLine personal={p} />
      </header>
      {resumeData.summary && (
        <section className="cv-section">
          <h2 className="cv-heading">Summary</h2>
          <p style={{ marginTop: '1.4mm' }}>{resumeData.summary}</p>
        </section>
      )}
      <Sections resume={resumeData} />
    </div>
  );
};

export default TemplateOne;
