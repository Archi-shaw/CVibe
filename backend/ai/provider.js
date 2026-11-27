// Provider abstraction. The rest of the app calls generateText / generateJSON and never talks to
// a model SDK directly. Swap or mock the provider with setProvider() (used by tests).
const crypto = require('crypto');
const { z } = require('zod');
const { env } = require('../config/env');
const { AIErrors, AIError } = require('./errors');
const logger = require('../utils/logger');

let provider = null;
// Result of the startup check that AI_MODEL is available to this key (Models API).
let modelCheck = { status: 'unchecked' };

// The SDK would otherwise read ANTHROPIC_BASE_URL / ANTHROPIC_AUTH_TOKEN from the environment;
// a developer tool's proxy setting must never receive CVibe's key, so both are pinned here.
function createAnthropicProvider({ apiKey = env.ANTHROPIC_API_KEY, model = env.AI_MODEL, clientOptions = {} } = {}) {
  const Anthropic = require('@anthropic-ai/sdk').default;
  const client = new Anthropic({ apiKey, authToken: null, baseURL: env.AI_BASE_URL, timeout: env.AI_TIMEOUT_MS, maxRetries: env.AI_MAX_RETRIES, ...clientOptions });

  return {
    name: 'anthropic',
    model,
    // Asks the Models API whether this key can use the model. Free; no tokens are generated.
    async verifyModel() {
      try {
        const m = await client.models.retrieve(model);
        return { status: 'ok', id: m.id, displayName: m.display_name || null, maxInputTokens: m.max_input_tokens ?? null, maxOutputTokens: m.max_tokens ?? null };
      } catch (err) {
        if (err instanceof Anthropic.NotFoundError) return { status: 'not-found' };
        if (err instanceof Anthropic.AuthenticationError || err instanceof Anthropic.PermissionDeniedError) return { status: 'auth-failed' };
        return { status: 'unreachable', httpStatus: err?.status || null };
      }
    },
    async complete({ system, prompt, maxTokens, effort, jsonSchema }) {
      const params = {
        model,
        max_tokens: maxTokens,
        system,
        messages: [{ role: 'user', content: prompt }],
        output_config: { effort: effort || 'low', ...(jsonSchema ? { format: { type: 'json_schema', schema: jsonSchema } } : {}) },
      };
      let response;
      try {
        response = env.AI_REFUSAL_FALLBACK
          ? await client.beta.messages.create({ ...params, betas: ['server-side-fallback-2026-07-01'], fallbacks: 'default' })
          : await client.messages.create(params);
      } catch (err) {
        if (err instanceof Anthropic.RateLimitError) throw AIErrors.rateLimited();
        if (err instanceof Anthropic.APIConnectionTimeoutError) throw AIErrors.timeout();
        if (err instanceof Anthropic.AuthenticationError || err instanceof Anthropic.PermissionDeniedError) {
          logger.error('AI provider authentication failed');
          throw AIErrors.provider('AI provider credentials are invalid. Please contact the administrator.');
        }
        if (err instanceof Anthropic.NotFoundError) {
          logger.error('AI model not found', { model });
          throw AIErrors.modelUnavailable(model);
        }
        if (err instanceof Anthropic.BadRequestError) {
          logger.error('AI provider rejected request', { status: err.status, message: err.message });
          throw AIErrors.provider('The AI provider rejected the request.');
        }
        if (err instanceof Anthropic.APIConnectionError) {
          logger.warn('AI provider unreachable');
          throw AIErrors.provider('The AI provider could not be reached. Please try again later.');
        }
        if (err instanceof Anthropic.APIError) {
          logger.error('AI provider error', { status: err.status });
          throw AIErrors.provider();
        }
        throw err;
      }
      if (response.stop_reason === 'refusal') throw AIErrors.refused();
      const text = (response.content || []).filter((b) => b.type === 'text').map((b) => b.text).join('');
      return { text, truncated: response.stop_reason === 'max_tokens', usage: response.usage };
    },
  };
}

function getProvider() {
  if (provider) return provider;
  if (env.AI_DISABLED || !env.ANTHROPIC_API_KEY) return null;
  provider = createAnthropicProvider();
  return provider;
}

function setProvider(p) { provider = p; modelCheck = { status: 'unchecked' }; }

function isConfigured() { return Boolean(getProvider()); }

// Called once at startup. A key that cannot use the model disables AI with a clear message instead
// of failing every request; a network problem leaves AI enabled and the model unverified.
async function verifyModel() {
  const p = getProvider();
  if (!p || typeof p.verifyModel !== 'function') return modelCheck;
  modelCheck = { ...(await p.verifyModel()), checkedAt: new Date().toISOString() };
  return modelCheck;
}

function status() {
  const p = getProvider();
  return { configured: Boolean(p), provider: p?.name || null, model: p?.model || null, modelCheck: p ? modelCheck.status : null };
}

