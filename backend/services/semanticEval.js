// Threshold calibration for semantic matching, framed as pair-level classification: "does this
// resume bullet support this job responsibility?". Pure functions, so the method is unit-tested
// independently of any embedding provider.
const crypto = require('crypto');
const { stem } = require('../utils/shared');

// Deterministic split by content hash: adding pairs never reshuffles existing ones. About two
// thirds calibrate the thresholds; the rest are only used to report results.
function splitOf(pair) {
  const h = crypto.createHash('sha256').update(`${pair.responsibility}\u0000${pair.evidence}`).digest();
  return h[0] % 3 === 0 ? 'test' : 'calibration';
}

function confusion(scores, labels, threshold) {
  const c = { tp: 0, fp: 0, tn: 0, fn: 0 };
  scores.forEach((s, i) => {
    const predicted = s >= threshold;
    const actual = labels[i] === 1;
    if (predicted && actual) c.tp += 1;
    else if (predicted) c.fp += 1;
    else if (actual) c.fn += 1;
    else c.tn += 1;
  });
  return c;
}

const round = (x) => (x == null ? null : Math.round(x * 1000) / 1000);

function metrics(c) {
  const precision = c.tp + c.fp ? c.tp / (c.tp + c.fp) : null;
  const recall = c.tp + c.fn ? c.tp / (c.tp + c.fn) : null;
  const f1 = precision && recall ? (2 * precision * recall) / (precision + recall) : 0;
  const total = c.tp + c.fp + c.tn + c.fn;
  return { ...c, precision: round(precision), recall: round(recall), f1: round(f1), accuracy: total ? round((c.tp + c.tn) / total) : null };
}

// Candidate cut-offs: midpoints between consecutive distinct scores (plus the extremes).
function candidates(scores) {
  const s = [...new Set(scores)].sort((a, b) => a - b);
  const out = [s[0] - 1e-6];
  for (let i = 1; i < s.length; i++) out.push((s[i - 1] + s[i]) / 2);
  out.push(s[s.length - 1] + 1e-6);
  return out;
}

// Threshold with the best F1 on the given pairs. Ties go to higher precision, then to the higher
// (more conservative) threshold, so the choice is deterministic.
function bestF1Threshold(scores, labels) {
  let best = null;
  for (const t of candidates(scores)) {
    const m = metrics(confusion(scores, labels, t));
    if (!best || m.f1 > best.f1 || (m.f1 === best.f1 && ((m.precision ?? 0) > (best.precision ?? 0) || ((m.precision ?? 0) === (best.precision ?? 0) && t > best.threshold)))) best = { threshold: t, ...m };
  }
  return best;
}

// Lowest threshold that keeps precision at or above `target` (maximizing recall under that
// constraint). A cut-off supported by only a handful of true positives is noise, so at least
// `minTruePositives` are required; otherwise null.
function thresholdForPrecision(scores, labels, target = 0.9, minTruePositives = 5) {
  let best = null;
  for (const t of candidates(scores)) {
    const m = metrics(confusion(scores, labels, t));
    if (m.tp >= minTruePositives && m.precision >= target && (!best || m.recall > best.recall || (m.recall === best.recall && t < best.threshold))) best = { threshold: t, ...m };
  }
  return best;
}

// Calibrate on the calibration split, then report both thresholds on the held-out test split.
function evaluate(pairs, scores, { precisionTarget = 0.9, minTruePositives = 5 } = {}) {
  const idx = { calibration: [], test: [] };
  pairs.forEach((p, i) => idx[splitOf(p)].push(i));
  const pick = (ids, arr) => ids.map((i) => arr[i]);
  const labels = pairs.map((p) => p.label);
  const cal = { scores: pick(idx.calibration, scores), labels: pick(idx.calibration, labels) };
  const test = { scores: pick(idx.test, scores), labels: pick(idx.test, labels) };
  const partial = bestF1Threshold(cal.scores, cal.labels);
  const strong = thresholdForPrecision(cal.scores, cal.labels, precisionTarget, minTruePositives);
  const onTest = (t) => (t == null ? null : metrics(confusion(test.scores, test.labels, t)));
  return {
    sizes: { calibration: idx.calibration.length, test: idx.test.length, positives: labels.filter((l) => l === 1).length, negatives: labels.filter((l) => l === 0).length },
    partial: { threshold: round(partial.threshold), calibration: partial, test: onTest(partial.threshold) },
    strong: strong ? { threshold: round(strong.threshold), precisionTarget, calibration: strong, test: onTest(strong.threshold) } : { threshold: null, precisionTarget, note: `No threshold reached ${precisionTarget * 100}% precision with at least ${minTruePositives} true positives on the calibration split.` },
  };
}

// Keyword-overlap baseline (Jaccard over stemmed content words). It needs no API key and shows
// what embeddings have to beat to be worth their cost.
const STOP = new Set('a an and the of to for in on at by with from into over our my their its is are was were be been this that these those it as or we i you they he she them us via per across within each every new'.split(' '));
const words = (t) => new Set(String(t).toLowerCase().replace(/[^a-z0-9+#\s-]/g, ' ').split(/[\s-]+/).filter((w) => w && !STOP.has(w)).map(stem).filter(Boolean));
function lexicalSimilarity(a, b) {
  const x = words(a); const y = words(b);
  const inter = [...x].filter((w) => y.has(w)).length;
  const union = new Set([...x, ...y]).size;
  return union ? inter / union : 0;
}

module.exports = { splitOf, confusion, metrics, bestF1Threshold, thresholdForPrecision, evaluate, lexicalSimilarity };
