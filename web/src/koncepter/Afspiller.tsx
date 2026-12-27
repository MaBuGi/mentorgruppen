import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { useObjektUrl } from './objektUrl';
import { musik as findMusik, musikFil } from './musik';

// Afspilleren til Koncepter-videoerne: egen betjening, så Undertekster og Musik kan slås til og fra, også i fuld skærm.
// Musikken er en selvstændig lydfil, der kører i ring og følger videoen (pause, spoling); videoen selv er uden musik.
// Begge valg huskes i browseren.
const huskKey = (k: string) => `mentorgruppen-video-${k}`;
function useHusket(k: string, start = false): [boolean, (v: boolean) => void] {
  const [v, setV] = useState<boolean | null>(() => { try { const g = localStorage.getItem(huskKey(k)); return g === null ? null : g === 'til'; } catch { return null; } });
  return [v ?? start, (ny) => { setV(ny); try { localStorage.setItem(huskKey(k), ny ? 'til' : 'fra'); } catch { /* privat vindue */ } }];
}
export const tid = (s: number) => `${Math.floor(s / 60)}:${String(Math.floor(s % 60)).padStart(2, '0')}`;
const FARTER = [1, 1.25, 1.5, 1.75, 2, 0.75];
type IosVideo = HTMLVideoElement & { webkitEnterFullscreen?: () => void };

