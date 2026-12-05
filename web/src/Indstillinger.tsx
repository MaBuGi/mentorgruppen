import { useEffect, useRef, useState } from 'react';
import { Card } from './App';
import { klik, rigtig, saetLyd, useLyd } from './koncepter/lyd';
import { setTheme, useTheme } from './theme';

// Menuen øverst til højre (tre streger, som hos Brilliant): Indstillinger og Log ud.
export function Menu({ name, onPassword, onSignOut }: { name: string; onPassword: () => void; onSignOut: () => void }) {
  const [open, setOpen] = useState(false);
  const box = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (!open) return;
    const ud = (e: MouseEvent) => { if (!box.current?.contains(e.target as Node)) setOpen(false); };
    const key = (e: KeyboardEvent) => { if (e.key === 'Escape') setOpen(false); };
    const luk = () => setOpen(false);
    addEventListener('mousedown', ud);
    addEventListener('keydown', key);
    addEventListener('hashchange', luk);
    return () => { removeEventListener('mousedown', ud); removeEventListener('keydown', key); removeEventListener('hashchange', luk); };
  }, [open]);
  const punkt = 'flex w-full items-center gap-3 rounded-lg px-3 py-2 text-left text-sm font-medium hover:bg-slate-100';
  return (
    <div ref={box} className="relative">
      <button onClick={() => setOpen(!open)} aria-expanded={open} aria-haspopup="menu" aria-label="Menu" title="Menu"
        className={'flex h-9 w-9 items-center justify-center rounded-lg transition hover:bg-slate-100 ' + (open ? 'bg-slate-100' : '')}>
        <svg viewBox="0 0 24 24" className="h-6 w-6" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" aria-hidden="true">
          <path d="M4 7h16M4 12h16M4 17h16" />
        </svg>
      </button>
      {open && (
        <div role="menu" className="pop absolute right-0 top-11 z-40 w-56 rounded-xl border border-slate-200 bg-white p-1.5 shadow-2xl">
          <div className="truncate px-3 pb-2 pt-1.5 text-xs text-slate-500">Logget ind som <b className="text-fg">{name}</b></div>
          <a role="menuitem" href="#indstillinger" onClick={() => setOpen(false)} className={punkt}>
            <svg viewBox="0 0 24 24" className="h-5 w-5" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
              <circle cx="12" cy="12" r="3" />
              <path d="M19.4 15a1.7 1.7 0 0 0 .3 1.8l.1.1a2 2 0 1 1-2.8 2.8l-.1-.1a1.7 1.7 0 0 0-1.8-.3 1.7 1.7 0 0 0-1 1.5V21a2 2 0 1 1-4 0v-.1a1.7 1.7 0 0 0-1.1-1.5 1.7 1.7 0 0 0-1.8.3l-.1.1a2 2 0 1 1-2.8-2.8l.1-.1a1.7 1.7 0 0 0 .3-1.8 1.7 1.7 0 0 0-1.5-1H3a2 2 0 1 1 0-4h.1a1.7 1.7 0 0 0 1.5-1.1 1.7 1.7 0 0 0-.3-1.8l-.1-.1a2 2 0 1 1 2.8-2.8l.1.1a1.7 1.7 0 0 0 1.8.3H9a1.7 1.7 0 0 0 1-1.5V3a2 2 0 1 1 4 0v.1a1.7 1.7 0 0 0 1 1.5 1.7 1.7 0 0 0 1.8-.3l.1-.1a2 2 0 1 1 2.8 2.8l-.1.1a1.7 1.7 0 0 0-.3 1.8V9a1.7 1.7 0 0 0 1.5 1H21a2 2 0 1 1 0 4h-.1a1.7 1.7 0 0 0-1.5 1z" />
            </svg>
            Indstillinger
          </a>
          <button role="menuitem" onClick={() => { setOpen(false); onPassword(); }} className={punkt}>
            <svg viewBox="0 0 24 24" className="h-5 w-5" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
              <rect x="4" y="11" width="16" height="10" rx="2" /><path d="M8 11V7a4 4 0 0 1 8 0v4" />
            </svg>
            Adgangskode
          </button>
          <div className="my-1 border-t border-slate-200" />
          <button role="menuitem" onClick={() => { setOpen(false); onSignOut(); }} className={punkt + ' text-slate-600'}>
            <svg viewBox="0 0 24 24" className="h-5 w-5" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
              <path d="M9 21H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h4M16 17l5-5-5-5M21 12H9" />
            </svg>
            Log ud
          </button>
        </div>
      )}
    </div>
  );
}

// Indstillinger: lyd til/fra (gemmes i browseren) og lyst/mørkt tema.
export default function Indstillinger() {
  const lyd = useLyd();
  const tema = useTheme();
  return (
    <div className="mx-auto max-w-2xl space-y-5">
      <h1 className="text-2xl font-bold">Indstillinger</h1>
      <Card>
        <Raekke titel="Lyd" tekst="Små lyde, når du svarer rigtigt, indsender en løsning eller klarer et koncept.">
          <Kontakt on={lyd} label="Lyd" onChange={(v) => { saetLyd(v); if (v) klik(); }} />
        </Raekke>
        {lyd && (
          <button onClick={() => rigtig()} className="mt-3 rounded-lg px-3 py-1.5 text-sm font-semibold ring-1 ring-slate-300 hover:bg-slate-50">
            ▶ Afspil prøvelyd
          </button>
        )}
      </Card>
      <Card>
        <Raekke titel="Tema" tekst="Mørkt (Tokyo Night) eller lyst (Tokyo Night Day).">
          <div className="inline-flex rounded-lg bg-slate-100 p-1 text-sm">
            {(['dark', 'light'] as const).map((t) => (
              <button key={t} onClick={() => setTheme(t)} aria-pressed={tema === t}
                className={'rounded-md px-3 py-1.5 font-semibold transition ' + (tema === t ? 'bg-white shadow' : 'text-slate-600 hover:text-fg')}>
                {t === 'dark' ? 'Mørkt' : 'Lyst'}
              </button>
            ))}
          </div>
        </Raekke>
      </Card>
      <p className="text-xs text-slate-500">Indstillingerne gemmes i denne browser.</p>
    </div>
  );
}

function Raekke({ titel, tekst, children }: { titel: string; tekst: string; children: React.ReactNode }) {
  return (
    <div className="flex items-center justify-between gap-4">
      <div>
        <div className="font-semibold">{titel}</div>
        <div className="text-sm text-slate-600">{tekst}</div>
      </div>
      {children}
    </div>
  );
}

function Kontakt({ on, label, onChange }: { on: boolean; label: string; onChange: (v: boolean) => void }) {
  return (
    <button role="switch" aria-checked={on} aria-label={label} onClick={() => onChange(!on)}
      className={'relative h-8 w-14 shrink-0 rounded-full transition-colors ' + (on ? 'bg-tc' : 'bg-slate-300')}>
      <span className={'absolute top-1 h-6 w-6 rounded-full bg-[#ffffff] shadow transition-all ' + (on ? 'left-7' : 'left-1')} />
    </button>
  );
}
