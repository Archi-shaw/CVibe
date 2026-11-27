// Resume A/B comparison from the outcomes users record in the application tracker. The funnel stage
// is taken from the full status history (an application that reached an interview and was later
// rejected still counts as an interview). Rates carry Wilson 95% intervals; the callback rate is
// compared with Fisher's exact test, which is exact for small samples. Below MIN_SAMPLE submitted
// applications per version no conclusion is drawn at all.

const STAGE = { saved: 0, applied: 1, assessment: 2, interview: 3, shortlisted: 4, offer: 5 };
const MIN_SAMPLE = 10;
const ALPHA = 0.05;

// Highest positive stage reached, plus whether the employer ever answered.
function outcomeOf(app) {
  const statuses = [app.status, ...(app.statusHistory || []).map((h) => h.status)];
  const stage = Math.max(0, ...statuses.map((s) => STAGE[s] ?? 0));
  const rejected = statuses.includes('rejected');
  const submitted = stage >= 1 || rejected; // a rejection implies the application was sent
  return { stage, rejected, submitted };
}

function summarize(apps) {
  const o = apps.map(outcomeOf);
  const n = (f) => o.filter(f).length;
  const submitted = n((x) => x.submitted);
  const counts = {
    linked: apps.length,
    submitted,
    responses: n((x) => x.submitted && (x.stage >= 2 || x.rejected)),
    callbacks: n((x) => x.stage >= 2),
    interviews: n((x) => x.stage >= 3),
    shortlisted: n((x) => x.stage >= 4),
    offers: n((x) => x.stage >= 5),
  };
  const rate = (k) => ({ value: submitted ? counts[k] / submitted : null, ...wilson(counts[k], submitted) });
  return { counts, rates: { response: rate('responses'), callback: rate('callbacks'), interview: rate('interviews'), offer: rate('offers') } };
}

// Wilson score interval (95%) for k successes in n trials.
function wilson(k, n, z = 1.96) {
  if (!n) return { low: null, high: null };
  const p = k / n;
  const denom = 1 + (z * z) / n;
  const centre = (p + (z * z) / (2 * n)) / denom;
  const half = (z * Math.sqrt((p * (1 - p)) / n + (z * z) / (4 * n * n))) / denom;
  return { low: Math.max(0, centre - half), high: Math.min(1, centre + half) };
}

const logFact = (() => {
  const cache = [0];
  return (n) => { for (let i = cache.length; i <= n; i++) cache[i] = cache[i - 1] + Math.log(i); return cache[n]; };
})();

// Two-sided Fisher's exact test for the 2x2 table [[a, b], [c, d]] (successes/failures per group):
// the sum of the probabilities of all tables with the same margins that are no more likely than
// the observed one.
function fisherExact(a, b, c, d) {
  const r1 = a + b; const r2 = c + d; const c1 = a + c; const n = r1 + r2;
  const logP = (x) => logFact(r1) + logFact(r2) + logFact(c1) + logFact(n - c1) - logFact(n) - logFact(x) - logFact(r1 - x) - logFact(c1 - x) - logFact(r2 - c1 + x);
  const observed = logP(a);
  let p = 0;
  for (let x = Math.max(0, c1 - r2); x <= Math.min(r1, c1); x++) {
    const lp = logP(x);
    if (lp <= observed + 1e-7) p += Math.exp(lp);
  }
  return Math.min(1, p);
}

function compare(a, b, labels = { a: 'A', b: 'B' }) {
  const na = a.counts.submitted; const nb = b.counts.submitted;
  const base = { metric: 'callback rate (assessment, interview or later, per submitted application)', method: "Fisher's exact test, two-sided", minSample: MIN_SAMPLE, alpha: ALPHA };
  if (na < MIN_SAMPLE || nb < MIN_SAMPLE) {
    return { ...base, verdict: 'insufficient-data', pValue: null, message: `Not enough data to compare: ${labels.a} has ${na} and ${labels.b} has ${nb} submitted applications. At least ${MIN_SAMPLE} each are needed before any difference means anything.` };
  }
  const pValue = fisherExact(a.counts.callbacks, na - a.counts.callbacks, b.counts.callbacks, nb - b.counts.callbacks);
  const ra = a.counts.callbacks / na; const rb = b.counts.callbacks / nb;
  const pct = (x) => `${Math.round(x * 100)}%`;
  if (pValue >= ALPHA) {
    return { ...base, verdict: 'no-clear-difference', pValue, message: `No clear difference: ${pct(ra)} vs ${pct(rb)} callbacks (p = ${pValue.toFixed(2)}). A gap this size could easily be chance.` };
  }
  const better = ra > rb ? labels.a : labels.b;
  return { ...base, verdict: 'difference', better, pValue, message: `${better} received callbacks at a higher rate (${pct(ra)} vs ${pct(rb)}, p = ${pValue.toFixed(3)}). This shows an association, not proof: the versions may have been sent to different kinds of jobs at different times.` };
}

module.exports = { outcomeOf, summarize, wilson, fisherExact, compare, MIN_SAMPLE };
