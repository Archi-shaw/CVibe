// Test-only stand-ins for the external services (Anthropic, Voyage, SMTP), injected through the
// app's own provider hooks so the browser suite can exercise those screens end to end. Loaded only
// by e2e/start-server.js when E2E_FAKES=1; production code never includes them. Every generated
// string is marked "[test model]" so it can never be mistaken for real model output.
const fs = require('fs');
const path = require('path');

const backend = path.join(__dirname, '..', 'backend');
const ai = require(path.join(backend, 'ai', 'provider'));
const embeddings = require(path.join(backend, 'services', 'embeddings'));
const mailer = require(path.join(backend, 'services', 'mailer'));

const OUTBOX = process.env.E2E_OUTBOX || path.join(__dirname, '.tmp', 'outbox.jsonl');
const TAG = '[test model]';

// A valid value for any JSON schema the app sends, so every AI task gets well-formed output.
function fromSchema(s, key = 'text') {
  if (!s) return null;
  if (s.enum) return s.enum[0];
  if (s.anyOf) return fromSchema(s.anyOf.find((x) => x.type !== 'null') || s.anyOf[0], key);
  if (s.type === 'object') return Object.fromEntries(Object.entries(s.properties || {}).map(([k, v]) => [k, fromSchema(v, k)]));
  if (s.type === 'array') return [fromSchema(s.items, key)];
  if (s.type === 'string') return `${TAG} ${key}`;
  if (s.type === 'number' || s.type === 'integer') return 1;
  if (s.type === 'boolean') return false;
  return null;
}

const block = (prompt, tag) => (new RegExp(`<${tag}>\\n([\\s\\S]*?)\\n</${tag}>`).exec(prompt) || [])[1] || '';

function respond({ prompt, jsonSchema }) {
  const props = jsonSchema?.properties || {};
  const out = fromSchema(jsonSchema);
  if (props.summaries) {
    const resume = block(prompt, 'resume');
    const role = /targeting: (.+)\./.exec(prompt)?.[1] || 'the role';
    const first = /\[experience#1\] ([^\n(]+)/.exec(resume)?.[1]?.trim() || 'their recent work';
    out.summaries = ['balanced', 'concise', 'impact'].map((variant) => ({ variant, text: `${TAG} ${role} candidate whose experience includes ${first}.`, evidence: [first], why: `${TAG} grounded in the first experience entry.` }));
    out.fitNote = `${TAG} The resume supports this role.`;
    out.missingInfo = [`${TAG} the scale of the work`];
  } else if (props.verbSuggestions) {
    const original = block(prompt, 'user_input').trim();
    out.text = `${TAG} ${original.charAt(0).toUpperCase()}${original.slice(1).replace(/\.*$/, '.')}`;
    out.changes = [`${TAG} tightened the wording`];
    out.verbSuggestions = [];
  } else if (props.variants) {
    const styles = (/these styles: ([^.\n]+)/.exec(prompt)?.[1] || 'professional').split(',').map((x) => x.trim());
    const what = /What they worked on: (.+)/.exec(prompt)?.[1] || 'the project';
    out.variants = styles.map((style) => ({ style, text: `${TAG} ${what}`, why: `${TAG} ${style} wording` }));
    out.missingInfo = [];
  } else if (props.paragraphs) {
    out.greeting = `${TAG} Dear hiring team,`;
    out.paragraphs = [`${TAG} I am applying for this role.`, `${TAG} My experience matches the requirements.`];
    out.closing = `${TAG} Kind regards,`;
    out.signature = `${TAG} Candidate`;
  }
  return JSON.stringify(out);
}

ai.setProvider({ name: 'e2e-fake', model: 'fake-model', async complete(args) { return { text: respond(args), truncated: false, usage: { input_tokens: 0, output_tokens: 0 } }; } });

// Bag-of-words "embeddings": texts that share words are similar. Enough to drive the UI.
function embed(text) {
  const v = new Array(256).fill(0);
  for (const w of String(text).toLowerCase().match(/[a-z]{3,}/g) || []) {
    let h = 0;
    for (const ch of w.slice(0, 6)) h = (h * 31 + ch.charCodeAt(0)) % 256;
    v[h] += 1;
  }
  return v;
}
embeddings.setEmbeddingProvider({ name: 'e2e-fake', model: 'fake-embeddings', async embed(texts) { return texts.map(embed); } });

// Every email is appended to a JSON-lines file the tests read.
fs.mkdirSync(path.dirname(OUTBOX), { recursive: true });
fs.writeFileSync(OUTBOX, '');
mailer.setTransportForTests({
  name: 'e2e-outbox', version: '1',
  send(mail, cb) { fs.mkdirSync(path.dirname(OUTBOX), { recursive: true }); fs.appendFileSync(OUTBOX, `${JSON.stringify({ to: mail.data.to, subject: mail.data.subject, text: mail.data.text })}\n`); cb(null, { messageId: `<e2e-${Date.now()}@test>` }); },
  verify(cb) { return cb ? cb(null, true) : Promise.resolve(true); },
});
