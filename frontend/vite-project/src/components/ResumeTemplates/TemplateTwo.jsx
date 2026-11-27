import React from 'react';
import { ContactLine, Sections } from './parts';
import { rootClass, rootStyle } from './templates';
import { fileUrl } from '../utils/apiPaths';

// Modern Technical — accent header, skill chips, optional photo. Still single column for ATS.
const TemplateTwo = ({ resumeData }) => {
  const p = resumeData.personal || {};
  const photo = resumeData.style?.showPhoto && p.photoUrl ? fileUrl(p.photoUrl) : null;
  return (
    <div className={rootClass(resumeData, 't-modern')} style={rootStyle(resumeData)}>
      <header className="cv-header">
        {photo && <img className="cv-photo" src={photo} alt="" crossOrigin="anonymous" />}
        <div>
          <h1 className="cv-name">{p.fullName || 'Your Name'}</h1>
          {p.headline && <p className="cv-headline">{p.headline}</p>}
          <ContactLine personal={p} separator="  |  " />
        </div>
      </header>
      {resumeData.summary && (
        <section className="cv-section">
          <h2 className="cv-heading">Profile</h2>
          <p style={{ marginTop: '1.4mm' }}>{resumeData.summary}</p>
        </section>
      )}
      <Sections resume={resumeData} tagStyle="chips" />
    </div>
  );
};

export default TemplateTwo;
