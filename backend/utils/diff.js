// Line-level diff (LCS) between two resume snapshots, grouped by section.
const { resumeToText } = require('./shared');

function lcsDiff(a, b) {
  const n = a.length; const m = b.length;
  const dp = Array.from({ length: n + 1 }, () => new Int32Array(m + 1));
  for (let i = n - 1; i >= 0; i--) for (let j = m - 1; j >= 0; j--) dp[i][j] = a[i] === b[j] ? dp[i + 1][j + 1] + 1 : Math.max(dp[i + 1][j], dp[i][j + 1]);
  const out = [];
  let i = 0; let j = 0;
  while (i < n && j < m) {
    if (a[i] === b[j]) { out.push({ op: 'same', text: a[i] }); i++; j++; } else if (dp[i + 1][j] >= dp[i][j + 1]) { out.push({ op: 'removed', text: a[i] }); i++; } else { out.push({ op: 'added', text: b[j] }); j++; }
  }
  while (i < n) out.push({ op: 'removed', text: a[i++] });
  while (j < m) out.push({ op: 'added', text: b[j++] });
  return out;
}

function diffResumes(a, b) {
  const la = resumeToText(a).split('\n');
  const lb = resumeToText(b).split('\n');
  // Guard against pathological sizes.
  const lines = lcsDiff(la.slice(0, 1500), lb.slice(0, 1500));
  const stats = { added: lines.filter((l) => l.op === 'added').length, removed: lines.filter((l) => l.op === 'removed').length, unchanged: lines.filter((l) => l.op === 'same').length };
  const meta = [];
  if ((a.templateId || '') !== (b.templateId || '')) meta.push({ field: 'Template', from: a.templateId, to: b.templateId });
  if ((a.title || '') !== (b.title || '')) meta.push({ field: 'Title', from: a.title, to: b.title });
  return { lines, stats, meta };
}

module.exports = { lcsDiff, diffResumes };
