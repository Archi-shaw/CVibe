import React, { useEffect, useState } from 'react';
import { ThemeContext } from './themeContext';

const read = () => {
  try { return localStorage.getItem('cvibe:theme'); } catch { return null; }
};

export function ThemeProvider({ children }) {
  const [theme, setTheme] = useState(() => read() || (window.matchMedia?.('(prefers-color-scheme: dark)').matches ? 'dark' : 'light'));
  useEffect(() => {
    document.documentElement.classList.toggle('dark', theme === 'dark');
    try { localStorage.setItem('cvibe:theme', theme); } catch { /* storage unavailable */ }
  }, [theme]);
  return <ThemeContext.Provider value={{ theme, setTheme, toggle: () => setTheme((t) => (t === 'dark' ? 'light' : 'dark')) }}>{children}</ThemeContext.Provider>;
}
