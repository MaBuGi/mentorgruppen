import { Fragment, useCallback, useEffect, useMemo, useRef, useState } from 'react';
import type { Api, KVideo, R2Problem, R2Submission } from '../api';
import MathHtml from '../MathHtml';
import { Spinner } from '../App';
import { R2Video, StatusBadge, SubmissionView, UploadForm, statusOf } from '../Runde2';
import { NIVEAU, feltFarve, feltNavn, koncept, videoKnap, type Koncept, type Laer, type Trin } from './data';
import { SvarFejl, forbered } from './udtryk';
import { IkonHint, IkonKamera, IkonKryds, IkonLaas, IkonLaasOp, IkonLydFra, IkonLydTil, IkonPlay, KONCEPT_IKON } from './icons';
import { fremdrift, type Adgang, type KData } from './state';
import { fanfare, forkert, klik, lydTil, rigtig, saetLyd, sendt, useLyd } from './lyd';
import Forlad from './Forlad';
import { Bar } from './Trae';
import Figur from '../geo/Figur';
import { VideoLoesning, loesVideo } from './Videoer';

// Fokus-tilstand for ét koncept: hele skærmen, kun ✕, fremdriftsbjælken og lyd-knappen øverst.
// #koncept/<id>          start: ikon, titel, "Vis slides"/"Se video" og "Gå direkte til opgaver"
// #koncept/<id>/video    videoen
// #koncept/<id>/opg/<n>  siden med opgave n: alle opgaverne mellem to dele af oplægget står på samme side
// #koncept/<id>/laer/<n> den del af oplægget, der står efter opgave n (…/laer/<n>/<m>: del nr. m, hvis der er flere)

export type FokusSti = { id: string; stage: 'start' | 'video' | 'opg' | 'laer'; n: number; del: number };
// Koncepter, der er delt op eller omdøbt: gamle links går til det nye sted.
const FLYTTET: Record<string, string> = { bevisteknikker: 'direkte-bevis' };
export function parseFokus(hash: string): FokusSti | null {
  const m = /^#?koncept\/([a-z0-9-]+)(?:\/(video|opg|laer)(?:\/(\d+)(?:\/(\d+))?)?)?$/.exec(hash);
  if (m && FLYTTET[m[1]]) return { id: FLYTTET[m[1]], stage: 'start', n: 1, del: 1 };
  if (!m || !koncept(m[1])) return null;
  return { id: m[1], stage: (m[2] as FokusSti['stage']) ?? 'start', n: Math.max(m[2] === 'laer' ? 0 : 1, Number(m[3] ?? 1)), del: Math.max(1, Number(m[4] ?? 1)) };
}

// Siden med opgave n: opgaverne fra+1 … til, dvs. dem mellem to dele af oplægget (forklaringssider eller klip).
// Har konceptet intet oplæg, står opgaverne én ad gangen.
export function sektion(laer: Laer[] | undefined, antal: number, n: number): { fra: number; til: number } {
  if (!laer?.length) return { fra: n - 1, til: n };
  return {
    fra: Math.max(0, ...laer.map((l) => l.efter).filter((e) => e < n)),
    til: Math.min(antal, ...laer.map((l) => l.efter).filter((e) => e >= n)),
  };
}

// App spørger vagten, før hashen skifter væk fra en uløst opgave. true = blokeret (vagten viser "Er du sikker?").
export const vagt: { fn: ((to: string) => boolean) | null } = { fn: null };

