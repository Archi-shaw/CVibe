import React from 'react';
import { formatRange, formatDate, visibleSections, entryHasContent } from '@shared/resumeModel.js';

const strip = (u) => String(u || '').replace(/^https?:\/\/(www\.)?/, '').replace(/\/$/, '');
const href = (u) => (u ? (/^https?:/i.test(u) ? u : `https://${u}`) : undefined);

export function ContactLine({ personal, separator = ' · ' }) {
  const items = [
    personal.email && <a key="e" href={`mailto:${personal.email}`}>{personal.email}</a>,
    personal.phone && <span key="p">{personal.phone}</span>,
    personal.location && <span key="l">{personal.location}</span>,
    personal.website && <a key="w" href={href(personal.website)}>{strip(personal.website)}</a>,
    personal.linkedin && <a key="li" href={href(personal.linkedin)}>{strip(personal.linkedin)}</a>,
    personal.github && <a key="g" href={href(personal.github)}>{strip(personal.github)}</a>,
  ].filter(Boolean);
  return <p className="cv-contact">{items.map((el, i) => <React.Fragment key={i}>{i > 0 && separator}{el}</React.Fragment>)}</p>;
}

function Bullets({ items }) {
  const list = (items || []).filter((b) => String(b).trim());
  if (!list.length) return null;
  return <ul>{list.map((b, i) => <li key={i}>{b}</li>)}</ul>;
}

function Entry({ entry, type, tagStyle }) {
  const range = type === 'certifications' || type === 'achievements' || type === 'publications' ? formatDate(entry.endDate) : formatRange(entry);
  const subParts = [entry.subtitle, entry.location].filter(Boolean).join(', ');
  if (type === 'languages') {
    return <div className="cv-skillrow"><b>{entry.title}</b>{entry.subtitle ? ` — ${entry.subtitle}` : ''}</div>;
  }
  // Short entries move to the next page whole. Long ones (more than 8 bullets) may split between
  // bullets, so a single big entry doesn't leave most of a page empty; the title stays with them.
  const long = (entry.bullets || []).filter((b) => String(b).trim()).length > 8;
  return (
    <div className={long ? 'cv-entry cv-entry-split' : 'cv-entry'}>
      <div className="cv-row">
        <div><span className="cv-title">{entry.title}</span>{subParts && <span className="cv-sub">{entry.title ? ' — ' : ''}{subParts}</span>}</div>
        {range && <span className="cv-date">{range}</span>}
      </div>
      {entry.url && <p className="cv-tags"><a href={href(entry.url)}>{strip(entry.url)}</a></p>}
      {entry.tags?.length > 0 && (tagStyle === 'chips'
        ? <div>{entry.tags.map((t) => <span key={t} className="cv-tag">{t}</span>)}</div>
        : <p className="cv-tags">{entry.tags.join(' · ')}</p>)}
      {entry.description && <p style={{ marginTop: '0.6mm' }}>{entry.description}</p>}
      <Bullets items={entry.bullets} />
    </div>
  );
}

export function Section({ section, tagStyle, numberedPublications }) {
  const items = section.items.filter(entryHasContent);
  if (!items.length) return null;
  let body;
  if (section.type === 'skills') {
    body = items.map((e) => (
      <div key={e.id} className="cv-skillrow">
        {tagStyle === 'chips'
          ? <>{e.title && <b>{e.title}: </b>}{(e.tags || []).map((t) => <span key={t} className="cv-tag">{t}</span>)}</>
          : <>{e.title && <b>{e.title}: </b>}{(e.tags || []).join(', ')}</>}
      </div>
    ));
  } else if (section.type === 'publications' && numberedPublications) {
    body = (
      <ol className="cv-pubs">
        {items.map((e) => (
          <li key={e.id}>
            {e.subtitle && <span>{e.subtitle}. </span>}<span className="cv-title">“{e.title}.”</span>
            {e.endDate && <span> {formatDate(e.endDate)}.</span>}{e.url && <span> <a href={href(e.url)}>{strip(e.url)}</a></span>}
            {e.description && <span className="cv-sub"> {e.description}</span>}
          </li>
        ))}
      </ol>
    );
  } else {
    body = items.map((e) => <Entry key={e.id} entry={e} type={section.type} tagStyle={tagStyle} />);
  }
  return (
    <section className="cv-section">
      <h2 className="cv-heading">{section.title}</h2>
      {body}
    </section>
  );
}

export function Sections({ resume, ...opts }) {
  return visibleSections(resume).map((s) => <Section key={s.id} section={s} {...opts} />);
}
