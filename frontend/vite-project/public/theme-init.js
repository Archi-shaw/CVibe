// Applies the saved/OS color theme before first paint (external file so a strict CSP can apply).
try {
  var t = localStorage.getItem('cvibe:theme');
  if (t === 'dark' || (!t && window.matchMedia('(prefers-color-scheme: dark)').matches)) document.documentElement.classList.add('dark');
} catch { /* storage unavailable */ }
