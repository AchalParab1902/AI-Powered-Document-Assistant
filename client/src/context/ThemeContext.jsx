import { createContext, useCallback, useContext, useEffect, useMemo, useState } from 'react';

const KEY = 'docAssistant.theme'; // also read by public/theme.js
const OPTIONS = ['light', 'dark', 'system'];
const darkQuery = window.matchMedia('(prefers-color-scheme: dark)');

const ThemeContext = createContext(null);

function readSaved() {
  try {
    const saved = localStorage.getItem(KEY);
    return OPTIONS.includes(saved) ? saved : 'system';
  } catch {
    return 'system';
  }
}

// choice: 'light' | 'dark' | 'system'. isDark: what is shown now.
export function ThemeProvider({ children }) {
  const [choice, setChoice] = useState(readSaved);
  const [deviceDark, setDeviceDark] = useState(darkQuery.matches);

  useEffect(() => {
    const onChange = (e) => setDeviceDark(e.matches);
    darkQuery.addEventListener('change', onChange);
    return () => darkQuery.removeEventListener('change', onChange);
  }, []);

  const isDark = choice === 'system' ? deviceDark : choice === 'dark';
  useEffect(() => {
    document.documentElement.dataset.theme = isDark ? 'dark' : 'light';
  }, [isDark]);

  const setTheme = useCallback((next) => {
    setChoice(next);
    try {
      localStorage.setItem(KEY, next);
    } catch {
      // Storage is blocked: the choice lasts until the page is closed.
    }
  }, []);

  const value = useMemo(() => ({ choice, isDark, setTheme }), [choice, isDark, setTheme]);
  return <ThemeContext.Provider value={value}>{children}</ThemeContext.Provider>;
}

export function useTheme() {
  const context = useContext(ThemeContext);
  if (!context) throw new Error('useTheme must be used inside <ThemeProvider>');
  return context;
}
