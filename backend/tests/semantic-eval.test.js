// The threshold-calibration method (no embedding provider needed) and the privacy/explainability
// rules of semantic alignment.
const { test } = require('node:test');
const assert = require('node:assert/strict');
const { splitOf, confusion, metrics, bestF1Threshold, thresholdForPrecision, evaluate, lexicalSimilarity } = require('../services/semanticEval');
const { redact, evidenceOf, scoreAlignment } = require('../services/semantic');
const { blankResume, emptyEntry, makeSection } = require('../utils/shared');
const DATA = require('../scripts/data/semantic-eval.json');

test('confusion matrix and metrics', () => {
  const c = confusion([0.9, 0.8, 0.4, 0.3, 0.7], [1, 0, 1, 0, 1], 0.5);
  assert.deepEqual(c, { tp: 2, fp: 1, tn: 1, fn: 1 });
  const m = metrics(c);
  assert.equal(m.precision, 0.667);
  assert.equal(m.recall, 0.667);
  assert.equal(m.f1, 0.667);
  assert.equal(m.accuracy, 0.6);
  assert.equal(metrics({ tp: 0, fp: 0, tn: 3, fn: 2 }).precision, null, 'no positive predictions → precision undefined, not 0');
});

test('threshold selection: best F1, and lowest cut-off meeting a precision target with enough support', () => {
  const scores = [0.95, 0.9, 0.85, 0.8, 0.75, 0.7, 0.6, 0.5, 0.4, 0.3, 0.2, 0.1];
  const labels = [1, 1, 1, 1, 1, 0, 1, 0, 0, 0, 0, 0];
  const f1 = bestF1Threshold(scores, labels);
  assert.ok(f1.threshold > 0.5 && f1.threshold < 0.6, `got ${f1.threshold}`);
  assert.equal(f1.tp, 6);
  const p = thresholdForPrecision(scores, labels, 1, 5);
  assert.ok(p.threshold > 0.7 && p.threshold < 0.75);
  assert.equal(p.precision, 1);
  assert.equal(thresholdForPrecision(scores, labels, 1, 6), null, 'needs at least 6 true positives at 100% precision: impossible');
});

test('the split is deterministic and independent of order', () => {
  const a = DATA.pairs.map(splitOf);
  const b = [...DATA.pairs].reverse().map(splitOf).reverse();
  assert.deepEqual(a, b);
  assert.ok(a.filter((s) => s === 'test').length >= 10 && a.filter((s) => s === 'calibration').length >= 30);
});

test('dataset is balanced, and keyword overlap cannot separate its hard negatives', () => {
  assert.equal(DATA.pairs.filter((p) => p.label === 1).length, 32);
  assert.equal(DATA.pairs.filter((p) => p.label === 0).length, 32);
  const r = evaluate(DATA.pairs, DATA.pairs.map((p) => lexicalSimilarity(p.responsibility, p.evidence)));
  assert.ok(r.partial.test.precision < 0.6, 'the keyword baseline is near chance on held-out pairs');
  assert.equal(r.strong.threshold, null);
  // A perfect scorer would be calibrated cleanly, which shows the method itself works.
  const perfect = evaluate(DATA.pairs, DATA.pairs.map((p) => (p.label ? 0.8 : 0.2)));
  assert.equal(perfect.partial.test.f1, 1);
  assert.equal(perfect.strong.test.precision, 1);
});

test('contact details are redacted before text is embedded; only experience-like sections are sent', () => {
  assert.equal(redact('Ping jane.doe@corp.io or +1 (555) 010-2030, see https://x.dev/a'), 'Ping [email] or [phone], see [link]');
  assert.equal(redact('Cut latency by 40% in 2024 for 3,000 users'), 'Cut latency by 40% in 2024 for 3,000 users', 'numbers in bullets are kept');
  const r = blankResume('x');
  r.summary = 'Summary text that should never be embedded at all.';
  r.sections = [
    makeSection('experience', { items: [emptyEntry({ title: 'Engineer', subtitle: 'Acme', bullets: ['Built the billing API; contact me at me@x.io'] })] }),
    makeSection('skills', { items: [emptyEntry({ title: 'Tech', tags: ['React'] })] }),
    makeSection('certifications', { items: [emptyEntry({ title: 'AWS Certified', bullets: ['Passed the certification exam'] })] }),
  ];
  const ev = evidenceOf(r);
  assert.deepEqual(ev.map((e) => e.text), ['Built the billing API; contact me at [email]']);
  assert.equal(ev[0].where, 'Engineer · Acme');
});

test('every alignment item explains itself, including the closest bullet when it did not match', () => {
  const out = scoreAlignment(['A', 'B'], [[1, 0], [0, 1]], [{ text: 'x', where: 'Job' }], [[1, 0.2]], { strong: 0.8, partial: 0.5 });
  assert.equal(out.items[0].status, 'strong');
  assert.match(out.items[0].reason, /at or above the strong-match threshold of 0\.80/);
  assert.equal(out.items[1].status, 'weak');
  assert.equal(out.items[1].evidence, null);
  assert.equal(out.items[1].closest.text, 'x', 'the closest bullet is still shown for explanation');
  assert.match(out.items[1].reason, /below the partial-match threshold of 0\.50/);
  assert.deepEqual(out.thresholds, { strong: 0.8, partial: 0.5 });
});
