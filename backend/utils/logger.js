// Minimal structured logger. Never pass passwords, tokens, resume content or API keys here.
const levels = { error: 0, warn: 1, info: 2, debug: 3 };
const current = levels[process.env.LOG_LEVEL] ?? (process.env.NODE_ENV === 'test' ? -1 : 2);

function log(level, msg, meta) {
  if (levels[level] > current) return;
  const line = { t: new Date().toISOString(), level, msg, ...(meta || {}) };
  (level === 'error' ? console.error : console.log)(JSON.stringify(line));
}

module.exports = {
  error: (m, meta) => log('error', m, meta),
  warn: (m, meta) => log('warn', m, meta),
  info: (m, meta) => log('info', m, meta),
  debug: (m, meta) => log('debug', m, meta),
};
