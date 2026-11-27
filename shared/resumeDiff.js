// Structured comparison of two resume snapshots: summary (word-level), skills, and per-section and
// per-entry changes, with each bullet classified as added, removed, modified or unchanged.
// Sections and entries are matched by their stable ids, falling back to type/title, so a version
// and the draft it came from line up even after reordering.
import { visibleSections, entryHasContent } from './resumeModel.js';

const str = (v) => String(v ?? '').trim();
const norm = (v) => str(v).replace(/\s+/g, ' ').toLowerCase();
const words = (t) => str(t).split(/\s+/).filter(Boolean);

// Word-level LCS diff, for short texts such as the summary.
export function wordDiff(a, b) {
  const x = words(a).slice(0, 400); const y = words(b).slice(0, 400);
  const n = x.length; const m = y.length;
  const dp = Array.from({ length: n + 1 }, () => new Int32Array(m + 1));
  for (let i = n - 1; i >= 0; i--) for (let j = m - 1; j >= 0; j--) dp[i][j] = x[i] === y[j] ? dp[i + 1][j + 1] + 1 : Math.max(dp[i + 1][j], dp[i][j + 1]);
  const out = [];
  const push = (type, text) => { const last = out[out.length - 1]; if (last && last.type === type) last.text += ` ${text}`; else out.push({ type, text }); };
  let i = 0; let j = 0;
  while (i < n && j < m) {
    if (x[i] === y[j]) { push('same', x[i]); i++; j++; } else if (dp[i + 1][j] >= dp[i][j + 1]) push('removed', x[i++]); else push('added', y[j++]);
  }
  while (i < n) push('removed', x[i++]);
  while (j < m) push('added', y[j++]);
  return out;
}

function similarity(a, b) {
  const x = new Set(words(norm(a))); const y = new Set(words(norm(b)));
  const inter = [...x].filter((w) => y.has(w)).length;
  const union = new Set([...x, ...y]).size;
  return union ? inter / union : 1;
}

// Bullets: identical ones are unchanged; the rest are paired by word overlap (a reworded bullet is
// "modified"), and anything left over is added or removed.
export function diffBullets(before = [], after = []) {
  const a = before.map(str).filter(Boolean); const b = after.map(str).filter(Boolean);
  const bLeft = [...b];
  const aLeft = [];
  let unchanged = 0;
  for (const t of a) {
    const k = bLeft.findIndex((u) => norm(u) === norm(t));
    if (k >= 0) { bLeft.splice(k, 1); unchanged += 1; } else aLeft.push(t);
  }
  const modified = [];
  const removed = [];
  for (const t of aLeft) {
    let best = -1; let score = 0;
    bLeft.forEach((u, k) => { const s = similarity(t, u); if (s > score) { score = s; best = k; } });
    if (best >= 0 && score >= 0.4) { modified.push({ before: t, after: bLeft[best] }); bLeft.splice(best, 1); } else removed.push(t);
  }
  return { added: bLeft, removed, modified, unchanged };
}

const ENTRY_FIELDS = [['title', 'Title'], ['subtitle', 'Organization'], ['location', 'Location'], ['startDate', 'Start'], ['endDate', 'End'], ['current', 'Current'], ['url', 'Link'], ['description', 'Description']];
const entryLabel = (e) => [str(e.title), str(e.subtitle)].filter(Boolean).join(' · ') || '(untitled)';

function diffEntry(a, b) {
  const changes = ENTRY_FIELDS.filter(([k]) => str(a[k]) !== str(b[k])).map(([k, label]) => ({ field: label, before: a[k] ?? '', after: b[k] ?? '' }));
  const tagsA = (a.tags || []).map(str); const tagsB = (b.tags || []).map(str);
  const tags = { added: tagsB.filter((t) => !tagsA.some((u) => norm(u) === norm(t))), removed: tagsA.filter((t) => !tagsB.some((u) => norm(u) === norm(t))) };
  const bullets = diffBullets(a.bullets, b.bullets);
  const changed = changes.length || tags.added.length || tags.removed.length || bullets.added.length || bullets.removed.length || bullets.modified.length;
  return { status: changed ? 'modified' : 'unchanged', label: entryLabel(b), changes, tags, bullets };
}

function match(list, other, keyFns) {
  const used = new Set();
  return list.map((x) => {
    for (const key of keyFns) {
      const k = key(x);
      if (!k) continue;
      const idx = other.findIndex((y, i) => !used.has(i) && key(y) === k);
      if (idx >= 0) { used.add(idx); return [x, other[idx]]; }
    }
    return [x, null];
  }).concat(other.map((y, i) => (used.has(i) ? null : [null, y])).filter(Boolean));
}

function diffSection(sa, sb) {
  if (!sa) return { status: 'added', type: sb.type, title: sb.title, entries: sb.items.filter(entryHasContent).map((e) => ({ status: 'added', label: entryLabel(e), entry: e })) };
  if (!sb) return { status: 'removed', type: sa.type, title: sa.title, entries: sa.items.filter(entryHasContent).map((e) => ({ status: 'removed', label: entryLabel(e), entry: e })) };
  const pairs = match(sa.items.filter(entryHasContent), sb.items.filter(entryHasContent), [(e) => e.id, (e) => `${norm(e.title)}|${norm(e.subtitle)}`]);
  const entries = pairs.map(([a, b]) => {
    if (!a) return { status: 'added', label: entryLabel(b), entry: b };
    if (!b) return { status: 'removed', label: entryLabel(a), entry: a };
    return diffEntry(a, b);
  });
  const renamed = str(sa.title) !== str(sb.title);
  const changed = renamed || entries.some((e) => e.status !== 'unchanged');
  return { status: changed ? 'modified' : 'unchanged', type: sb.type, title: sb.title, previousTitle: renamed ? sa.title : null, entries };
}

const allSkills = (r) => visibleSections(r).filter((s) => s.type === 'skills').flatMap((s) => s.items.flatMap((e) => e.tags || [])).map(str).filter(Boolean);

export function structuredDiff(a, b) {
  const sumA = str(a?.summary); const sumB = str(b?.summary);
  const summary = { status: sumA === sumB ? 'unchanged' : !sumA ? 'added' : !sumB ? 'removed' : 'modified', before: sumA, after: sumB, words: sumA === sumB ? [] : wordDiff(sumA, sumB) };
  const pa = a?.personal || {}; const pb = b?.personal || {};
  const personal = ['fullName', 'headline', 'email', 'phone', 'location', 'website', 'linkedin', 'github'].filter((k) => str(pa[k]) !== str(pb[k])).map((k) => ({ field: k, before: pa[k] || '', after: pb[k] || '' }));
  const ska = allSkills(a); const skb = allSkills(b);
  const skills = {
    added: skb.filter((t) => !ska.some((u) => norm(u) === norm(t))),
    removed: ska.filter((t) => !skb.some((u) => norm(u) === norm(t))),
    unchanged: skb.filter((t) => ska.some((u) => norm(u) === norm(t))),
  };
  const sections = match(visibleSections(a || {}), visibleSections(b || {}), [(s) => s.id, (s) => `${s.type}|${norm(s.title)}`]).map(([x, y]) => diffSection(x, y));
  const experience = sections.filter((s) => s.type === 'experience');
  const counts = { added: 0, removed: 0, modified: 0 };
  for (const s of sections) for (const e of s.entries) if (counts[e.status] !== undefined) counts[e.status] += 1;
  const identical = summary.status === 'unchanged' && !personal.length && !skills.added.length && !skills.removed.length && sections.every((s) => s.status === 'unchanged');
  return { identical, summary, personal, skills, sections, experience, counts };
}
