// Embedding provider abstraction. Anthropic has no embeddings endpoint, so the real provider is
// Voyage AI (called over HTTPS with fetch; no SDK dependency). Without VOYAGE_API_KEY the service
// reports "not configured" and callers skip semantic features. Tests inject a provider with
// setEmbeddingProvider(). Input text is never logged.
const crypto = require('crypto');
const { env } = require('../config/env');
const logger = require('../utils/logger');

const VOYAGE_URL = 'https://api.voyageai.com/v1/embeddings';
const MAX_BATCH = 128;

class EmbeddingError extends Error {
  constructor(code, message) {
    super(message);
    this.code = code;
  }
}

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

function voyageProvider() {
  async function request(texts, inputType) {
    const ctrl = new AbortController();
    const timer = setTimeout(() => ctrl.abort(), env.EMBEDDINGS_TIMEOUT_MS);
    try {
      const res = await fetch(VOYAGE_URL, {
        method: 'POST',
        headers: { Authorization: `Bearer ${env.VOYAGE_API_KEY}`, 'Content-Type': 'application/json' },
        body: JSON.stringify({ input: texts, model: env.EMBEDDINGS_MODEL, input_type: inputType, truncation: true }),
        signal: ctrl.signal,
      });
      if (!res.ok) {
        const retryable = res.status === 429 || res.status >= 500;
        if (res.status === 401 || res.status === 403) logger.error('Embedding provider authentication failed');
        else logger.warn('Embedding provider error', { status: res.status });
        throw new EmbeddingError(retryable ? 'EMBEDDINGS_UNAVAILABLE' : 'EMBEDDINGS_REJECTED', `Embedding provider returned ${res.status}`);
      }
      const body = await res.json();
      const vectors = [];
      for (const d of body.data || []) vectors[d.index] = d.embedding;
      if (vectors.length !== texts.length || vectors.some((v) => !Array.isArray(v))) throw new EmbeddingError('EMBEDDINGS_BAD_OUTPUT', 'Embedding provider returned an unexpected response');
      return vectors;
    } catch (err) {
      if (err.name === 'AbortError') throw new EmbeddingError('EMBEDDINGS_TIMEOUT', 'Embedding request timed out');
      if (err instanceof EmbeddingError) throw err;
      throw new EmbeddingError('EMBEDDINGS_UNAVAILABLE', 'Could not reach the embedding provider');
    } finally {
      clearTimeout(timer);
    }
  }

  return {
    name: 'voyage',
    model: env.EMBEDDINGS_MODEL,
    async embed(texts, inputType) {
      try {
        return await request(texts, inputType);
      } catch (err) {
        if (!['EMBEDDINGS_UNAVAILABLE', 'EMBEDDINGS_TIMEOUT'].includes(err.code)) throw err;
        await sleep(800);
        return request(texts, inputType);
      }
    },
  };
}

let provider = null;

function getEmbeddingProvider() {
  if (provider) return provider;
  if (env.EMBEDDINGS_DISABLED || !env.VOYAGE_API_KEY) return null;
  provider = voyageProvider();
  return provider;
}

function setEmbeddingProvider(p) { provider = p; cache.clear(); }

function embeddingStatus() {
  const p = getEmbeddingProvider();
  return { configured: Boolean(p), provider: p?.name || null, model: p?.model || null };
}

// LRU of vectors keyed by model + input type + text hash, so re-running a match is free.
const cache = new Map();
const CACHE_MAX = 2000;
const keyOf = (model, inputType, text) => crypto.createHash('sha256').update(`${model}\u0000${inputType}\u0000${text}`).digest('hex');

// Embeds texts with caching and batching. inputType: 'query' | 'document'.
async function embedTexts(texts, inputType) {
  const p = getEmbeddingProvider();
  if (!p) throw new EmbeddingError('EMBEDDINGS_NOT_CONFIGURED', 'Embeddings are not configured');
  const out = new Array(texts.length);
  const missing = [];
  texts.forEach((t, i) => {
    const k = keyOf(p.model, inputType, t);
    if (cache.has(k)) { const v = cache.get(k); cache.delete(k); cache.set(k, v); out[i] = v; } else missing.push(i);
  });
  for (let start = 0; start < missing.length; start += MAX_BATCH) {
    const idx = missing.slice(start, start + MAX_BATCH);
    const vectors = await p.embed(idx.map((i) => texts[i]), inputType);
    idx.forEach((i, j) => {
      out[i] = vectors[j];
      cache.set(keyOf(p.model, inputType, texts[i]), vectors[j]);
      if (cache.size > CACHE_MAX) cache.delete(cache.keys().next().value);
    });
  }
  return out;
}

function cosine(a, b) {
  let dot = 0; let na = 0; let nb = 0;
  for (let i = 0; i < a.length; i++) { dot += a[i] * b[i]; na += a[i] * a[i]; nb += b[i] * b[i]; }
  return na && nb ? dot / (Math.sqrt(na) * Math.sqrt(nb)) : 0;
}

module.exports = { embedTexts, cosine, getEmbeddingProvider, setEmbeddingProvider, embeddingStatus, EmbeddingError };