function assertUsable(p) {
  if (!p) throw AIErrors.notConfigured();
  if (modelCheck.status === 'not-found' || modelCheck.status === 'auth-failed') throw AIErrors.modelUnavailable(p.model);
}

// Small in-memory LRU so identical requests (e.g. double clicks) don't hit the provider twice.
const cache = new Map();
const CACHE_MAX = 200;
const CACHE_TTL = 60 * 60 * 1000;
function cacheGet(k) {
  const v = cache.get(k);
  if (!v) return undefined;
  if (Date.now() - v.at > CACHE_TTL) { cache.delete(k); return undefined; }
  cache.delete(k); cache.set(k, v);
  return v.value;
}
function cacheSet(k, value) {
  cache.set(k, { value, at: Date.now() });
  if (cache.size > CACHE_MAX) cache.delete(cache.keys().next().value);
}

const key = (...parts) => crypto.createHash('sha256').update(JSON.stringify(parts)).digest('hex');

// JSON Schema for structured outputs: strip keywords the API does not enforce; zod re-validates.
function toOutputSchema(schema) {
  const json = z.toJSONSchema(schema, { target: 'draft-7' });
  const strip = (node) => {
    if (Array.isArray(node)) return node.map(strip);
    if (node && typeof node === 'object') {
      const out = {};
      for (const [k, v] of Object.entries(node)) {
        if (['$schema', 'minLength', 'maxLength', 'minimum', 'maximum', 'minItems', 'maxItems', 'exclusiveMinimum', 'exclusiveMaximum', 'pattern', 'format', 'default'].includes(k)) continue;
        out[k] = strip(v);
      }
      if (out.type === 'object' && out.properties) {
        out.additionalProperties = false;
        out.required = Object.keys(out.properties);
      }
      return out;
    }
    return node;
  };
  return strip(json);
}

async function generateText({ task, system, prompt, maxTokens = 2000, effort = 'low', cache: useCache = true, cacheKey }) {
  const p = getProvider();
  assertUsable(p);
  const k = key(task, system, prompt, cacheKey);
  if (useCache) { const hit = cacheGet(k); if (hit) return hit; }
  const started = Date.now();
  const { text, truncated, usage } = await p.complete({ system, prompt, maxTokens, effort });
  logger.info('ai.text', { task, ms: Date.now() - started, truncated, inputTokens: usage?.input_tokens, outputTokens: usage?.output_tokens });
  if (!text.trim()) throw AIErrors.badOutput();
  if (useCache) cacheSet(k, text);
  return text;
}

function parseJsonLoose(text) {
  const t = String(text || '').trim();
  try { return JSON.parse(t); } catch { /* fall through */ }
  const fenced = /```(?:json)?\s*([\s\S]*?)```/.exec(t);
  if (fenced) { try { return JSON.parse(fenced[1]); } catch { /* fall through */ } }
  const first = t.indexOf('{'); const last = t.lastIndexOf('}');
  if (first >= 0 && last > first) { try { return JSON.parse(t.slice(first, last + 1)); } catch { /* fall through */ } }
  return undefined;
}

const MAX_TOKENS_CAP = 16000;

// Structured generation validated against a zod schema, with one retry: a reply cut off at
// max_tokens is retried with twice the budget; any other invalid reply gets a repair instruction.
async function generateJSON({ task, system, prompt, schema, maxTokens = 4000, effort = 'low', cache: useCache = true }) {
  const p = getProvider();
  assertUsable(p);
  const k = key(task, system, prompt);
  if (useCache) { const hit = cacheGet(k); if (hit) return hit; }
  const jsonSchema = toOutputSchema(schema);
  let lastErr;
  let budget = maxTokens;
  let repair = false;
  for (let attempt = 0; attempt < 2; attempt++) {
    const started = Date.now();
    const { text, truncated, usage } = await p.complete({ system, prompt: repair ? `${prompt}\n\nYour previous reply was not valid JSON for the required schema. Reply with only the JSON object.` : prompt, maxTokens: budget, effort, jsonSchema });
    logger.info('ai.json', { task, attempt, ms: Date.now() - started, truncated, maxTokens: budget, inputTokens: usage?.input_tokens, outputTokens: usage?.output_tokens });
    const parsed = parseJsonLoose(text);
    const result = schema.safeParse(parsed);
    if (result.success) {
      if (useCache) cacheSet(k, result.data);
      return result.data;
    }
    lastErr = result.error;
    if (truncated) budget = Math.min(MAX_TOKENS_CAP, budget * 2);
    else repair = true;
  }
  logger.warn('ai.json.invalid', { task, issues: lastErr?.issues?.slice(0, 3).map((i) => i.path.join('.')) });
  throw AIErrors.badOutput();
}

module.exports = { generateText, generateJSON, isConfigured, status, verifyModel, setProvider, getProvider, createAnthropicProvider, AIError, toOutputSchema, parseJsonLoose, _cache: cache };
