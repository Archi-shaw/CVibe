// Calibrates SEMANTIC_STRONG / SEMANTIC_PARTIAL on labeled responsibility → bullet pairs and reports
// TP/FP/TN/FN, precision, recall and F1 on a held-out split. Reproducible: the dataset is fixed
// (scripts/data/semantic-eval.json) and the split is by content hash.
//   cd backend && npm run eval:semantic            (add --json for machine-readable output)
// Without VOYAGE_API_KEY only the keyword baseline runs, and the script exits with code 2.
require('dotenv').config({ quiet: true });
const path = require('path');
const { evaluate, lexicalSimilarity } = require('../services/semanticEval');

const DATA = require(path.join(__dirname, 'data', 'semantic-eval.json'));
const asJson = process.argv.includes('--json');
const pct = (x) => (x == null ? '  n/a' : `${(x * 100).toFixed(1).padStart(5)}%`);

function printResult(name, r) {
  console.log(`\n${name}  (calibration ${r.sizes.calibration} pairs, test ${r.sizes.test} pairs; ${r.sizes.positives} positive, ${r.sizes.negatives} negative)`);
  console.log('  threshold        split         TP  FP  TN  FN  precision  recall      F1');
  const row = (label, t, split, m) => m && console.log(`  ${label.padEnd(16)} ${split.padEnd(12)} ${String(m.tp).padStart(3)} ${String(m.fp).padStart(3)} ${String(m.tn).padStart(3)} ${String(m.fn).padStart(3)}     ${pct(m.precision)}  ${pct(m.recall)}  ${pct(m.f1)}`);
  const pLabel = `partial ${r.partial.threshold.toFixed(3)}`;
  row(pLabel, r.partial.threshold, 'calibration', r.partial.calibration);
  row(pLabel, r.partial.threshold, 'test', r.partial.test);
  if (r.strong.threshold != null) {
    const sLabel = `strong ${r.strong.threshold.toFixed(3)}`;
    row(sLabel, r.strong.threshold, 'calibration', r.strong.calibration);
    row(sLabel, r.strong.threshold, 'test', r.strong.test);
  } else console.log(`  strong: ${r.strong.note}`);
}

async function embeddingScores(pairs) {
  const { embedTexts, cosine, embeddingStatus } = require('../services/embeddings');
  const st = embeddingStatus();
  const resp = [...new Set(pairs.map((p) => p.responsibility))];
  const ev = [...new Set(pairs.map((p) => p.evidence))];
  const [rv, evv] = await Promise.all([embedTexts(resp, 'query'), embedTexts(ev, 'document')]);
  const R = new Map(resp.map((t, i) => [t, rv[i]]));
  const E = new Map(ev.map((t, i) => [t, evv[i]]));
  return { scores: pairs.map((p) => cosine(R.get(p.responsibility), E.get(p.evidence))), model: `${st.provider} / ${st.model}` };
}

(async () => {
  const pairs = DATA.pairs;
  const out = { dataset: { version: DATA.version, pairs: pairs.length }, method: 'Partial threshold: best F1 on the calibration split. Strong threshold: lowest cut-off with at least 90% precision and 5 true positives on the calibration split. Both reported on the held-out test split.' };
  out.lexical = evaluate(pairs, pairs.map((p) => lexicalSimilarity(p.responsibility, p.evidence)));
  const configured = Boolean(process.env.VOYAGE_API_KEY) && process.env.EMBEDDINGS_DISABLED !== 'true';
  if (configured) {
    const { scores, model } = await embeddingScores(pairs);
    out.embeddings = { model, ...evaluate(pairs, scores) };
  } else out.embeddings = { skipped: 'VOYAGE_API_KEY is not set, so the embedding model was not evaluated.' };

  if (asJson) console.log(JSON.stringify(out, null, 2));
  else {
    console.log(`Semantic threshold calibration, dataset v${DATA.version} (${pairs.length} labeled pairs)\n${out.method}`);
    printResult('Keyword-overlap baseline (Jaccard, no API needed)', out.lexical);
    if (out.embeddings.skipped) console.log(`\nEmbeddings: ${out.embeddings.skipped}\nThe thresholds in use stay provisional until this runs with a key.`);
    else {
      printResult(`Embeddings (${out.embeddings.model})`, out.embeddings);
      console.log(`\nSuggested settings:\n  SEMANTIC_PARTIAL=${out.embeddings.partial.threshold}${out.embeddings.strong.threshold != null ? `\n  SEMANTIC_STRONG=${out.embeddings.strong.threshold}` : ''}`);
    }
  }
  process.exit(configured ? 0 : 2);
})().catch((err) => { console.error(`Evaluation failed: ${err.code || err.message}`); process.exit(1); });
