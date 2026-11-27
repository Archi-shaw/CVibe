// Checks that ANTHROPIC_API_KEY can use AI_MODEL, via the Models API (no tokens are generated).
//   cd backend && npm run ai:check
require('dotenv').config({ quiet: true });
const ai = require('../ai/provider');
const { env } = require('../config/env');

(async () => {
  if (!ai.isConfigured()) {
    console.error(env.AI_DISABLED ? 'AI is disabled (AI_DISABLED=true).' : 'ANTHROPIC_API_KEY is not set, so there is nothing to check.');
    process.exit(1);
  }
  const m = await ai.verifyModel();
  const messages = {
    ok: `OK: ${m.id} (${m.displayName || 'no display name'}) is available. Max input ${m.maxInputTokens ?? '?'} tokens, max output ${m.maxOutputTokens ?? '?'} tokens.`,
    'not-found': `AI_MODEL "${env.AI_MODEL}" is not available to this key. Pick a model your account can use and set AI_MODEL.`,
    'auth-failed': 'The API key was rejected (authentication or permission error).',
    unreachable: `Could not reach ${env.AI_BASE_URL}${m.httpStatus ? ` (HTTP ${m.httpStatus})` : ''}. Check the network and AI_BASE_URL.`,
  };
  console.log(messages[m.status] || `Unexpected result: ${m.status}`);
  process.exit(m.status === 'ok' ? 0 : 1);
})();