export default function Afspiller({ src, poster, vtt, musik, varighed, titel, onSlut, onTid, videoRef, autostart }: {
  src: string; poster?: string | null; vtt: string | null; musik: string | null; varighed: number; titel: string; onSlut?: () => void;
  onTid?: (v: HTMLVideoElement) => void; // hver gang tiden rykker sig
  videoRef?: React.MutableRefObject<HTMLVideoElement | null>;
  autostart?: boolean; // man har lige klikket på videoen: spil med det samme
}) {
  const kasse = useRef<HTMLDivElement>(null);
  const video = useRef<HTMLVideoElement | null>(null);
  const lyd = useRef<HTMLAudioElement>(null);
  const [spiller, setSpiller] = useState(false);
  const [startet, setStartet] = useState(false);
  const [venter, setVenter] = useState(false);
  const [nu, setNu] = useState(0);
  const [laengde, setLaengde] = useState(varighed);
  const [hentet, setHentet] = useState(0);
  const [styrke, setStyrke] = useState(1);
  const [fart, setFart] = useState(1);
  const [fuld, setFuld] = useState(false);
  const [rolig, setRolig] = useState(false); // ingen mus i et par sekunder: betjeningen gemmer sig
  const [undertekst, setUndertekst] = useState('');
  const [tekstTil, setTekstTil] = useHusket('undertekster');
  const [musikTil, setMusikTil] = useHusket('musik', !!findMusik(musik)?.fraStart);
  const nummer = findMusik(musik);

  // Underteksterne som en fil i browseren. "hidden": browseren holder styr på tiderne, og vi tegner dem selv over betjeningen.
  const vttUrl = useObjektUrl(useMemo(() => (vtt ? new Blob([vtt], { type: 'text/vtt' }) : null), [vtt]));
  useEffect(() => {
    const t = video.current?.textTracks[0];
    if (!t || !vttUrl) return;
    t.mode = 'hidden';
    const skift = () => setUndertekst([...(t.activeCues ?? [])].map((c) => (c as VTTCue).text).join('\n'));
    t.addEventListener('cuechange', skift);
    return () => t.removeEventListener('cuechange', skift);
  }, [vttUrl]);

  // Musikken følger videoen.
  useEffect(() => {
    const a = lyd.current, v = video.current;
    if (!a || !v) return;
    if (!musikTil || !spiller || venter) { a.pause(); return; }
    if (a.duration) a.currentTime = v.currentTime % a.duration;
    a.play().catch(() => {});
  }, [musikTil, spiller, venter, musik]);
  useEffect(() => { if (lyd.current) lyd.current.volume = styrke; if (video.current) video.current.volume = styrke; }, [styrke, musik]);
  useEffect(() => { if (video.current) video.current.playbackRate = fart; }, [fart]);

  const skift = useCallback(() => {
    const v = video.current!;
    if (!v.paused) { v.pause(); return; }
    setStartet(true);
    v.play().catch(() => {});
  }, []);
  // Siger browseren nej (fx en iPhone på strømbesparelse), står den store afspilknap der stadig.
  useEffect(() => { if (autostart) video.current!.play().catch(() => {}); }, [autostart, src]);
  const spolTil = useCallback((t: number) => {
    const v = video.current!;
    v.currentTime = Math.max(0, Math.min(v.duration || laengde, t));
    setNu(v.currentTime);
  }, [laengde]);
  const skaerm = useCallback(() => {
    const v = video.current as IosVideo;
    if (document.fullscreenElement) void document.exitFullscreen();
    else if (kasse.current?.requestFullscreen) void kasse.current.requestFullscreen().catch(() => {});
    else if (v.webkitEnterFullscreen) v.webkitEnterFullscreen(); // iPhone: kun Apples egen afspiller kan fylde skærmen
  }, []);
  useEffect(() => {
    const f = () => setFuld(document.fullscreenElement === kasse.current);
    document.addEventListener('fullscreenchange', f);
    return () => document.removeEventListener('fullscreenchange', f);
  }, []);
  // I Apples afspiller skal browseren selv vise underteksterne.
  const tekstRef = useRef(tekstTil);
  tekstRef.current = tekstTil;
  useEffect(() => {
    const v = video.current!;
    const ind = () => { const t = v.textTracks[0]; if (t) t.mode = tekstRef.current ? 'showing' : 'hidden'; };
    const ud = () => { const t = v.textTracks[0]; if (t) t.mode = 'hidden'; };
    v.addEventListener('webkitbeginfullscreen', ind);
    v.addEventListener('webkitendfullscreen', ud);
    return () => { v.removeEventListener('webkitbeginfullscreen', ind); v.removeEventListener('webkitendfullscreen', ud); };
  }, []);

  // Taster, når man ikke er ved at skrive (kommentarfeltet) eller står på en knap (mellemrum trykker på knappen).
  useEffect(() => {
    const tast = (e: KeyboardEvent) => {
      const el = e.target as HTMLElement;
      if (e.ctrlKey || e.metaKey || e.altKey || el.closest('input:not([type=range]), textarea, select, [contenteditable]')) return;
      const k = e.key.toLowerCase();
      if (k === ' ') { if (el.closest('button, a')) return; skift(); }
      else if (k === 'arrowleft') spolTil(video.current!.currentTime - 5);
      else if (k === 'arrowright') spolTil(video.current!.currentTime + 5);
      else if (k === 'c' && vtt) setTekstTil(!tekstTil);
      else if (k === 'm' && nummer) setMusikTil(!musikTil);
      else if (k === 'f') skaerm();
      else return;
      e.preventDefault();
      vaagn();
    };
    addEventListener('keydown', tast);
    return () => removeEventListener('keydown', tast);
  });

  const ur = useRef(0);
  const vaagn = () => {
    setRolig(false);
    clearTimeout(ur.current);
    ur.current = window.setTimeout(() => setRolig(true), 2600);
  };
  useEffect(() => () => clearTimeout(ur.current), []);
  const skjul = rolig && spiller;

  return (
    <div>
      <div ref={kasse} onPointerMove={vaagn} onPointerDown={vaagn} onFocus={vaagn} onPointerLeave={() => setRolig(true)}
        className={'afspiller group relative overflow-hidden bg-[#1a1b26] text-[#e0e6ff] ' + (fuld ? 'flex h-full items-center' : 'afspiller-kant rounded-2xl') + (skjul ? ' cursor-none' : '')}>
        <video ref={(el) => { video.current = el; if (videoRef) videoRef.current = el; }} src={src} poster={poster ?? undefined} playsInline preload="metadata" aria-label={titel}
          className="aspect-video w-full" onClick={skift} onContextMenu={(e) => e.preventDefault()} disablePictureInPicture
          onPlay={() => { setSpiller(true); setStartet(true); vaagn(); }} onPause={() => setSpiller(false)}
          onWaiting={() => setVenter(true)} onPlaying={() => setVenter(false)} onCanPlay={() => setVenter(false)}
          onSeeked={() => { const a = lyd.current; if (a?.duration) a.currentTime = video.current!.currentTime % a.duration; }}
          onLoadedMetadata={(e) => { if (Number.isFinite(e.currentTarget.duration)) setLaengde(e.currentTarget.duration); }}
          onTimeUpdate={(e) => { setNu(e.currentTarget.currentTime); onTid?.(e.currentTarget); }}
          onProgress={(e) => { const b = e.currentTarget.buffered; if (b.length) setHentet(b.end(b.length - 1)); }}
          onEnded={() => onSlut?.()}>
          {vttUrl && <track key={vttUrl} kind="subtitles" src={vttUrl} srcLang="da" label="Dansk" default />}
        </video>
        {nummer && <audio ref={lyd} src={musikFil(nummer)} loop preload={musikTil ? 'auto' : 'none'} />}
        {venter && spiller && <div className="pointer-events-none absolute inset-0 grid place-items-center"><div className="h-12 w-12 animate-spin rounded-full border-4 border-white/20 border-t-[#e0e6ff]" /></div>}

        {!startet && (
          <button onClick={skift} aria-label={`Afspil ${titel}`} className="absolute inset-0 grid place-items-center bg-black/25 transition hover:bg-black/10">
            <span className="bliv-puls grid h-20 w-20 place-items-center rounded-full text-on-f shadow-xl transition group-hover:scale-105" style={{ background: 'var(--farve)', ['--puls' as string]: 'var(--farve)' }}>
              <svg viewBox="0 0 24 24" className="ml-1 h-9 w-9" fill="currentColor" aria-hidden="true"><path d="M7 4l13 8-13 8z" /></svg>
            </span>
          </button>
        )}

        {tekstTil && undertekst && (
          <div className={'pointer-events-none absolute inset-x-0 flex justify-center px-4 transition-all duration-200 ' + (skjul ? 'bottom-[4%]' : 'bottom-16')}>
            <p className={'max-w-[88%] whitespace-pre-line rounded-lg bg-black/75 px-3 py-1 text-center font-medium leading-snug text-[#ffffff] ' + (fuld ? 'text-3xl' : 'text-sm sm:text-lg')}>{undertekst}</p>
          </div>
        )}

        {startet && (
          <div className={'absolute inset-x-0 bottom-0 bg-gradient-to-t from-black/85 to-transparent px-3 pb-2 pt-8 transition-opacity duration-300 ' + (skjul ? 'pointer-events-none opacity-0' : 'opacity-100')}>
            <input type="range" min={0} max={laengde} step="any" value={Math.min(nu, laengde)} onChange={(e) => spolTil(Number(e.target.value))}
              aria-label="Spol" aria-valuetext={`${tid(nu)} af ${tid(laengde)}`} className="tidslinje w-full"
              style={{ ['--p' as string]: `${(100 * nu) / laengde}%`, ['--h' as string]: `${(100 * hentet) / laengde}%` }} />
            <div className="mt-1 flex items-center gap-1 text-sm sm:gap-2">
              <Knap label={spiller ? 'Pause' : 'Afspil'} onClick={skift}>
                {spiller ? <path d="M7 5v14M17 5v14" strokeWidth="4" /> : <path d="M7 4l13 8-13 8z" fill="currentColor" />}
              </Knap>
              <span className="whitespace-nowrap text-xs tabular-nums sm:text-sm">{tid(nu)} / {tid(laengde)}</span>
              <div className="hidden items-center gap-1 sm:flex">
                <Knap label={styrke ? 'Slå lyden fra' : 'Slå lyden til'} onClick={() => setStyrke(styrke ? 0 : 1)}>
                  <path d="M4 9v6h4l5 4V5L8 9z" />{styrke ? <path d="M16 9a3 3 0 0 1 0 6" /> : <path d="M17 10l4 4M21 10l-4 4" />}
                </Knap>
                <input type="range" min={0} max={1} step={0.05} value={styrke} onChange={(e) => setStyrke(Number(e.target.value))} aria-label="Lydstyrke"
                  className="tidslinje w-16" style={{ ['--p' as string]: `${styrke * 100}%`, ['--h' as string]: '0%' }} />
              </div>
              <div className="ml-auto flex items-center gap-1 sm:gap-2">
                {vtt && <TilFra til={tekstTil} onClick={() => setTekstTil(!tekstTil)} tekst="Undertekster" tast="C"><rect x="3" y="5" width="18" height="14" rx="3" /><path d="M7 12h4M7 15.5h7M14 12h3" /></TilFra>}
                {nummer && <TilFra til={musikTil} onClick={() => setMusikTil(!musikTil)} tekst="Musik" tast="M"><path d="M9 18V5l11-2v13" /><circle cx="6" cy="18" r="3" /><circle cx="17" cy="16" r="3" /></TilFra>}
                <button onClick={() => setFart(FARTER[(FARTER.indexOf(fart) + 1) % FARTER.length])} aria-label={`Hastighed ${fart}`} title="Hastighed"
                  className="rounded-md px-1.5 py-1 text-xs font-bold tabular-nums hover:bg-[#ffffff]/15">{String(fart).replace('.', ',')}×</button>
                <Knap label={fuld ? 'Luk fuld skærm (F)' : 'Fuld skærm (F)'} onClick={skaerm}>
                  {fuld ? <path d="M9 4v5H4M15 4v5h5M9 20v-5H4M15 20v-5h5" /> : <path d="M4 9V4h5M20 9V4h-5M4 15v5h5M20 15v5h-5" />}
                </Knap>
              </div>
            </div>
          </div>
        )}
      </div>
      {nummer && (
        <p className="mt-2 text-xs text-slate-500">
          Musik: <a className="underline" href={nummer.side} target="_blank" rel="noreferrer">'{nummer.titel}' by {nummer.af}</a> – released under{' '}
          <a className="underline" href={nummer.licens.side} target="_blank" rel="noreferrer">{nummer.licens.navn}</a> (lydstyrken er ændret)
        </p>
      )}
    </div>
  );
}

const Tegn = ({ children }: { children: React.ReactNode }) => (
  <svg viewBox="0 0 24 24" className="h-5 w-5" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">{children}</svg>
);
function Knap({ label, onClick, children }: { label: string; onClick: () => void; children: React.ReactNode }) {
  return <button onClick={onClick} aria-label={label} title={label} className="rounded-md p-1.5 hover:bg-[#ffffff]/15"><Tegn>{children}</Tegn></button>;
}
function TilFra({ til, onClick, tekst, tast, children }: { til: boolean; onClick: () => void; tekst: string; tast: string; children: React.ReactNode }) {
  return (
    <button onClick={onClick} role="switch" aria-checked={til} aria-label={tekst} title={`${tekst}: ${til ? 'til' : 'fra'} (${tast})`}
      className={'flex items-center gap-1.5 rounded-full px-2 py-1 text-xs font-bold ring-1 transition ' + (til ? 'text-on-f ring-transparent' : 'ring-[#ffffff]/35 hover:bg-[#ffffff]/15')}
      style={til ? { background: 'var(--farve)' } : undefined}>
      <Tegn>{children}</Tegn><span className="hidden sm:inline">{tekst}</span>
    </button>
  );
}
