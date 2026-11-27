export const validateEmail = (email) => /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email);

// Human-readable message from an API error envelope ({ error: { message, details } }).
export function getErrorMessage(error, fallback = 'Something went wrong. Please try again.') {
  if (error?.code === 'ECONNABORTED') return 'The request timed out. Please try again.';
  if (!error?.response) return error?.message === 'Network Error' ? 'Cannot reach the server. Check your connection.' : fallback;
  const e = error.response.data?.error;
  if (!e) return fallback;
  if (e.details?.length && e.code === 'BAD_REQUEST') return `${e.message}: ${e.details.map((d) => d.message).join('; ')}`;
  return e.message || fallback;
}

export const errorCode = (error) => error?.response?.data?.error?.code;

const rtf = typeof Intl !== 'undefined' ? new Intl.RelativeTimeFormat('en', { numeric: 'auto' }) : null;
export function timeAgo(date) {
  if (!date) return '';
  const diff = (new Date(date).getTime() - Date.now()) / 1000;
  const units = [['year', 31536000], ['month', 2592000], ['week', 604800], ['day', 86400], ['hour', 3600], ['minute', 60]];
  for (const [u, s] of units) if (Math.abs(diff) >= s) return rtf.format(Math.round(diff / s), u);
  return 'just now';
}

export const formatDate = (d, opts = { month: 'short', day: 'numeric', year: 'numeric' }) => (d ? new Date(d).toLocaleDateString(undefined, opts) : '');
export const formatDateTime = (d) => (d ? new Date(d).toLocaleString(undefined, { month: 'short', day: 'numeric', hour: 'numeric', minute: '2-digit' }) : '');

// For <input type="datetime-local"> / <input type="date">
export const toLocalInput = (d, withTime = true) => {
  if (!d) return '';
  const x = new Date(d);
  const pad = (n) => String(n).padStart(2, '0');
  const date = `${x.getFullYear()}-${pad(x.getMonth() + 1)}-${pad(x.getDate())}`;
  return withTime ? `${date}T${pad(x.getHours())}:${pad(x.getMinutes())}` : date;
};

export const scoreTone = (s) => (s == null ? 'muted' : s >= 80 ? 'good' : s >= 60 ? 'ok' : s >= 40 ? 'warn' : 'bad');

export function downloadText(filename, text, type = 'text/plain') {
  const url = URL.createObjectURL(new Blob([text], { type }));
  const a = document.createElement('a');
  a.href = url; a.download = filename; a.click();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

export const copyToClipboard = async (text) => {
  await navigator.clipboard.writeText(text);
};

export const safeHref = (u) => {
  const v = String(u || '').trim();
  if (!v) return '';
  const full = /^[a-z][a-z0-9+.-]*:/i.test(v) ? v : `https://${v}`;
  return /^https?:\/\//i.test(full) ? full : '';
};

// Where a signed-in user lands: the page they were sent away from, else their role's home. Login,
// Signup and GuestRoute all use this, so they agree no matter which navigation runs first.
export function postAuthPath(user, from) {
  if (from && from.startsWith('/') && !from.startsWith('//')) return from;
  return user?.role === 'recruiter' ? '/recruiter' : '/dashboard';
}
