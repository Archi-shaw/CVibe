import React from 'react';
import { ContactLine, Sections } from './parts';
import { rootClass, rootStyle } from './templates';

// Academic / Research — serif, centered header, numbered publications.
const TemplateThree = ({ resumeData }) => {
  const p = resumeData.personal || {};
  return (
    <div className={rootClass(resumeData, 't-academic')} style={rootStyle(resumeData)}>
      <header className="cv-header">
        <h1 className="cv-name">{p.fullName || 'Your Name'}</h1>
        {p.headline && <p className="cv-headline">{p.headline}</p>}
        <ContactLine personal={p} separator="  •  " />
      </header>
      {resumeData.summary && (
        <section className="cv-section">
          <h2 className="cv-heading">Research Interests &amp; Summary</h2>
          <p style={{ marginTop: '1.4mm' }}>{resumeData.summary}</p>
        </section>
      )}
      <Sections resume={resumeData} numberedPublications />
    </div>
  );
};

export default TemplateThree;