export default function Fokus({ api, data, sti, adg }: { api: Api; data: KData; sti: FokusSti; adg: Adgang }) {
  const k = koncept(sti.id)!;
  const farve = feltFarve(k.felt);
  const probs = useMemo(() => data.problems.filter((p) => p.concept === k.id), [data.problems, k.id]);
  const f = fremdrift(data, k.id);
  const paaOpg = sti.stage === 'opg' && probs.length > 0;
  const stiN = Math.min(sti.n, probs.length);
  const [aktiv, setAktiv] = useState(stiN); // den opgave på siden, eleven arbejder med
  const sek = useMemo(() => (paaOpg ? sektion(k.laer, probs.length, stiN) : null), [paaOpg, k.laer, probs.length, stiN]);
  const n = sek ? Math.min(Math.max(aktiv, sek.fra + 1), sek.til) : 0;
  const p = sek ? probs[n - 1] : undefined;
  const loest = (x?: R2Problem) => !!x && !!data.status[x.id]?.solved;
  const [spoerg, setSpoerg] = useState<string | null>(null); // hash, eleven vil hen til
  const [fest, setFest] = useState<'lille' | 'stor' | null>(null);

  const gaa = useCallback((to: string) => { location.hash = to; }, []);
  // Løsningsvideoerne fra Koncepter. Kun én er åben ad gangen, så tasterne (mellemrum, pile) styrer den rigtige.
  const [videoer, setVideoer] = useState<KVideo[]>([]);
  const [aabenVideo, setAabenVideo] = useState<string | null>(null);
  useEffect(() => { api.kVideoer().then(setVideoer).catch(() => {}); }, [api]); // uden videoerne virker opgaverne stadig
  // Delene af oplægget efter opgave e, og vejen hen til en af dem.
  const delene = (e: number) => k.laer?.filter((l) => l.efter === e) ?? [];
  const gaaLaer = (l: Laer) => {
    const i = delene(l.efter).indexOf(l);
    gaa(`koncept/${k.id}/laer/${l.efter}${i > 0 ? `/${i + 1}` : ''}`);
  };
  const laerDele = sti.stage === 'laer' ? delene(sti.n) : [];
  const laerNr = Math.min(sti.del, laerDele.length) - 1;
  const laer = laerDele[laerNr] as Laer | undefined;
  const laerNaeste = laerDele[laerNr + 1] as Laer | undefined;
  // Hen til opgave m på siden (og skrivemærket i svarfeltet, når der er en mus/et tastatur).
  const visOpg = useCallback((m: number, foerste: boolean, blidt: boolean) => {
    setAktiv(m);
    const el = document.getElementById(`opg-${m}`);
    if (foerste) scrollTo(0, 0);
    else el?.scrollIntoView({ behavior: blidt ? 'smooth' : 'auto', block: 'start' });
    if (matchMedia('(pointer: fine)').matches) el?.querySelector<HTMLInputElement>('input[data-svar]')?.focus({ preventScroll: true });
  }, []);
  const forrigeSek = useRef<number | null>(null); // siden, der blev vist sidst: inden for samme side rulles der blidt
  useEffect(() => {
    if (!sek || !data.loaded) { forrigeSek.current = null; scrollTo(0, 0); return; }
    visOpg(stiN, stiN === sek.fra + 1, forrigeSek.current === sek.fra);
    forrigeSek.current = sek.fra;
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [sti.stage, sti.n, sek?.fra, data.loaded, visOpg]);
  const tilOpg = (m: number) => {
    if (sek && m === sti.n) visOpg(m, m === sek.fra + 1, true); // hashen ændrer sig ikke
    else gaa(`koncept/${k.id}/opg/${m}`);
  };
  const foerSiden = sek ? delene(sek.fra) : [];
  const efterSiden = sek ? delene(sek.til) : [];
  const tilbage = !sek ? undefined
    : foerSiden.length ? () => gaaLaer(foerSiden[foerSiden.length - 1])
    : sek.fra > 0 ? () => tilOpg(sek.fra) : undefined;
  const videre = !sek ? undefined
    : efterSiden.length ? () => gaaLaer(efterSiden[0])
    : sek.til < probs.length ? () => tilOpg(sek.til + 1) : undefined;
  const sideLoest = !!sek && probs.slice(sek.fra, sek.til).every((x) => loest(x));
  // Er den aktive opgave løst, går Enter videre til den næste (ikke når man skriver i et felt, står på en knap
  // eller har en dialog åben).
  useEffect(() => {
    if (!sek || !loest(p)) return;
    const key = (e: KeyboardEvent) => {
      if (e.key !== 'Enter' || e.repeat || e.shiftKey || e.ctrlKey || e.altKey || e.metaKey || e.defaultPrevented) return;
      if ((e.target as HTMLElement).closest('textarea, input, select, button, a, [contenteditable="true"]')) return;
      if (document.querySelector('[role="dialog"], [role="alertdialog"]')) return;
      e.preventDefault();
      if (n < sek.til) tilOpg(n + 1); else videre?.();
    };
    addEventListener('keydown', key);
    return () => removeEventListener('keydown', key);
  });
  // Vagten: forlader man en side med uløste opgaver (til noget uden for dette koncept), spørges der først.
  const blokér = useCallback((to: string) => {
    const t = to.replace(/^#/, '');
    // "Åbn i tegnebræt" er en del af at arbejde med opgaven (tilbage-linket fører hertil igen).
    if (sti.stage !== 'opg' || !p || sideLoest || t.startsWith(`koncept/${k.id}`) || t === 'tegn/opgave') return false;
    setSpoerg(t);
    return true;
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [sti.stage, p?.id, sideLoest, k.id]);
  useEffect(() => { vagt.fn = blokér; return () => { vagt.fn = null; }; }, [blokér]);
  const luk = () => { if (!blokér('trae')) gaa('trae'); };
  useEffect(() => {
    const key = (e: KeyboardEvent) => { if (e.key === 'Escape' && !spoerg) luk(); };
    addEventListener('keydown', key);
    return () => removeEventListener('keydown', key);
  });

  // Fejring: når en opgave bliver løst (lille), og når hele konceptet er klaret (stor).
  const foer = useRef<number | null>(null);
  useEffect(() => {
    if (!data.loaded) return;
    if (foer.current !== null && f.loest > foer.current) {
      if (f.total && f.loest === f.total) { fanfare(); setFest('stor'); } else { rigtig(); setFest('lille'); }
    }
    foer.current = f.loest;
  }, [f.loest, f.total, data.loaded]);
  useEffect(() => { if (fest === 'lille') { const t = setTimeout(() => setFest(null), 2200); return () => clearTimeout(t); } }, [fest]);

  const foersteUloeste = Math.max(1, probs.findIndex((x) => !loest(x)) + 1);
  // Starter konceptet med en forklaring (efter: 0), og er intet løst endnu, begynder man dér.
  const tilStart = () => gaa(!f.loest && k.laer?.some((l) => l.efter === 0) ? `koncept/${k.id}/laer/0` : `koncept/${k.id}/opg/${foersteUloeste}`);
  // Har eleven allerede indsendt en løsning her, kan konceptet stadig åbnes fra Min side (fx for at se feedback).
  const laas = probs.some((x) => data.subs.some((s) => s.problem_id === x.id)) ? null : adg.laas(k);
  if (laas && !data.loaded) return <div className="flex min-h-screen items-center justify-center text-slate-500">Henter …</div>;
  if (laas) {
    return (
      <div className="flex min-h-screen flex-col items-center justify-center gap-4 px-4 text-center" style={{ ['--f' as string]: farve }}>
        <div className="h-32 w-32 opacity-50 grayscale">{KONCEPT_IKON[k.ikon]}</div>
        <h1 className="text-2xl font-bold">{k.navn}</h1>
        <p className="flex items-center gap-2 font-semibold text-slate-600"><IkonLaas className="h-5 w-5" /> {laas}</p>
        <a href="#trae" className="mt-2 rounded-xl px-5 py-2.5 text-sm font-semibold ring-1 ring-slate-300 hover:bg-slate-50">← Tilbage til træet</a>
      </div>
    );
  }
  return (
    <div className="flex min-h-screen flex-col" style={{ ['--f' as string]: farve }}>
      <header className="sticky top-0 z-30 border-b border-slate-200 bg-night/95 backdrop-blur">
        <div className="mx-auto flex max-w-3xl items-center gap-3 px-4 py-3">
          <button onClick={luk} title="Tilbage til træet (Esc)" aria-label="Luk" className="rounded-lg p-1.5 text-slate-600 hover:bg-slate-100 hover:text-fg">
            <IkonKryds className="h-6 w-6" />
          </button>
          <Segmenter probs={probs} data={data} aktiv={p?.id} farve={farve} laer={k.laer} aktivLaer={laer}
            onPick={tilOpg} onLaer={gaaLaer} />
          <LydKnap />
        </div>
      </header>

      <main className="mx-auto w-full max-w-3xl flex-1 px-4 py-8">
        {sti.stage === 'start' && <Start k={k} f={f} harOpg={probs.length > 0}
          onVideo={() => gaa(`koncept/${k.id}/video`)} onOpg={() => gaa(`koncept/${k.id}/opg/${foersteUloeste}`)}
          onLaer={k.laer?.some((l) => 'html' in l || !k.video) ? tilStart : undefined} />}
        {sti.stage === 'video' && <VideoTrin api={api} k={k} harOpg={probs.length > 0} onOpg={() => gaa(`koncept/${k.id}/opg/${foersteUloeste}`)} />}
        {sti.stage === 'opg' && !data.loaded && <div className="py-20 text-center text-slate-500">Henter …</div>}
        {sti.stage === 'opg' && data.loaded && !p && <Tom k={k} />}
        {sek && p && (
          <div className="space-y-6">
            {foerSiden.some((l) => 'fil' in l) && (
              <div className="flex flex-wrap gap-2">
                {foerSiden.filter((l) => 'fil' in l).map((l) => (
                  <button key={l.titel} onClick={() => gaaLaer(l)} title="Se slidesene til opgaverne her igen"
                    className="flex items-center gap-2 rounded-xl px-3 py-1.5 text-sm font-semibold text-slate-600 ring-1 ring-slate-300 hover:bg-slate-50">
                    <IkonPlay className="h-3.5 w-3.5" /> Slides: {l.titel}
                  </button>
                ))}
              </div>
            )}
            {probs.slice(sek.fra, sek.til).map((x, i) => (
              <Opgave key={x.id} api={api} data={data} p={x} n={sek.fra + i + 1} onAktiv={setAktiv}
                video={loesVideo(videoer, x, data.problems)} videoAaben={aabenVideo === x.id} onVideo={(til) => setAabenVideo(til ? x.id : null)}
                subs={data.subs.filter((s) => s.problem_id === x.id)} />
            ))}
            <div className="flex items-center justify-between">
              <button onClick={tilbage} disabled={!tilbage} className="rounded-xl px-4 py-2 font-semibold text-slate-600 hover:bg-slate-100 disabled:invisible">← Forrige</button>
              {videre
                ? <button onClick={videre} className={'rounded-xl px-5 py-2.5 font-bold transition ' + (sideLoest ? 'bliv-puls text-on-f' : 'ring-1 ring-slate-300 hover:bg-slate-50')}
                    style={sideLoest ? { background: farve, ['--puls' as string]: farve } : undefined}>{k.laer?.length ? 'Videre' : 'Næste opgave'} →{sideLoest && <kbd className="ml-2 hidden rounded border border-current/40 px-1.5 text-xs font-semibold opacity-70 sm:inline">Enter</kbd>}</button>
                : <a href="#trae" className="rounded-xl px-5 py-2.5 font-bold ring-1 ring-slate-300 hover:bg-slate-50">Tilbage til træet</a>}
            </div>
          </div>
        )}
        {sti.stage === 'laer' && (laer
          ? <LaerTrin key={`${laer.efter}/${laerNr}`} api={api} k={k} l={laer} farve={farve}
              til={laerNaeste ? `Videre: ${laerNaeste.titel}` : laer.efter >= probs.length ? 'Tilbage til træet' : 'Til opgaverne'}
              onVidere={() => (laerNaeste ? gaaLaer(laerNaeste) : gaa(laer.efter >= probs.length ? 'trae' : `koncept/${k.id}/opg/${laer.efter + 1}`))} />
          : <Tom k={k} />)}
      </main>

      {fest && <Konfetti stor={fest === 'stor'} farve={farve} />}
      {fest === 'stor' && <Klaret k={k} onLuk={() => setFest(null)} onTrae={() => { setFest(null); gaa('trae'); }} />}
      {spoerg && <Forlad farve={farve} ikon={KONCEPT_IKON[k.ikon]} onBliv={() => setSpoerg(null)}
        onForlad={() => { const to = spoerg; setSpoerg(null); vagt.fn = null; gaa(to); }} />}
    </div>
  );
}

// Fremdriftsbjælken: ét segment pr. opgave. Løst = feltets farve; venter på feedback = halvt; ellers grå med en lille
// streg i sværhedsgradens farve. Den aktive opgave er markeret.
function Segmenter({ probs, data, aktiv, farve, onPick, laer, aktivLaer, onLaer }: {
  probs: R2Problem[]; data: KData; aktiv?: string; farve: string; onPick: (n: number) => void;
  laer?: Laer[]; aktivLaer?: Laer; onLaer: (l: Laer) => void;
}) {
  if (!probs.length) return <div className="flex-1" />;
  const prik = (l: Laer) => (
    <button key={`${l.efter} ${l.titel}`} onClick={() => onLaer(l)} title={l.titel} aria-label={`${'html' in l ? 'Forklaring' : 'Oplæg'}: ${l.titel}`}
      className={'grid h-4 w-4 shrink-0 place-items-center rounded-full border-2 transition hover:scale-125 ' + (aktivLaer === l ? 'scale-125' : '')}
      style={{ borderColor: farve, background: aktivLaer === l ? farve : 'transparent' }}>
      <span className="text-[7px] leading-none" style={{ color: aktivLaer === l ? 'var(--color-night)' : farve }}>{'html' in l ? '¶' : '▶'}</span>
    </button>
  );
  return (
    <div className="flex flex-1 items-center gap-1.5" role="progressbar" aria-valuemin={0} aria-valuemax={probs.length}
      aria-valuenow={probs.filter((p) => data.status[p.id]?.solved).length}>
      {laer?.filter((x) => x.efter === 0).map(prik)}
      {probs.map((p, i) => {
        const st = data.status[p.id];
        const niv = NIVEAU[p.niveau ?? '1-2'];
        const fyld = st?.solved ? 100 : st?.pending ? 50 : 0;
        return (
          <Fragment key={p.id}>
          <button onClick={() => onPick(i + 1)} title={`Opgave ${i + 1}${GM_NIV(p) ? ` · ${niv.navn}` : ''}${st?.solved ? ' · løst' : ''}`}
            className={'relative h-3 flex-1 overflow-hidden rounded-full bg-slate-200 transition hover:brightness-125 ' + (aktiv === p.id ? 'ring-2 ring-offset-2 ring-offset-night' : '')}
            style={{ ['--tw-ring-color' as string]: farve }}>
            <span className="fyld absolute inset-y-0 left-0 rounded-full" style={{ width: `${fyld}%`, background: farve }} />
            <span className="absolute inset-x-0 bottom-0 h-[3px]" style={{ background: niv.farve, opacity: st?.solved ? 0 : 0.9 }} />
          </button>
          {laer?.filter((x) => x.efter === i + 1).map(prik)}
          </Fragment>
        );
      })}
    </div>
  );
}

function LydKnap() {
  const on = useLyd();
  return (
    <button onClick={() => saetLyd(!on)} title={on ? 'Slå lyd fra' : 'Slå lyd til'} aria-label={on ? 'Slå lyd fra' : 'Slå lyd til'}
      className="rounded-lg p-1.5 text-slate-600 hover:bg-slate-100 hover:text-fg">
      {on ? <IkonLydTil className="h-6 w-6" /> : <IkonLydFra className="h-6 w-6" />}
    </button>
  );
}

function Knap({ children, onClick, disabled, primær, farve, className = '' }: {
  children: React.ReactNode; onClick?: () => void; disabled?: boolean; primær?: boolean; farve: string; className?: string;
}) {
  return (
    <button onClick={onClick} disabled={disabled}
      className={'flex items-center justify-center gap-2 rounded-2xl px-6 py-4 text-lg font-bold transition active:translate-y-0.5 disabled:cursor-not-allowed disabled:opacity-45 '
        + (primær ? 'text-on-f hover:brightness-110 ' : 'border-2 border-slate-200 bg-white hover:border-slate-300 ') + className}
      style={primær ? { background: farve, boxShadow: `0 5px 0 color-mix(in srgb, ${farve} 55%, #000)` } : { boxShadow: '0 5px 0 var(--color-slate-200)' }}>
      {children}
    </button>
  );
}

function Start({ k, f, harOpg, onVideo, onOpg, onLaer }: {
  k: Koncept; f: ReturnType<typeof fremdrift>; harOpg: boolean; onVideo: () => void; onOpg: () => void; onLaer?: () => void;
}) {
  const farve = feltFarve(k.felt);
  return (
    <div className="flex flex-col items-center pt-4 text-center">
      <div className="svaev pop-ind h-40 w-40">{KONCEPT_IKON[k.ikon]}</div>
      <div className="mt-4 text-xs font-bold uppercase tracking-widest" style={{ color: farve }}>{feltNavn(k.felt)}</div>
      <h1 className="mt-1 text-3xl font-bold">{k.navn}</h1>
      <MathHtml html={k.kort} inline className="mt-2 block max-w-md text-slate-600" />
      {harOpg && <Bar f={f} farve={farve} className="mt-5 w-56" />}
      <div className="mt-8 grid w-full max-w-md gap-4">
        {onLaer ? (
          <Knap primær farve={farve} onClick={() => { klik(); onLaer(); }}>
            {f.loest ? 'Fortsæt →' : 'Start: forklaring og opgaver →'}
          </Knap>
        ) : (
          <Knap primær farve={farve} onClick={() => { klik(); onVideo(); }} disabled={!k.video}>
            <IkonPlay className="h-5 w-5" /> {k.video ? videoKnap(k.video) : 'Slides kommer snart'}
          </Knap>
        )}
        <Knap farve={farve} onClick={() => { klik(); onOpg(); }} disabled={!harOpg}>
          {harOpg ? (f.loest ? 'Fortsæt med opgaverne →' : 'Gå direkte til opgaver →') : 'Opgaverne kommer snart'}
        </Knap>
      </div>
    </div>
  );
}

function VideoTrin({ api, k, harOpg, onOpg }: { api: Api; k: Koncept; harOpg: boolean; onOpg: () => void }) {
  const farve = feltFarve(k.felt);
  const [slut, setSlut] = useState(false);
  const v = k.video;
  return (
    <div className="space-y-6">
      <h1 className="text-center text-2xl font-bold">{k.navn}</h1>
      {!v && <p className="text-center text-slate-500">Slidesene kommer snart.</p>}
      {v && 'r2' in v && <R2Video api={api} problem={v.r2} kind="opgave" onEnded={() => setSlut(true)} />}
      {v && 'forloeb' in v && <Forloeb api={api} k={k} trin={v.forloeb} onSlut={() => setSlut(true)} />}
      <div className="flex justify-center">
        {harOpg ? (
          <Knap primær={slut || !v} farve={farve} onClick={onOpg} className={slut ? 'pop' : ''}>Til opgaverne →</Knap>
        ) : (
          <a href="#trae" className={'rounded-xl px-5 py-2.5 text-sm font-semibold ring-1 ring-slate-300 hover:bg-slate-50 ' + (slut ? 'pop' : '')}>← Tilbage til træet</a>
        )}
      </div>
    </div>
  );
}

// Et forløb: video, opgave, forklaringsside, trinvis gennemgang … Næste trin vises, når eleven er klar (eller videoen
// er slut), og alle trin, man har nået, bliver stående. Enter betyder altid "næste" (næste klip i en gennemgang, ellers
// næste trin), ligesom i præsentationerne.
function Forloeb({ api, k, trin, onSlut }: { api: Api; k: Koncept; trin: Trin[]; onSlut: () => void }) {
  const farve = feltFarve(k.felt);
  const [naaet, setNaaet] = useState(0); // sidste synlige trin
  const styr = useRef<(() => void) | null>(null); // "næste" i en gennemgang
  const videre = useCallback((i: number) => {
    if (i < naaet) return;
    if (i + 1 >= trin.length) { onSlut(); return; }
    setNaaet(i + 1);
    setTimeout(() => document.getElementById(`trin-${i + 1}`)?.scrollIntoView({ behavior: 'smooth', block: 'start' }), 60);
  }, [naaet, trin.length, onSlut]);
  useEffect(() => {
    const tast = (e: KeyboardEvent) => {
      if (e.key !== 'Enter' || e.repeat || e.defaultPrevented) return;
      const t = e.target as HTMLElement;
      if (t.closest('input, textarea, button, a, [role="dialog"], [role="alertdialog"]')) return;
      e.preventDefault();
      const aktiv = trin[naaet];
      if ('klip' in aktiv && styr.current) styr.current();
      else videre(naaet);
    };
    addEventListener('keydown', tast);
    return () => removeEventListener('keydown', tast);
  }, [naaet, trin, videre]);
  const VidereKnap = ({ i }: { i: number }) => (i === naaet && i + 1 < trin.length ? (
    <div className="mt-3 flex items-center justify-end gap-3">
      <span className="hidden text-xs text-slate-500 sm:inline">eller tryk Enter</span>
      <button onClick={() => { klik(); videre(i); }} className="rounded-xl px-5 py-2.5 font-bold text-on-f shadow transition hover:-translate-y-0.5"
        style={{ background: farve }}>Videre →</button>
    </div>
  ) : null);
  return (
    <div className="space-y-8">
      {trin.slice(0, naaet + 1).map((t, i) => (
        <section key={i} id={`trin-${i}`} className="pop-ind scroll-mt-24">
          {'fil' in t ? (
            <>
              <h2 className="text-lg font-bold" style={{ color: farve }}>{t.titel}</h2>
              <R2Video api={api} path={`koncept/${k.id}/${t.fil}`} sound onEnded={() => videre(i)} missing="Videoen er ikke lagt op endnu." />
              <VidereKnap i={i} />
            </>
          ) : 'opgave' in t ? (
            <TaenkeOpgave tekst={t.opgave} farve={farve} sidst={i + 1 >= trin.length} aktiv={i === naaet} onVidere={() => videre(i)} />
          ) : 'side' in t ? (
            <>
              <h2 className="text-lg font-bold" style={{ color: farve }}>{t.titel}</h2>
              <div className="mt-3"><BinomNotation farve={farve} /></div>
              <VidereKnap i={i} />
            </>
          ) : (
            <>
              {trin.length > 1 && <h2 className="text-lg font-bold" style={{ color: farve }}>{t.titel}</h2>}
              <div className="mt-3">
                <Gennemgang klip={t.klip} farve={farve} styr={i === naaet ? styr : undefined}
                  hent={(n) => api.kVideo(`koncept/${k.id}/klip_${String(n + 1).padStart(2, '0')}.mp4`)}
                  onFaerdig={() => videre(i)} />
              </div>
            </>
          )}
        </section>
      ))}
    </div>
  );
}

// Forklaringsside før binomialsætningen: \(\binom nk\) er bare en adresse i Pascals trekant (række n, plads k, begge
// talt fra 0). At det også er "n vælg k", ser vi bort fra her. Klik på et tal for at se dets navn.
function BinomNotation({ farve }: { farve: string }) {
  const N = 6;
  const rows = Array.from({ length: N + 1 }, (_, n) => {
    const r = [1];
    for (let j = 1; j <= n; j++) r.push((r[j - 1] * (n - j + 1)) / j);
    return r;
  });
  const [valgt, setValgt] = useState<[number, number]>([4, 2]);
  const [n, k] = valgt;
  const nabo = (a: number, b: number) => n > 0 && a === n - 1 && (b === k - 1 || b === k);
  return (
    <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">
      <MathHtml className="block space-y-3 leading-relaxed" html={`
        <p>I beviset bruger vi skrivemåden \\(\\binom{n}{k}\\). <b>Glem for et øjeblik</b>, at det er samme notation som
        &bdquo;\\(n\\) vælg \\(k\\)&ldquo;. Her betyder \\(\\binom{n}{k}\\) bare: <b>tallet i række \\(n\\), på plads
        \\(k\\)</b> i Pascals trekant, hvor vi tæller fra \\(0\\), både rækkerne og pladserne.</p>`} />
      <div className="my-5 space-y-1.5 overflow-x-auto" role="grid" aria-label="Pascals trekant">
        {rows.map((r, a) => (
          <div key={a} className="flex items-center justify-center gap-1.5">
            <span className="w-14 shrink-0 text-right text-xs text-slate-500">række {a}</span>
            <div className="flex flex-1 justify-center gap-1.5">
              {r.map((v, b) => {
                const her = a === n && b === k;
                return (
                  <button key={b} onClick={() => setValgt([a, b])} aria-label={`række ${a}, plads ${b}: ${v}`}
                    className={'h-10 w-10 shrink-0 rounded-full text-sm font-bold transition ' + (her ? 'pop scale-110 text-on-f shadow-lg' : 'bg-slate-100 hover:bg-slate-200')}
                    style={her ? { background: farve } : nabo(a, b) ? { boxShadow: `0 0 0 2px ${farve}` } : undefined}>{v}</button>
                );
              })}
            </div>
            <span className="w-14 shrink-0" />
          </div>
        ))}
      </div>
      <div className="rounded-xl bg-slate-50 p-4 text-center text-lg">
        <MathHtml inline html={`\\(\\displaystyle\\binom{${n}}{${k}} = ${rows[n][k]}\\)`} />
        <div className="mt-1 text-sm text-slate-600">række {n}, plads {k} (klik på et andet tal)</div>
      </div>
      <MathHtml className="mt-4 block space-y-3 text-sm leading-relaxed" html={`
        <p><b>To ting, vi skal bruge:</b></p>
        <p>1. Kanterne er \\(1\\): \\(\\binom{n}{0} = \\binom{n}{n} = 1\\).</p>
        <p>2. <b>Pascals regel:</b> hvert tal er summen af de to tal lige over det (de markerede):
        \\[\\binom{n}{i-1} + \\binom{n}{i} = \\binom{n+1}{i}.\\]</p>`} />
    </div>
  );
}

// "Brug 10 min på …": et kort med opgaven og en knap videre til næste video (intet ur: den, der er utålmodig, går bare videre).
function TaenkeOpgave({ tekst, farve, sidst, aktiv, onVidere }: {
  tekst: string; farve: string; sidst: boolean; aktiv: boolean; onVidere: () => void;
}) {
  return (
    <div className="rounded-2xl border-2 bg-white p-6 shadow-sm" style={{ borderColor: farve }}>
      <div className="text-xs font-bold uppercase tracking-widest" style={{ color: farve }}>Din tur</div>
      <MathHtml html={tekst} className="mt-2 block text-xl font-semibold" />
      {aktiv && !sidst && (
        <div className="mt-5 flex justify-end">
          <button onClick={() => { klik(); onVidere(); }}
            className="rounded-xl px-5 py-2.5 font-bold text-on-f shadow transition hover:-translate-y-0.5" style={{ background: farve }}>
            Videre til næste video →
          </button>
        </div>
      )}
    </div>
  );
}

// Den animerede gennemgang: klippene loesning_01.mp4 … afspilles ét ad gangen, og eleven styrer selv videre (som i
// præsentationen): Næste/Forrige, piletasterne eller et klik på prikkerne. Klippet bliver stående på sidste billede.
function Gennemgang({ hent, klip, farve, styr, onFaerdig }: {
  hent: (n: number) => Promise<string | null>; klip: number; farve: string;
  styr?: React.MutableRefObject<(() => void) | null>; onFaerdig?: () => void; // Enter i et forløb; efter sidste klip
}) {
  const [i, setI] = useState(0);
  const [urls, setUrls] = useState<Record<number, string | null>>({});
  const [slut, setSlut] = useState(false);
  const video = useRef<HTMLVideoElement>(null);
  const boks = useRef<HTMLDivElement>(null);
  // Hent det aktuelle og det næste klip (signerede links).
  const bedt = useRef(new Set<number>()); // klip, der allerede er hentet eller ved at blive det
  useEffect(() => {
    for (const n of [i, i + 1]) {
      if (n >= klip || bedt.current.has(n)) continue;
      bedt.current.add(n);
      hent(n).then((u) => setUrls((o) => ({ ...o, [n]: u }))).catch(() => setUrls((o) => ({ ...o, [n]: null })));
    }
  }, [i, klip, hent]);
  const gaaTil = (n: number) => { if (n >= 0 && n < klip) { setI(n); setSlut(false); } };
  const naeste = () => (i + 1 < klip ? gaaTil(i + 1) : onFaerdig?.());
  if (styr) styr.current = naeste;
  const igen = () => { const v = video.current; if (v) { v.currentTime = 0; void v.play(); setSlut(false); } };
  useEffect(() => { boks.current?.focus({ preventScroll: true }); }, []);
  const src = urls[i];
  // Klippene kan have lydeffekter (fx Fortælling til ligning); de følger lyd-knappen øverst. Browsere afviser at starte en
  // video med lyd, før eleven har klikket på siden: så starter klippet uden lyd.
  const lyd = useLyd();
  useEffect(() => {
    const v = video.current;
    if (!v || !src) return;
    v.muted = !lydTil();
    v.play().catch((e: Error) => { if (e.name === 'NotAllowedError') { v.muted = true; void v.play().catch(() => {}); } });
  }, [src, i]);
  useEffect(() => { if (video.current) video.current.muted = !lyd; }, [lyd]);
  return (
    <div ref={boks} tabIndex={0} className="outline-none" aria-label="Gennemgang: brug piletasterne"
      onKeyDown={(e) => {
        if (e.key === 'ArrowRight' || e.key === ' ') { e.preventDefault(); e.stopPropagation(); if (slut || e.key === 'ArrowRight') gaaTil(i + 1); }
        if (e.key === 'ArrowLeft') { e.preventDefault(); e.stopPropagation(); gaaTil(i - 1); }
      }}>
      <div className="relative overflow-hidden rounded-xl bg-[#1a1b26] shadow-lg">
        {src ? (
          <video key={i} ref={video} src={src} playsInline preload="auto" className="aspect-video w-full"
            onEnded={() => setSlut(true)} onClick={igen} disablePictureInPicture controlsList="nodownload" onContextMenu={(e) => e.preventDefault()} />
        ) : (
          <div className="flex aspect-video items-center justify-center text-sm text-[#a9b1d6]">
            {src === null ? 'Gennemgangen er ikke lagt op endnu.' : <Spinner />}
          </div>
        )}
        {/* Usynlig forudindlæsning af det næste klip. */}
        {urls[i + 1] && <video src={urls[i + 1]!} preload="auto" muted className="hidden" />}
      </div>
      <div className="mt-3 flex items-center gap-3">
        <button onClick={() => gaaTil(i - 1)} disabled={i === 0} aria-label="Forrige trin"
          className="rounded-lg px-3 py-2 text-sm font-semibold ring-1 ring-slate-300 hover:bg-white disabled:opacity-40">←</button>
        <div className="flex flex-1 flex-wrap justify-center gap-1.5">
          {Array.from({ length: klip }, (_, n) => (
            <button key={n} onClick={() => gaaTil(n)} aria-label={`Trin ${n + 1}`} aria-current={n === i}
              className="h-2.5 rounded-full transition-all" style={{ width: n === i ? 22 : 10, background: n <= i ? farve : 'var(--color-slate-300)' }} />
          ))}
        </div>
        {i + 1 < klip || onFaerdig ? (
          <button onClick={naeste}
            className={'rounded-lg px-4 py-2 text-sm font-bold transition ' + (slut ? 'pop text-on-f shadow' : 'ring-1 ring-slate-300 hover:bg-white')}
            style={slut ? { background: farve } : undefined}>{i + 1 < klip ? 'Næste →' : 'Videre →'}</button>
        ) : (
          <button onClick={igen} className="rounded-lg px-4 py-2 text-sm font-semibold ring-1 ring-slate-300 hover:bg-white">↻ Se igen</button>
        )}
      </div>
      <p className="mt-1 text-center text-xs text-slate-500">Styr selv: {styr ? 'Enter, ' : ''}Næste, ← → eller prikkerne. Klik på billedet for at se trinnet igen.</p>
    </div>
  );
}

// En del af oplægget mellem to opgaver: trinvis gennemgang; Enter = næste klip, og efter sidste klip videre.
function LaerTrin({ api, k, l, farve, til, onVidere }: {
  api: Api; k: Koncept; l: Laer; farve: string; til: string; onVidere: () => void;
}) {
  const styr = useRef<(() => void) | null>(null);
  useEffect(() => {
    const tast = (e: KeyboardEvent) => {
      if (e.key !== 'Enter' || e.repeat || e.defaultPrevented) return;
      if ((e.target as HTMLElement).closest('input, textarea, button, a, [role="dialog"], [role="alertdialog"]')) return;
      e.preventDefault();
      styr.current?.();
    };
    addEventListener('keydown', tast);
    return () => removeEventListener('keydown', tast);
  }, []);
  if ('html' in l) {
    styr.current = onVidere;
    return (
      <div className="pop-ind">
        <div className="text-xs font-bold uppercase tracking-widest" style={{ color: farve }}>Forklaring</div>
        <h1 className="mb-4 text-2xl font-bold">{l.titel}</h1>
        <MathHtml html={l.html} className="forklaring space-y-3 rounded-2xl border border-slate-200 bg-white p-6 text-[17px] leading-relaxed shadow-sm" />
        <div className="mt-5 flex justify-end">
          <Knap primær farve={farve} onClick={onVidere}>{til} →</Knap>
        </div>
      </div>
    );
  }
  return (
    <div className="pop-ind">
      <div className="text-xs font-bold uppercase tracking-widest" style={{ color: farve }}>Oplæg</div>
      <h1 className="mb-4 text-2xl font-bold">{l.titel}</h1>
      <Gennemgang klip={l.klip} farve={farve} styr={styr} onFaerdig={onVidere}
        hent={(n) => api.kVideo(`koncept/${k.id}/${l.fil}_${String(n + 1).padStart(2, '0')}.mp4`)} />
      <div className="mt-4 flex justify-end">
        <button onClick={onVidere} className="rounded-xl px-4 py-2 text-sm font-semibold text-slate-600 ring-1 ring-slate-300 hover:bg-slate-50">
          {til === 'Til opgaverne' ? 'Spring over: videre til opgaverne' : til} →
        </button>
      </div>
      {!!l.eksempler?.length && (
        <section className="mt-8">
          <h2 className="text-lg font-bold">Eksemplerne</h2>
          <p className="mt-1 text-sm text-slate-600">Prøv selv, når eksemplet kommer på slidesene, og se så beviset.</p>
          <div className="mt-3 space-y-3">
            {l.eksempler.map((e, i) => (
              <Fold key={i} farve={farve} etiket={l.eksempler!.length > 1 ? `Eksempel ${i + 1}` : 'Eksempel'} titel={e.paastand}
                html={e.bevis} hvor={e.hvor ?? 'opgaverne'} />
            ))}
          </div>
        </section>
      )}
      {l.tekst && (
        <section className="mt-8">
          <h2 className="mb-3 text-lg font-bold">Kort fortalt</h2>
          <MathHtml html={l.tekst} className="forklaring space-y-3 rounded-2xl border border-slate-200 bg-white p-6 text-[17px] leading-relaxed shadow-sm" />
        </section>
      )}
    </div>
  );
}

// Et eksempel fra slidesene: påstanden, og beviset, når man selv folder det ud.
function Fold({ etiket, titel, html, hvor, farve }: { etiket: string; titel: string; html: string | null; hvor: string; farve: string }) {
  const [aaben, setAaben] = useState(false);
  return (
    <div className="rounded-xl border border-slate-200 bg-white p-4 shadow-sm">
      <div className="flex flex-wrap items-start justify-between gap-x-4 gap-y-2">
        <div className="min-w-0 flex-1 basis-64">
          <div className="text-xs font-bold uppercase tracking-widest" style={{ color: farve }}>{etiket}</div>
          <MathHtml html={titel} className="mt-1 leading-relaxed" />
        </div>
        {html
          ? <button onClick={() => setAaben(!aaben)} aria-expanded={aaben}
              className="shrink-0 rounded-lg px-3 py-1.5 text-sm font-semibold ring-1 ring-slate-300 hover:bg-slate-50">{aaben ? 'Skjul bevis' : 'Se bevis'}</button>
          : <span className="shrink-0 py-1.5 text-sm text-slate-500">Det beviser du selv i {hvor}</span>}
      </div>
      {aaben && html && <MathHtml html={html} className="pop-ind mt-3 space-y-2 border-t border-slate-200 pt-3 leading-relaxed" />}
    </div>
  );
}

function Tom({ k }: { k: Koncept }) {
  return (
    <div className="py-16 text-center">
      <div className="mx-auto h-28 w-28 opacity-70">{KONCEPT_IKON[k.ikon]}</div>
      <p className="mt-4 text-lg font-semibold">Opgaverne til {k.navn} kommer snart.</p>
      <a href="#trae" className="mt-3 inline-block text-sm underline">Tilbage til træet</a>
    </div>
  );
}

// Regneteknik sammenlignes ikke med Georg Mohr-opgaver: kun farven viser sværhedsgraden, ingen "Som opg. …".
const GM_NIV = (p: R2Problem) => koncept(p.concept ?? '')?.felt !== 'regneteknik';

export function NiveauMaerke({ niveau, tekst = true }: { niveau: R2Problem['niveau']; tekst?: boolean }) {
  const n = NIVEAU[niveau ?? '1-2'];
  if (!tekst) return <span className="h-2.5 w-2.5 rounded-full" style={{ background: n.farve }} aria-hidden="true" />;
  return (
    <span className="inline-flex items-center gap-1.5 rounded-full px-2.5 py-1 text-xs font-bold"
      style={{ color: n.farve, background: `color-mix(in srgb, ${n.farve} 15%, transparent)` }} title="Sværhedsgrad som i Georg Mohr 2. runde">
      <span className="h-2 w-2 rounded-full" style={{ background: n.farve }} />{n.navn}
    </span>
  );
}

// Pladsholderen i svarfeltet efter svartypen.
const PLADS: Record<R2Problem['svartype'], (form: string | null) => string> = {
  tal: () => 'Dit svar, fx 12, 2,5 eller 3/4',
  udtryk: () => 'Dit svar, fx a^13, 2ab eller (a+b)^2',
  loesninger: (form) => ((form ?? 'x').includes(',') ? 'Alle løsninger, fx (1, 2); (3, −4) eller "ingen"' : 'Alle løsninger, fx x = −3 eller x = 2, eller "ingen"'),
};

// Sådan har siden læst elevens svar (vises under feltet, så man kan se, om parenteserne sidder rigtigt).
function Forhaand({ type, form, svar }: { type: 'udtryk' | 'loesninger'; form: string | null; svar: string }) {
  const [vist, setVist] = useState(svar);
  useEffect(() => { const t = setTimeout(() => setVist(svar), 250); return () => clearTimeout(t); }, [svar]);
  if (!vist.trim()) {
    return <p className="mt-2 text-xs text-slate-500">{type === 'udtryk'
      ? 'Skriv ^ for potens, / for brøk og √ eller sqrt for kvadratrod. Gangetegn mellem bogstaver må udelades.'
      : (form ?? 'x').includes(',')
        ? 'Skriv hvert talsæt som (x, y), adskilt af ;. Skriv "ingen" eller "uendeligt mange", hvis det er svaret.'
        : 'Skriv alle løsningerne adskilt af ; eller "eller". Skriv "ingen", hvis der ingen er, og "alle", hvis alle tal er løsninger.'}</p>;
  }
  let t: string;
  try { t = forbered(type, type === 'loesninger' ? form : null, vist).tex; } catch { return null; }
  return <div className="mt-2 text-sm text-slate-600">Du har skrevet: <MathHtml html={`\\(${t}\\)`} inline /></div>;
}

// Samme opgave står også et andet sted i træet, og der har eleven løst den: den tæller som løst begge steder.
function LoestFoer({ data, fra }: { data: KData; fra: string }) {
  const q = data.problems.find((x) => x.id === fra);
  const k = q?.concept ? koncept(q.concept) : undefined;
  const nr = q && k ? data.problems.filter((x) => x.concept === q.concept).indexOf(q) + 1 : 0;
  return (
    <p className="mt-4 rounded-lg bg-emerald-50 px-3 py-2 text-sm text-emerald-800 ring-1 ring-emerald-200">
      Den her opgave har du allerede løst{k ? <> i <a href={`#koncept/${k.id}/opg/${nr}`} className="font-semibold underline">{k.navn}, opgave {nr}</a></> : ' før'}, så den tæller som løst.
    </p>
  );
}

function Opgave({ api, data, p, n, subs, onAktiv, video, videoAaben, onVideo }: {
  api: Api; data: KData; p: R2Problem; n: number; subs: R2Submission[]; onAktiv: (n: number) => void;
  video?: KVideo; videoAaben: boolean; onVideo: (til: boolean) => void;
}) {
  const k = koncept(p.concept!)!;
  const farve = feltFarve(k.felt);
  const st = data.status[p.id];
  const loest = !!st?.solved;
  const niv = NIVEAU[p.niveau ?? '1-2'];
  const [svar, setSvar] = useState('');
  const [svarMsg, setSvarMsg] = useState<{ ok: boolean; tekst: string } | null>(null);
  const [ryst, setRyst] = useState(0);
  const [busy, setBusy] = useState(false);
  const [upload, setUpload] = useState(() => subs.some((s) => s.reviewed_at && !s.seen_at));
  const [hint, setHint] = useState<'nej' | 'spoerg' | string>('nej');
  const [loesning, setLoesning] = useState<string | null | undefined>(undefined); // undefined: ikke vist
  const [fejl, setFejl] = useState<string | null>(null);

  // Der står flere opgaver på siden: en opgave er først set, når det meste af den har været på skærmen i et sekund.
  const kort = useRef<HTMLDivElement>(null);
  const [set, setSet] = useState(false);
  useEffect(() => {
    if (set) return;
    let t: ReturnType<typeof setTimeout> | undefined;
    const io = new IntersectionObserver((es) => {
      const e = es[es.length - 1];
      const synlig = e.intersectionRatio >= 0.6 || e.intersectionRect.height >= innerHeight * 0.5;
      if (synlig) t ??= setTimeout(() => setSet(true), 1000);
      else { clearTimeout(t); t = undefined; }
    }, { threshold: [0, 0.1, 0.2, 0.3, 0.4, 0.5, 0.6, 0.8, 1] });
    io.observe(kort.current!);
    return () => { io.disconnect(); clearTimeout(t); };
  }, [set]);
  // Første åbning gemmes (tidsgrænsen for løsningen).
  useEffect(() => {
    if (!set || !st || st.opened_at) return;
    void api.kOpen(p.id).then(data.reload).catch(() => {});
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [p.id, !!st, set]);
  // Har eleven brugt hintet, låses løsningen op 15 minutter efter første åbning: hent status igen til den tid.
  useEffect(() => {
    if (!st?.hint || st.unlocked || !st.opened_at) return;
    const ms = new Date(st.opened_at).getTime() + 15 * 60e3 - Date.now();
    if (ms <= 0) return;
    const t = setTimeout(() => void data.reload(), ms + 1500);
    return () => clearTimeout(t);
  }, [st?.hint, st?.unlocked, st?.opened_at, data]);
  // Feedback tæller som set, når panelet med løsningerne er åbent.
  useEffect(() => {
    if (set && upload && subs.some((s) => s.reviewed_at && !s.seen_at)) void api.r2Seen(p.id).then(data.reload).catch(() => {});
  }, [set, upload, subs, api, p.id, data.reload]);

  async function tjek(e: React.FormEvent) {
    e.preventDefault();
    if (!svar.trim() || busy) return;
    // Udtryk og løsninger regnes ud her (formen tjekkes også); en fejl i det skrevne tæller ikke som et forsøg.
    let vaerdier: unknown;
    if (p.svartype !== 'tal') {
      try { vaerdier = forbered(p.svartype, p.form, svar).vaerdier; } catch (err) {
        if (!(err instanceof SvarFejl)) throw err;
        setSvarMsg({ ok: false, tekst: err.message });
        return;
      }
    }
    setBusy(true); setFejl(null);
    try {
      const r = await api.kCheck(p.id, svar, vaerdier);
      if (r.rigtig) {
        setSvarMsg({ ok: true, tekst: 'Rigtigt! Flot klaret.' });
        await data.reload(); // Fokus spiller lyden og fejrer, når fremdriften stiger
      } else {
        forkert();
        setRyst((x) => x + 1);
        setSvarMsg({ ok: false, tekst: 'Ikke helt. Prøv igen – eller tag et hint.' });
        await data.reload();
      }
    } catch (err) {
      setFejl((err as Error).message);
    } finally {
      setBusy(false);
    }
  }
  async function visHint() {
    klik();
    try { setHint(await api.r2Hint(p.id)); await data.reload(); } catch (err) { setFejl((err as Error).message); }
  }
  async function visLoesning() {
    if (loesning !== undefined) { setLoesning(undefined); return; }
    klik();
    try { setLoesning(await api.kLoesning(p.id)); } catch (err) { setFejl((err as Error).message); }
  }

  const laast = !st?.unlocked;
  const laasTekst = !st?.hint
    ? 'Låses op, når du har løst opgaven – eller har brugt hintet og prøvet et stykke tid.'
    : (() => {
        const mangler = Math.max(0, 3 - (st?.wrong ?? 0));
        const min = st?.opened_at ? Math.max(0, Math.ceil((new Date(st.opened_at).getTime() + 15 * 60e3 - Date.now()) / 60e3)) : 15;
        return `Låses op efter ${mangler} forsøg mere eller om ${min} min.`;
      })();
  const status = statusOf(subs);
  const pending = subs.find((s) => !s.reviewed_at);

  return (
    <div ref={kort} id={`opg-${n}`} className="pop scroll-mt-20" onFocusCapture={() => onAktiv(n)} onPointerDownCapture={() => onAktiv(n)}>
      <div className={'overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-sm ' + (loest ? 'rigtig-glimt' : '')}>
        <div className="h-1.5" style={{ background: niv.farve }} />
        <div className="p-6">
          <div className="mb-4 flex flex-wrap items-center justify-between gap-2">
            <div className="flex items-center gap-3">
              <span className="text-lg font-bold" style={{ color: farve }}>Opgave {n}</span>
              <NiveauMaerke niveau={p.niveau} tekst={GM_NIV(p)} />
            </div>
            {loest ? <span className="rounded-full bg-emerald-100 px-2.5 py-1 text-xs font-bold text-emerald-800">✓ Løst</span>
              : subs.length > 0 && <StatusBadge status={status} />}
          </div>
          <MathHtml html={p.text} className="space-y-3 text-[17px] leading-relaxed" />
          {p.figure && <Figur figure={p.figure} opgave={p.id} tilbage={`#koncept/${k.id}/opg/${n}`} imgClass="mt-4 max-h-64" geoClass="mt-4" />}
          <R2Video api={api} problem={p.id} kind="opgave" autoplay />
          {st?.ens_fra && <LoestFoer data={data} fra={st.ens_fra} />}

          {p.numeric && (
            <form onSubmit={tjek} className="mt-6">
              {loest ? (
                <div className="pop flex items-center gap-3 rounded-xl bg-emerald-50 px-4 py-3 font-semibold text-emerald-800 ring-1 ring-emerald-200">
                  <span className="flex h-8 w-8 items-center justify-center rounded-full bg-emerald-500 text-white">✓</span>
                  {svarMsg?.ok ? svarMsg.tekst : 'Du har løst opgaven.'}
                </div>
              ) : (
                <>
                  <div key={ryst} className={'flex gap-2 ' + (ryst ? 'ryst' : '')}>
                    <input value={svar} onChange={(e) => { setSvar(e.target.value); setSvarMsg(null); }} inputMode={p.svartype === 'tal' ? 'decimal' : 'text'}
                      autoComplete="off" autoCapitalize="off" spellCheck={false} data-svar
                      placeholder={PLADS[p.svartype](p.form)} aria-label="Dit svar" maxLength={p.svartype === 'tal' ? 40 : 120}
                      className={'min-w-0 flex-1 rounded-xl border-2 bg-white px-4 py-3 text-lg outline-none transition focus:ring-4 '
                        + (svarMsg && !svarMsg.ok ? 'border-rose-400 focus:ring-rose-400/20' : 'border-slate-300 focus:border-[var(--f)] focus:ring-[color-mix(in_srgb,var(--f)_25%,transparent)]')} />
                    <button disabled={!svar.trim() || busy} className="rounded-xl px-6 text-lg font-bold text-on-f transition hover:brightness-110 active:translate-y-0.5 disabled:opacity-40"
                      style={{ background: farve, boxShadow: `0 4px 0 color-mix(in srgb, ${farve} 55%, #000)` }}>
                      {busy ? '…' : 'Tjek'}
                    </button>
                  </div>
                  {svarMsg && !svarMsg.ok && <p className="mt-2 text-sm font-medium text-rose-700">{svarMsg.tekst}</p>}
                  {p.svartype !== 'tal' && <Forhaand type={p.svartype} form={p.form} svar={svar} />}
                </>
              )}
            </form>
          )}

          <div className="mt-5 flex flex-wrap gap-2">
            {k.felt !== 'regneteknik' && <button onClick={() => setUpload(!upload)} aria-expanded={upload}
              className={'flex items-center gap-2 rounded-xl px-4 py-2 text-sm font-semibold transition ' + (p.numeric ? 'ring-1 ring-slate-300 hover:bg-slate-50' : 'text-on-f hover:brightness-110')}
              style={p.numeric ? undefined : { background: farve }}>
              <IkonKamera className="h-4 w-4" />
              {upload ? 'Luk' : pending ? 'Venter på feedback' : subs.length ? 'Dine løsninger' : 'Indsend løsning'}
            </button>}
            {st?.has_hint && hint === 'nej' && (
              <button onClick={() => setHint('spoerg')} className="flex items-center gap-2 rounded-xl px-4 py-2 text-sm font-semibold text-amber-900 ring-1 ring-amber-200 hover:bg-amber-50">
                <IkonHint className="h-4 w-4" /> Hint
              </button>
            )}
            <button onClick={laast ? undefined : visLoesning} disabled={laast} aria-expanded={loesning !== undefined}
              title={laast ? laasTekst : undefined}
              className={'flex items-center gap-2 rounded-xl px-4 py-2 text-sm font-semibold transition '
                + (laast ? 'cursor-not-allowed text-slate-500 ring-1 ring-slate-200' : 'text-emerald-800 ring-1 ring-emerald-500/60 hover:bg-emerald-50')}>
              {laast ? <IkonLaas className="h-4 w-4" /> : <IkonLaasOp className="h-4 w-4" />}
              {loesning !== undefined ? 'Skjul løsning' : 'Se løsning'}
            </button>
            {/* Følger samme lås som den skrevne løsning. */}
            {video && (
              <button onClick={laast ? undefined : () => { klik(); onVideo(!videoAaben); }} disabled={laast} aria-expanded={videoAaben}
                title={laast ? laasTekst : undefined}
                className={'flex items-center gap-2 rounded-xl px-4 py-2 text-sm font-semibold transition '
                  + (laast ? 'cursor-not-allowed text-slate-500 ring-1 ring-slate-200' : 'text-emerald-800 ring-1 ring-emerald-500/60 hover:bg-emerald-50')}>
                {laast ? <IkonLaas className="h-4 w-4" /> : <IkonPlay className="h-4 w-4" />}
                {videoAaben ? 'Skjul video løsning' : 'Se video løsning'}
              </button>
            )}
          </div>
          {laast && <p className="mt-2 text-xs text-slate-500">{laasTekst}</p>}

          {hint === 'spoerg' && (
            <div className="pop mt-3 flex flex-wrap items-center gap-3 rounded-xl bg-amber-50 px-4 py-3 text-sm ring-1 ring-amber-200">
              <span className="flex-1">Vil du se et hint? Prøv gerne lidt selv først.</span>
              <button onClick={visHint} className="rounded-lg bg-amber-400 px-3 py-1.5 font-semibold text-[#16161e]">Ja, vis hint</button>
              <button onClick={() => setHint('nej')} className="rounded-lg px-3 py-1.5 text-slate-600 hover:bg-slate-100">Ikke endnu</button>
            </div>
          )}
          {hint !== 'nej' && hint !== 'spoerg' && (
            <div className="pop mt-3 rounded-xl bg-amber-50 px-4 py-3 text-sm leading-relaxed ring-1 ring-amber-200">
              <span className="font-semibold text-amber-900">Hint: </span><MathHtml html={hint} inline />
            </div>
          )}
          {video && videoAaben && !laast && (
            <div className="pop mt-3" style={{ ['--farve' as string]: farve }}><VideoLoesning api={api} v={video} /></div>
          )}
          {loesning !== undefined && (
            <div className="pop mt-3 rounded-xl bg-emerald-50 p-4 ring-1 ring-emerald-200">
              <div className="mb-2 text-sm font-semibold text-emerald-800">Løsning</div>
              {p.klip > 0 && <Gennemgang klip={p.klip} farve={farve} hent={(n) => api.r2Video(p.id, `loesning_${String(n + 1).padStart(2, '0')}`)} />}
              {loesning ? <MathHtml html={loesning} className="mt-3 space-y-2 text-sm leading-relaxed" /> : p.klip === 0 && <p className="text-sm text-slate-500">Den skrevne løsning kommer snart.</p>}
              {p.klip === 0 && <R2Video api={api} problem={p.id} kind="loesning" />}
            </div>
          )}
          {fejl && <p className="mt-3 text-sm text-rose-700">{fejl}</p>}

          {upload && (
            <div className="mt-5 space-y-4 border-t border-slate-200 pt-5">
              {[...subs].reverse().map((s, i) => (
                <SubmissionView key={s.id} api={api} sub={s} label={`Løsning ${subs.length - i}`}
                  onWithdraw={async () => { await api.r2Withdraw(s.id); await data.reload(); }} />
              ))}
              {pending
                ? <p className="text-sm text-slate-500">Din løsning venter på feedback. Vil du rette den, kan du trække den tilbage og indsende en ny.</p>
                : <UploadForm api={api} problem={p} subs={subs} onDone={async () => { sendt(); await data.reload(); }} />}
            </div>
          )}
        </div>
      </div>
    </div>
  );
}

function Konfetti({ stor, farve }: { stor: boolean; farve: string }) {
  const stk = useMemo(() => Array.from({ length: stor ? 120 : 36 }, (_, i) => ({
    left: Math.random() * 100, dx: (Math.random() - 0.5) * 240, rot: (Math.random() - 0.5) * 1080, t: 1.6 + Math.random() * 1.6,
    delay: Math.random() * (stor ? 0.8 : 0.3), farve: [farve, 'var(--niv-1)', 'var(--niv-3)', 'var(--niv-5)', 'var(--f-algebra)', 'var(--f-talteori)'][i % 6],
  })), [stor, farve]);
  return (
    <div aria-hidden="true">
      {stk.map((s, i) => (
        <span key={i} className="konfetti" style={{ left: `${s.left}%`, background: s.farve, animationDelay: `${s.delay}s`,
          ['--dx' as string]: `${s.dx}px`, ['--rot' as string]: `${s.rot}deg`, ['--t' as string]: `${s.t}s` }} />
      ))}
    </div>
  );
}

function Klaret({ k, onLuk, onTrae }: { k: Koncept; onLuk: () => void; onTrae: () => void }) {
  const farve = feltFarve(k.felt);
  return (
    <div className="fixed inset-0 z-40 flex items-center justify-center bg-black/50 p-4" onClick={onLuk}>
      <div role="dialog" aria-modal="true" className="pop w-full max-w-sm rounded-3xl border border-slate-200 bg-white p-8 text-center shadow-2xl" onClick={(e) => e.stopPropagation()}>
        <div className="svaev mx-auto h-28 w-28">{KONCEPT_IKON[k.ikon]}</div>
        <div className="mt-3 text-xs font-bold uppercase tracking-widest" style={{ color: farve }}>Koncept klaret</div>
        <h2 className="mt-1 text-2xl font-bold">{k.navn} ★</h2>
        <p className="mt-2 text-sm text-slate-600">Du har løst alle opgaverne. Klar til det næste koncept på grenen?</p>
        <button onClick={onTrae} autoFocus className="mt-6 w-full rounded-xl px-5 py-3 font-bold text-on-f"
          style={{ background: farve, boxShadow: `0 4px 0 color-mix(in srgb, ${farve} 55%, #000)` }}>Tilbage til træet</button>
        <button onClick={onLuk} className="mt-3 text-xs text-slate-500 hover:underline">Bliv her</button>
      </div>
    </div>
  );
}
