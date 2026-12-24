import { useEffect, useRef, useState } from 'react';
import { brugtFoer, hentModel, Mikrofon } from './mikrofon';
import { paent } from './ordbog';
import { Session, type Braet, type Svar } from './session';

// Bjælken under tegnebrættet: skriv en sætning (alle), eller tryk på mikrofonen og tal (mentorer). Ordene står i feltet,
// mens man taler, og brættet følger med for hvert ord.
type Lytter = 'fra' | 'starter' | 'lytter';

export default function TaleBjaelke({ braet, mikrofon }: { braet: Braet; mikrofon: boolean }) {
  const nyeste = useRef(braet);
  nyeste.current = braet;
  // Sessionen lever hele tiden og kalder altid det nyeste bræt.
  const [session] = useState(() => new Session({
    get scene() { return nyeste.current.scene; },
    egne: () => nyeste.current.egne(), saet: (...a) => nyeste.current.saet(...a), annuller: (g) => nyeste.current.annuller(g),
    fortryd: () => nyeste.current.fortryd(), gendan: () => nyeste.current.gendan(), ryd: () => nyeste.current.ryd(), afspil: () => nyeste.current.afspil(),
  }));
  const [tekst, setTekst] = useState('');
  const [hoert, setHoert] = useState('');
  const [svar, setSvar] = useState<Svar | null>(null);
  const [lytter, setLytter] = useState<Lytter>('fra');
  const [hentet, setHentet] = useState<number | null>(null);
  const [fejl, setFejl] = useState<string | null>(null);
  const knap = useRef<HTMLButtonElement>(null);
  const felt = useRef<HTMLInputElement>(null);
  const mik = useRef<Mikrofon | null>(null);
  const forrige = useRef<string[]>([]);
  const nr = useRef(-1);
  const debug = useRef(false);

  const navne = () => [...nyeste.current.scene.ops, ...nyeste.current.egne()].flatMap((o) => (o.t === 'pt' && o.navn && !o.skjult ? [o.navn] : []));
  const slukMik = () => { mik.current?.stop(); setLytter('fra'); setHoert(''); setHentet(null); };
  const taend = () => {
    setFejl(null); setSvar(null); setLytter('starter');
    mik.current ??= new Mikrofon({
      hent: (a) => setHentet(a),
      delvis: (t) => { setSvar(session.delvis(t, true)); setHoert(t); },
      slut: (t) => {
        const s = session.slut(t, true);
        setHoert(t); setSvar(s);
        mik.current?.saetNavne(navne());
        if (s.stop) slukMik();
      },
      niveau: (n) => knap.current?.style.setProperty('--niveau', n.toFixed(2)),
      fejl: (b) => { setFejl(b); setLytter('fra'); setHentet(null); },
    });
    const m = mik.current;
    void m.start(navne()).then(() => { setHentet(null); setLytter((l) => (l === 'starter' ? 'lytter' : l)); });
  };

  useEffect(() => {
    try { debug.current = localStorage.getItem('tale:debug') === '1'; } catch { /* privat */ }
    // Har man brugt mikrofonen før, gøres modellen klar med det samme, så første klik virker uden ventetid.
    const id = mikrofon && brugtFoer() ? window.setTimeout(() => { hentModel().catch(() => {}); }, 300) : undefined;
    return () => { clearTimeout(id); mik.current?.stop(); };
  }, [mikrofon]);
  useEffect(() => {
    if (lytter === 'fra') return;
    const skjult = () => { if (document.hidden) slukMik(); };
    document.addEventListener('visibilitychange', skjult);
    return () => document.removeEventListener('visibilitychange', skjult);
  }, [lytter]);

  const send = () => {
    const t = tekst.trim();
    if (!t) return;
    const s = session.slut(t);
    setSvar(s); setFejl(null);
    if (forrige.current[0] !== t) forrige.current.unshift(t);
    nr.current = -1;
    if (s.status === 'tegnet' && !s.besked) setTekst('');
    else felt.current?.select(); // ret den, eller skriv bare den næste
    if (s.stop) slukMik();
  };
  const bladr = (d: number) => {
    const n = Math.max(-1, Math.min(forrige.current.length - 1, nr.current + d));
    nr.current = n; setTekst(n < 0 ? '' : forrige.current[n]);
  };

  const taler = lytter === 'lytter';
  const besked = fejl ?? svar?.besked;
  return (
    <div className="mt-2 flex items-center gap-2.5">
      {mikrofon && (
        <button ref={knap} type="button" className={'tale-mik' + (taler ? ' lytter' : '')} aria-pressed={lytter !== 'fra'}
          aria-label={lytter === 'fra' ? 'Tal til tegnebrættet' : 'Stop mikrofonen'} title={lytter === 'fra' ? 'Tal til tegnebrættet (engelsk). Lyden bliver på din computer.' : 'Stop mikrofonen'}
          onClick={() => (lytter === 'fra' ? taend() : slukMik())}>
          <svg viewBox="0 0 24 24" className={'h-4.5 w-4.5' + (lytter === 'starter' ? ' animate-pulse' : '')} fill="none" stroke="currentColor" strokeWidth={2} strokeLinecap="round" strokeLinejoin="round">
            <rect x="9" y="3" width="6" height="11" rx="3" /><path d="M5.5 11.5a6.5 6.5 0 0 0 13 0M12 18v3" />
          </svg>
        </button>
      )}
      <div className="min-w-0 flex-1">
        {lytter === 'fra' ? (
          <input ref={felt} value={tekst} onChange={(e) => { setTekst(e.target.value); setSvar(null); }} aria-label="Skriv, hvad der skal tegnes (engelsk)" autoComplete="off" spellCheck={false}
            placeholder={'Skriv, hvad der skal tegnes, fx “let ABC be a triangle”'}
            onKeyDown={(e) => { if (e.key === 'Enter') { e.preventDefault(); send(); } else if (e.key === 'ArrowUp') { e.preventDefault(); bladr(1); } else if (e.key === 'ArrowDown') { e.preventDefault(); bladr(-1); } }}
            className="h-8.5 w-full rounded-lg border border-slate-300 bg-transparent px-3 text-sm text-fg outline-none focus:border-tc" />
        ) : (
          <div className="flex h-8.5 items-center overflow-hidden rounded-lg border border-slate-200 px-3 text-sm" aria-live="polite">
            <span className={'truncate ' + (hoert && svar?.status === 'tegnet' ? 'font-semibold text-fg' : 'text-slate-500')}>
              {lytter === 'starter' ? (hentet !== null ? `Henter talemodellen (kun første gang) … ${Math.round(hentet * 100)} %` : 'Gør klar …') : hoert ? paent(hoert) : 'Lytter: sig fx “let ABC be a triangle”'}
            </span>
          </div>
        )}
      </div>
      {(besked || (debug.current && svar)) && (
        <span className="max-w-[45%] text-xs" role="status">
          {besked && <span style={{ color: 'var(--geo-roed)' }}>{besked}</span>}
          {debug.current && svar && <span className="ml-1 font-mono text-slate-500">{svar.ms.toFixed(1)} ms</span>}
        </span>
      )}
    </div>
  );
}
