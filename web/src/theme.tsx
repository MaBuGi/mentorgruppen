import { useEffect, useState } from 'react';

// Lyst eller mørkt tema. Mørkt (Tokyo Night) er standard; lyst er hvidt med TalentCamp-petrol (<html class="light">).
// Valget gemmes i localStorage (samme nøgle som før, så elevernes valg bevares), og index.html sætter klassen før
// første tegning, så siden ikke blinker. Farverne ligger i styles.css (:root.light).
export type Theme = 'light' | 'dark';
const KEY = 'traeningsgym-theme';
const listeners = new Set<(t: Theme) => void>();

export function getTheme(): Theme {
  return document.documentElement.classList.contains('light') ? 'light' : 'dark';
}

export function setTheme(t: Theme) {
  document.documentElement.classList.toggle('light', t === 'light');
  try { localStorage.setItem(KEY, t); } catch { /* privat vindue */ }
  listeners.forEach((cb) => cb(t));
}

export function useTheme(): Theme {
  const [t, setT] = useState(getTheme);
  useEffect(() => {
    listeners.add(setT);
    return () => { listeners.delete(setT); };
  }, []);
  return t;
}

// Værdien af en farvevariabel i det aktuelle tema (til SVG-attributter, som ikke kan bruge var()).
export function cssColor(name: string): string {
  return getComputedStyle(document.documentElement).getPropertyValue(name).trim();
}

export function ThemeToggle() {
  const t = useTheme();
  const next: Theme = t === 'dark' ? 'light' : 'dark';
  const label = next === 'light' ? 'Skift til lyst tema' : 'Skift til mørkt tema';
  return (
    <button type="button" onClick={() => setTheme(next)} title={label} aria-label={label}
      className="rounded-md p-1.5 text-slate-600 transition hover:bg-slate-100 hover:text-fg">
      {t === 'dark' ? (
        <svg viewBox="0 0 24 24" className="h-5 w-5" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round">
          <circle cx="12" cy="12" r="4" />
          <path d="M12 2v2M12 20v2M4.9 4.9l1.4 1.4M17.7 17.7l1.4 1.4M2 12h2M20 12h2M4.9 19.1l1.4-1.4M17.7 6.3l1.4-1.4" />
        </svg>
      ) : (
        <svg viewBox="0 0 24 24" className="h-5 w-5" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
          <path d="M21 12.8A9 9 0 1 1 11.2 3a7 7 0 0 0 9.8 9.8z" />
        </svg>
      )}
    </button>
  );
}
