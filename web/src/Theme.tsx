import { useState } from 'react';

// Lyst/mørkt tema. Mørkt (Tokyo Night) er standard; valget gemmes i localStorage, og index.html sætter
// klassen før første tegning. Farverne ligger i styles.css (:root.light).
const KEY = 'traeningsgym-theme';

export default function ThemeToggle() {
  const [light, setLight] = useState(() => document.documentElement.classList.contains('light'));
  const toggle = () => {
    const next = !light;
    document.documentElement.classList.toggle('light', next);
    try { localStorage.setItem(KEY, next ? 'light' : 'dark'); } catch { /* privat tilstand */ }
    setLight(next);
  };
  const label = light ? 'Skift til mørkt tema' : 'Skift til lyst tema';
  return (
    <button type="button" onClick={toggle} title={label} aria-label={label}
      className="rounded-md p-1.5 text-slate-600 hover:bg-slate-100 hover:text-fg">
      {light ? (
        <svg viewBox="0 0 24 24" className="h-5 w-5" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
          <path d="M21 12.8A9 9 0 1 1 11.2 3a7 7 0 0 0 9.8 9.8z" />
        </svg>
      ) : (
        <svg viewBox="0 0 24 24" className="h-5 w-5" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round">
          <circle cx="12" cy="12" r="4" />
          <path d="M12 2v2M12 20v2M4.9 4.9l1.4 1.4M17.7 17.7l1.4 1.4M2 12h2M20 12h2M4.9 19.1l1.4-1.4M17.7 6.3l1.4-1.4" />
        </svg>
      )}
    </button>
  );
}
