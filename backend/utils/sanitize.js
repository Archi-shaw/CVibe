// Helpers for safe output of user-provided values.
const SAFE_URL = /^https?:\/\/[^\s<>"']+$/i;

function safeUrl(u) {
  const v = String(u || '').trim();
  if (!v) return '';
  const withProto = /^[a-z][a-z0-9+.-]*:/i.test(v) ? v : `https://${v}`;
  return SAFE_URL.test(withProto) ? withProto : '';
}

const escapeRegex = (s) => String(s).replace(/[.*+?^${}()|[\]\\]/g, '\\$&');

module.exports = { safeUrl, escapeRegex };
