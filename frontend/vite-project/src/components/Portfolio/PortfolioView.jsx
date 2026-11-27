import React from 'react';
import { LuGithub, LuLinkedin, LuGlobe, LuMail, LuMapPin, LuExternalLink } from 'react-icons/lu';
import { fileUrl } from '../utils/apiPaths';
import { safeHref } from '../utils/helper';

// Public portfolio renderer (used for preview and the public /p/:slug page). All values render as
// text (React escapes them); links are restricted to http(s). `embedded` is for previews inside the
// app, which already has a <main> landmark (a page may have only one).
export default function PortfolioView({ p, embedded = false }) {
  const Body = embedded ? 'div' : 'main';
  const accent = p.accentColor || '#4f46e5';
  const t = p.templateId || 'clean';
  const dark = t === 'terminal';
  const links = [['github', LuGithub, 'GitHub'], ['linkedin', LuLinkedin, 'LinkedIn'], ['website', LuGlobe, 'Website']].filter(([k]) => safeHref(p.links?.[k]));
  const mono = t === 'terminal' ? { fontFamily: 'ui-monospace, SFMono-Regular, Menlo, monospace' } : {};
  const avatar = fileUrl(p.avatarUrl);

  return (
    <div className={dark ? 'bg-[#0b0f14] text-[#d6e2ee] min-h-full' : 'bg-white text-[#16151d] min-h-full'} style={mono}>
      <header className={t === 'bold' ? 'text-white' : ''} style={t === 'bold' ? { background: accent } : {}}>
        <div className="max-w-3xl mx-auto px-6 py-14 sm:py-20">
          <div className="flex flex-col sm:flex-row sm:items-center gap-6">
            {avatar && <img src={avatar} alt="" className="w-24 h-24 rounded-full object-cover ring-4 ring-white/20" />}
            <div>
              {t === 'terminal' && <p className="text-sm mb-2" style={{ color: accent }}>~/portfolio $ whoami</p>}
              <h1 className="text-4xl sm:text-5xl font-bold tracking-tight" style={t === 'clean' ? { color: accent } : {}}>{p.displayName || 'Your name'}</h1>
              {p.headline && <p className={`text-lg mt-2 ${t === 'bold' ? 'text-white/85' : dark ? 'text-[#9fb3c8]' : 'text-[#5e5d6b]'}`}>{p.headline}</p>}
              <div className={`flex flex-wrap gap-x-4 gap-y-1 mt-4 text-sm ${t === 'bold' ? 'text-white/85' : dark ? 'text-[#9fb3c8]' : 'text-[#5e5d6b]'}`}>
                {p.location && <span className="inline-flex items-center gap-1"><LuMapPin /> {p.location}</span>}
                {p.email && <a href={`mailto:${p.email}`} className="inline-flex items-center gap-1 hover:underline"><LuMail /> {p.email}</a>}
                {links.map(([k, Icon, label]) => <a key={k} href={safeHref(p.links[k])} target="_blank" rel="noopener noreferrer nofollow" className="inline-flex items-center gap-1 hover:underline"><Icon /> {label}</a>)}
              </div>
            </div>
          </div>
        </div>
      </header>
      <Body className="max-w-3xl mx-auto px-6 pb-20 space-y-14">
        {p.bio && <section className={t === 'bold' ? 'pt-12' : ''}><h2 className="text-xs font-semibold uppercase tracking-[0.2em] mb-3" style={{ color: accent }}>About</h2><p className="text-[17px] leading-8 whitespace-pre-line">{p.bio}</p></section>}
        {p.skills?.length > 0 && (
          <section><h2 className="text-xs font-semibold uppercase tracking-[0.2em] mb-3" style={{ color: accent }}>Skills</h2>
            <div className="flex flex-wrap gap-2">{p.skills.map((s) => <span key={s} className={`px-3 py-1 rounded-full text-sm border ${dark ? 'border-[#1f2a36]' : 'border-[#e6e6ee]'}`}>{s}</span>)}</div>
          </section>
        )}
        {p.softSkills?.length > 0 && (
          <section><h2 className="text-xs font-semibold uppercase tracking-[0.2em] mb-1" style={{ color: accent }}>Strengths</h2>
            <p className={`text-xs mb-3 ${dark ? 'text-[#6f8296]' : 'text-[#8b8a98]'}`}>Self-assessed</p>
            <ul className="grid sm:grid-cols-2 gap-3">{p.softSkills.map((s) => (
              <li key={s.name}><div className="flex justify-between text-sm mb-1"><span>{s.name}</span><span className="opacity-60">{s.level}/5</span></div>
                <div className={`h-1.5 rounded-full ${dark ? 'bg-[#1f2a36]' : 'bg-[#efeff4]'}`}><div className="h-full rounded-full" style={{ width: `${s.level * 20}%`, background: accent }} /></div></li>
            ))}</ul>
          </section>
        )}
        {p.personality && (
          <section><h2 className="text-xs font-semibold uppercase tracking-[0.2em] mb-1" style={{ color: accent }}>Personality snapshot</h2>
            <p className={`text-xs mb-3 ${dark ? 'text-[#6f8296]' : 'text-[#8b8a98]'}`}>Self-reported by {p.displayName || 'the candidate'} from assessments they took. Not a CVibe assessment and not a measure of job performance.</p>
            <div className="space-y-3 text-sm">
              {p.personality.mbti && <p><span className="font-semibold">{p.personality.mbti.code}</span> <span className="opacity-60">MBTI{p.personality.mbti.source && ` · ${p.personality.mbti.source}`}</span></p>}
              {p.personality.bigFive && (
                <div><p className="opacity-60 text-xs mb-1.5">Big Five{p.personality.bigFive.source && ` · ${p.personality.bigFive.source}`}</p>
                  <ul className="grid sm:grid-cols-2 gap-2">{Object.entries(p.personality.bigFive.scores).map(([k, v]) => (
                    <li key={k}><div className="flex justify-between text-xs mb-1"><span className="capitalize">{k}</span><span className="opacity-60">{v}/100</span></div>
                      <div className={`h-1.5 rounded-full ${dark ? 'bg-[#1f2a36]' : 'bg-[#efeff4]'}`}><div className="h-full rounded-full" style={{ width: `${v}%`, background: accent }} /></div></li>
                  ))}</ul>
                </div>
              )}
              {p.personality.other?.map((o, i) => <p key={i}><span className="font-medium">{o.name}:</span> {o.result}{o.source && <span className="opacity-60"> · {o.source}</span>}</p>)}
            </div>
          </section>
        )}
        {p.projects?.length > 0 && (
          <section><h2 className="text-xs font-semibold uppercase tracking-[0.2em] mb-4" style={{ color: accent }}>Projects</h2>
            <div className="grid sm:grid-cols-2 gap-4">{p.projects.map((x) => (
              <article key={x.id} className={`rounded-xl border overflow-hidden ${dark ? 'border-[#1f2a36] bg-[#0f151c]' : 'border-[#e6e6ee]'}`}>
                {fileUrl(x.imageUrl) && <img src={fileUrl(x.imageUrl)} alt="" className="w-full h-40 object-cover" />}
                <div className="p-4">
                  <h3 className="font-semibold">{x.name}</h3>
                  {x.description && <p className={`text-sm mt-1.5 leading-6 ${dark ? 'text-[#9fb3c8]' : 'text-[#5e5d6b]'}`}>{x.description}</p>}
                  {x.technologies?.length > 0 && <p className="text-xs mt-2 opacity-70">{x.technologies.join(' · ')}</p>}
                  <div className="flex gap-3 mt-3 text-sm">
                    {safeHref(x.url) && <a href={safeHref(x.url)} target="_blank" rel="noopener noreferrer nofollow" className="inline-flex items-center gap-1 font-medium" style={{ color: accent }}><LuExternalLink /> Live</a>}
                    {safeHref(x.repo) && <a href={safeHref(x.repo)} target="_blank" rel="noopener noreferrer nofollow" className="inline-flex items-center gap-1 font-medium" style={{ color: accent }}><LuGithub /> Code</a>}
                  </div>
                </div>
              </article>
            ))}</div>
          </section>
        )}
        {p.experience?.length > 0 && (
          <section><h2 className="text-xs font-semibold uppercase tracking-[0.2em] mb-4" style={{ color: accent }}>Experience</h2>
            <ol className="space-y-5">{p.experience.map((x) => (
              <li key={x.id} className={`border-l-2 pl-4 ${dark ? 'border-[#1f2a36]' : 'border-[#e6e6ee]'}`}>
                <p className="font-semibold">{x.role}{x.organization && <span className="font-normal opacity-70"> · {x.organization}</span>}</p>
                {x.period && <p className="text-xs opacity-60 mt-0.5">{x.period}</p>}
                {x.summary && <p className={`text-sm mt-1.5 leading-6 ${dark ? 'text-[#9fb3c8]' : 'text-[#5e5d6b]'}`}>{x.summary}</p>}
              </li>
            ))}</ol>
          </section>
        )}
      </Body>
      <footer className={`text-center text-xs pb-10 ${dark ? 'text-[#6f8296]' : 'text-[#8b8a98]'}`}>Built with CVibe</footer>
    </div>
  );
}
