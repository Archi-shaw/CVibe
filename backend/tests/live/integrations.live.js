// Controlled live checks against the real external services. Never part of `npm test`; run with
// `npm run test:live` after setting credentials in backend/.env. Each block skips (with the
// reason) when its credential is missing. Calls are few and small: about four Anthropic requests
// at low effort, two Voyage requests, and one email to SMTP_TEST_TO only.
require('dotenv').config({ quiet: true });
const { test } = require('node:test');
const assert = require('node:assert/strict');

const has = (k) => Boolean(process.env[k]);

test('Anthropic: the configured model is available to this key (Models API)', { skip: !has('ANTHROPIC_API_KEY') && 'ANTHROPIC_API_KEY is not set' }, async () => {
  const ai = require('../../ai/provider');
  const m = await ai.verifyModel();
  assert.equal(m.status, 'ok', `model check returned ${m.status} for AI_MODEL=${process.env.AI_MODEL || 'claude-opus-5-5'}`);
  console.log(`model ok: ${m.id} (${m.displayName}), max output ${m.maxOutputTokens}`);
});

test('Anthropic: structured bullet generation returns schema-valid, flagged output', { skip: !has('ANTHROPIC_API_KEY') && 'ANTHROPIC_API_KEY is not set' }, async () => {
  const tasks = require('../../ai/tasks');
  const started = Date.now();
  const out = await tasks.generateBullets({ jobTitle: 'Intern', company: 'Analytics startup', description: 'Built a React dashboard that shows weekly sales by region, fed by a REST API I wrote in Express.', styles: ['professional', 'concise'] });
  assert.ok(out.variants.length >= 1);
  for (const v of out.variants) {
    assert.ok(v.text.length > 10);
    assert.ok(Array.isArray(v.unverifiedNumbers) && Array.isArray(v.unverifiedSkills));
  }
  console.log(`bullets in ${Date.now() - started}ms:`, out.variants.map((v) => `[${v.style}] ${v.text}${v.unverifiedNumbers.length || v.unverifiedSkills.length ? ` (flagged: ${[...v.unverifiedNumbers, ...v.unverifiedSkills].join(', ')})` : ''}`).join(' | '));
});

test('Anthropic: grammar rewrite keeps the facts', { skip: !has('ANTHROPIC_API_KEY') && 'ANTHROPIC_API_KEY is not set' }, async () => {
  const tasks = require('../../ai/tasks');
  const out = await tasks.rewriteText({ text: 'I have build the onboarding flow in react and it reduce support ticket.', mode: 'grammar' });
  assert.match(out.text, /onboarding/i);
  assert.deepEqual(out.unverifiedNumbers, []);
  console.log('rewrite:', out.text);
});

test('Voyage: embeddings rank a paraphrase above an unrelated sentence', { skip: !has('VOYAGE_API_KEY') && 'VOYAGE_API_KEY is not set' }, async () => {
  const { embedTexts, cosine } = require('../../services/embeddings');
  const [q] = await embedTexts(['Mentor junior engineers'], 'query');
  const [para, unrelated] = await embedTexts(['Coached three new hires through their first quarter', 'Negotiated office lease renewals with landlords'], 'document');
  const a = cosine(q, para); const b = cosine(q, unrelated);
  console.log(`paraphrase ${a.toFixed(3)} vs unrelated ${b.toFixed(3)} (dimension ${q.length})`);
  assert.ok(a > b);
});

test('SMTP: connection verifies and one test email reaches SMTP_TEST_TO', { skip: (!has('SMTP_HOST') && 'SMTP_HOST is not set') || (!has('SMTP_TEST_TO') && 'SMTP_TEST_TO is not set (the only address a live test may email)') }, async () => {
  const mailer = require('../../services/mailer');
  const v = await mailer.verifyConnection();
  assert.equal(v.ok, true, `SMTP verify failed: ${v.error}`);
  const info = await mailer.sendMail({ to: process.env.SMTP_TEST_TO, subject: 'CVibe SMTP live test', text: 'This is a controlled test message from `npm run test:live`.' });
  assert.ok(info && info.messageId);
  console.log('sent message', info.messageId);
});
