// Lightweight, deterministic writing analysis for resume text. Runs on every keystroke in the
// editor, so it must stay fast and must never rewrite the user's content by itself.

export const STRONG_VERBS = new Set(`accelerated achieved administered advanced advised analyzed architected assembled assessed audited authored automated balanced boosted budgeted built calculated championed clarified coached collaborated compiled completed composed computed conceived conceptualized conducted configured consolidated constructed consulted contributed controlled converted coordinated created cultivated curated customized cut debugged decreased defined delivered deployed designed detected developed devised diagnosed directed discovered documented doubled drafted drove earned edited eliminated enabled engineered enhanced established evaluated executed expanded expedited facilitated finalized forecasted formulated founded generated grew guided halved headed identified implemented improved increased influenced initiated innovated inspected instituted integrated introduced invented investigated launched led leveraged maintained managed mapped maximized measured mentored merged migrated minimized modeled modernized monitored motivated negotiated optimized orchestrated organized overhauled oversaw partnered performed piloted pioneered planned prepared presented prioritized produced profiled programmed promoted proposed prototyped published raised rebuilt reduced refactored refined reengineered remodeled reorganized replaced researched resolved restructured revamped reviewed revised scaled scheduled secured simplified solved spearheaded standardized streamlined strengthened structured supervised supported surpassed synthesized taught tested trained transformed translated tripled troubleshot tuned unified upgraded validated visualized won wrote`.split(/\s+/));

const WEAK_OPENERS = [
  ['responsible for', 'Describes a duty, not what you accomplished.'],
  ['worked on', 'Vague — readers cannot tell what you actually did.'],
  ['helped', 'Understates your contribution; name the specific part you owned.'],
  ['assisted', 'Understates your contribution; name the specific part you owned.'],
  ['involved in', 'Vague — readers cannot tell what you actually did.'],
  ['participated in', 'Passive framing that hides your role.'],
  ['duties included', 'Lists duties instead of outcomes.'],
  ['tasked with', 'Describes an assignment rather than a result.'],
  ['was part of', 'Hides your individual contribution.'],
  ['handled', 'Generic verb; a precise verb conveys more.'],
  ['did', 'Generic verb; a precise verb conveys more.'],
  ['made', 'Generic verb; a precise verb conveys more.'],
  ['used', 'Focuses on the tool rather than what you achieved with it.'],
];

const FILLER = ['very', 'really', 'basically', 'actually', 'just', 'various', 'etc', 'a lot of', 'lots of', 'stuff', 'things', 'successfully', 'in order to'];
const BUZZWORDS = ['hard-working', 'hardworking', 'team player', 'detail-oriented', 'go-getter', 'synergy', 'results-driven', 'dynamic', 'passionate', 'motivated individual', 'think outside the box', 'self-starter', 'best of breed', 'proven track record'];
const PRONOUNS = /(^|[\s(])(I|[Mm]e|[Mm]y|[Mm]ine|[Ww]e|[Oo]ur)(?=[\s,.;:)']|$)/;
const PASSIVE = /\b(was|were|been|being|is|are|got)\s+(?:\w+ly\s+)?(\w+ed|built|done|made|given|written|shown|taken|led|run|set|sent|kept|held|seen|chosen|driven)\b/i;
const METRIC = /(\d|%|\$|€|£|₹|\bpercent\b|\bx\b\d|\bten\b|\bhundred|\bthousand|\bmillion|\bbillion|\bdoubled\b|\btripled\b|\bhalved\b)/i;

export const words = (t) => String(t || '').trim().split(/\s+/).filter(Boolean);
const firstWord = (t) => (words(t)[0] || '').toLowerCase().replace(/[^a-z-]/g, '');

const issue = (type, severity, message, why, suggestion) => ({ type, severity, message, why, suggestion });

// Analyze one bullet. `context` = { isBullet: true } for bullet-specific checks.
export function analyzeSentence(text, { isBullet = true } = {}) {
  const t = String(text || '').trim();
  const out = [];
  if (!t) return out;
  const lower = t.toLowerCase();
  const wc = words(t).length;

  const weak = WEAK_OPENERS.find(([p]) => lower.startsWith(p + ' ') || lower === p);
  if (weak) {
    out.push(issue('weak-verb', 'warning', `Starts with “${weak[0]}”`, weak[1], 'Lead with a specific action verb that describes what you did (e.g. “Built”, “Reduced”, “Led”).'));
  } else if (isBullet && !STRONG_VERBS.has(firstWord(t)) && wc > 3) {
    out.push(issue('no-action-verb', 'info', 'Does not start with an action verb', 'Recruiters skim the first word of each bullet; an action verb makes your contribution clear.', 'Consider opening with a verb such as “Designed”, “Implemented”, or “Improved” if it fits what you did.'));
  }
  if (PASSIVE.test(t)) {
    out.push(issue('passive', 'warning', 'Passive voice', 'Passive phrasing (“was developed”) hides who did the work.', 'Rewrite in active voice with you as the subject.'));
  }
  if (wc > 35) {
    out.push(issue('long', 'warning', `Long sentence (${wc} words)`, 'Bullets over ~30 words are hard to skim and often bury the key result.', 'Split it, or cut supporting detail so the main outcome stands out.'));
  } else if (isBullet && wc > 0 && wc < 5) {
    out.push(issue('short', 'info', 'Very short — may lack context', 'Without context (what, how, why it mattered) the reader cannot judge the impact.', 'Add what you built or changed and the effect it had, if known.'));
  }
  const filler = FILLER.filter((f) => new RegExp(`\\b${f.replace(/ /g, '\\s+')}\\b`, 'i').test(t));
  if (filler.length) {
    out.push(issue('filler', 'info', `Filler words: ${filler.join(', ')}`, 'Filler words take space without adding information.', 'Remove them or replace with something specific.'));
  }
  const buzz = BUZZWORDS.filter((b) => lower.includes(b));
  if (buzz.length) {
    out.push(issue('generic', 'warning', `Generic phrase: ${buzz.join(', ')}`, 'Self-descriptions like these are common and unverifiable, so readers discount them.', 'Show the trait through a concrete example instead.'));
  }
  if (PRONOUNS.test(t)) {
    out.push(issue('pronoun', 'info', 'First-person pronoun', 'Resume convention omits “I/my/we”; bullets read as implied first person.', 'Drop the pronoun and start with the verb.'));
  }
  if (isBullet && wc >= 6 && !METRIC.test(t)) {
    out.push(issue('no-metric', 'info', 'No measurable outcome', 'Concrete scale or results (users, time saved, % change) help readers gauge impact.', 'If you know a real number (and only then), add it. Otherwise describe the outcome qualitatively.'));
  }
  return out;
}

// Cross-bullet checks: repeated openers and repeated phrases.
export function analyzeRepetition(bullets) {
  const out = [];
  const openers = new Map();
  for (const b of bullets) {
    const w = firstWord(b.text ?? b);
    if (!w) continue;
    openers.set(w, (openers.get(w) || 0) + 1);
  }
  for (const [w, n] of openers) {
    if (n >= 3) out.push(issue('repetition', 'warning', `“${w}” starts ${n} bullets`, 'Repeating the same opening verb makes the resume read as monotonous and hides the variety of your work.', 'Vary the verbs where a more precise one is accurate.'));
  }
  const grams = new Map();
  for (const b of bullets) {
    const ws = words((b.text ?? b).toLowerCase().replace(/[^a-z0-9\s]/g, ' '));
    const seen = new Set();
    for (let i = 0; i + 3 <= ws.length; i++) {
      const g = ws.slice(i, i + 3).join(' ');
      if (seen.has(g) || /^(and|the|of|to|in|for|with|a)\b|\b(and|the|of|to|in|for|with|a)$/.test(g)) continue;
      seen.add(g);
      grams.set(g, (grams.get(g) || 0) + 1);
    }
  }
  for (const [g, n] of grams) {
    if (n >= 3) out.push(issue('repetition', 'info', `Phrase “${g}” appears ${n} times`, 'Repeated phrases waste space and suggest copy-pasted descriptions.', 'Rephrase or merge the related bullets.'));
  }
  return out;
}

export function analyzeSummary(text) {
  const t = String(text || '').trim();
  if (!t) return [];
  const out = analyzeSentence(t, { isBullet: false }).filter((i) => i.type !== 'long');
  const wc = words(t).length;
  if (wc > 90) out.push(issue('long', 'warning', `Summary is long (${wc} words)`, 'Summaries over ~80 words are usually skipped.', 'Aim for 2–4 sentences focused on your target role.'));
  return out;
}
