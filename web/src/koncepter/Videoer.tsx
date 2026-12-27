import { useEffect, useLayoutEffect, useRef, useState } from 'react';
import type { Api, KVideo, R2Problem } from '../api';
import { Card, Spinner } from '../App';
import MathHtml from '../MathHtml';
import Afspiller, { tid } from './Afspiller';
import Kommentarer from './Kommentarer';
import { FELTER, KONCEPTER, NIVEAU, feltFarve, feltNavn, koncept } from './data';
import { IkonLaas, IkonPlay, KONCEPT_IKON } from './icons';
import { fremdrift, type Adgang, type KData } from './state';

// Fanen Koncepter: videoerne (#koncepter) og én video med konceptets opgaver rundt om (#koncepter/<id>).
// Alle elever kan se alle synlige videoer; opgaverne følger de samme låse som i træet (adg.laas).
export const parseVideo = (hash: string) => Number(/^#?koncepter\/(\d+)$/.exec(hash)?.[1]) || null;
const plads = (v: KVideo) => KONCEPTER.findIndex((k) => k.id === v.koncept);
export const sorter = (l: KVideo[]) => [...l].sort((a, b) => plads(a) - plads(b) || a.nr - b.nr || a.id - b.id);

export default function Videoer({ api, data, adg, hash, staff }: { api: Api; data: KData; adg: Adgang; hash: string; staff: boolean }) {
  const [videoer, setVideoer] = useState<KVideo[] | null>(null);
  const [fejl, setFejl] = useState<string | null>(null);
  const klikket = useRef<number | null>(null); // videoen, man klikkede på i oversigten: den starter af sig selv
  useEffect(() => { api.kVideoer().then((l) => setVideoer(sorter(l.filter((v) => koncept(v.koncept))))).catch((e) => setFejl((e as Error).message)); }, [api]);
  if (fejl) return <Card className="text-sm text-red-700">{fejl}</Card>;
  if (!videoer) return <Spinner />;
  const id = parseVideo(hash);
  const v = videoer.find((x) => x.id === id);
  if (!id) klikket.current = null;
  if (id && !v) return <Card><p className="text-sm">Videoen findes ikke længere. <a href="#koncepter" className="font-semibold underline">Se alle videoer</a></p></Card>;
  return v ? <EnVideo key={v.id} api={api} v={v} data={data} adg={adg} staff={staff} autostart={klikket.current === v.id} />
    : <Oversigt api={api} videoer={videoer} onKlik={(x) => { klikket.current = x; }} />;
}

// Løsningsvideoen til en opgave. Står samme opgave flere steder i træet, gælder videoen alle stederne.
export const loesVideo = (videoer: KVideo[], p: R2Problem, alle: R2Problem[]) => {
  const ens = alle.filter((q) => q.id === p.id || (q.text === p.text && q.figure === p.figure)).map((q) => q.id);
  return videoer.find((v) => (v.loeser ?? []).some((id) => ens.includes(id)));
};

// Fortæller databasen, hvilke tiendedele af videoen eleven har afspillet (Admin → Videoer viser, hvor mange der har set den).
// Spoling tæller ikke: browserens "played" er kun det, der er spillet. En tiendedel tæller, når dens midte er afspillet.
function useVisning(api: Api, video: number) {
  const dele = useRef(-1); // -1 = ikke startet
  return (el: HTMLVideoElement) => {
    const p = el.played;
    if (!p.length || !Number.isFinite(el.duration)) return;
    let ny = Math.max(0, dele.current);
    for (let d = 0; d < 10; d++) {
      const midt = ((d + 0.5) / 10) * el.duration;
      for (let i = 0; i < p.length; i++) if (p.start(i) <= midt && midt <= p.end(i)) ny |= 1 << d;
    }
    if (ny === dele.current) return;
    dele.current = ny;
    api.kVideoVisning(video, ny).catch(() => {}); // videoen skal spille videre; næste del sender det hele igen
  };
}

// Løsningsvideoen i opgavekortet.
export function VideoLoesning({ api, v }: { api: Api; v: KVideo }) {
  const src = useFil(api, v.fil);
  const billede = useFil(api, v.miniature);
  const onTid = useVisning(api, v.id);
  return src ? <Afspiller src={src} poster={billede} vtt={v.undertekster} musik={v.musik} varighed={v.varighed} titel={v.titel} onTid={onTid} autostart />
    : <div className="grid aspect-video place-items-center rounded-2xl bg-[#1a1b26] text-sm text-[#a9b1d6]">{src === null ? 'Videoen kunne ikke hentes. Prøv at genindlæse siden.' : <Spinner />}</div>;
}

export function useFil(api: Api, sti: string | null): string | null | undefined {
  const [url, setUrl] = useState<string | null | undefined>(sti ? undefined : null);
  useEffect(() => {
    if (!sti) { setUrl(null); return; }
    let live = true;
    api.kVideoFil(sti).then((u) => { if (live) setUrl(u); }).catch(() => { if (live) setUrl(null); });
    return () => { live = false; };
  }, [api, sti]);
  return url;
}

function Oversigt({ api, videoer, onKlik }: { api: Api; videoer: KVideo[]; onKlik: (id: number) => void }) {
  let i = 0;
  return (
    <div className="space-y-8">
      <div>
        <h1 className="text-2xl font-bold">Koncepter</h1>
        <p className="mt-1 text-sm text-slate-600">Se en video, og prøv så kræfter med opgaverne rundt om den.</p>
      </div>
      {!videoer.length && <Card><p className="text-sm">Den første video er på vej.</p></Card>}
      {FELTER.map((f) => {
        const vs = videoer.filter((v) => koncept(v.koncept)!.felt === f.id);
        return vs.length > 0 && (
          <section key={f.id}>
            <h2 className="mb-3 flex items-center gap-2 text-lg font-bold">
              <span className="flex h-8 w-8 items-center justify-center rounded-lg text-sm font-black text-on-f" style={{ background: feltFarve(f.id) }}>{f.tegn}</span>{f.navn}
            </h2>
            <div className="grid gap-5 sm:grid-cols-2 lg:grid-cols-3">{vs.map((v) => <Kort key={v.id} api={api} v={v} i={i++} onKlik={() => onKlik(v.id)} />)}</div>
          </section>
        );
      })}
    </div>
  );
}

function Kort({ api, v, i, onKlik }: { api: Api; v: KVideo; i: number; onKlik: () => void }) {
  const k = koncept(v.koncept)!;
  const billede = useFil(api, v.miniature);
  return (
    <a href={`#koncepter/${v.id}`} onClick={(e) => { if (!e.ctrlKey && !e.metaKey && !e.shiftKey) onKlik(); }} className="videokort pop-ind group block overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-sm"
      style={{ ['--farve' as string]: feltFarve(k.felt), animationDelay: `${i * 90}ms` }}>
      <div className="relative aspect-video overflow-hidden bg-[#1a1b26]">
        {billede && <img src={billede} alt="" className="h-full w-full object-cover transition duration-500 group-hover:scale-105" />}
        <span className="absolute bottom-3 left-3">
          <span className="spilknap grid h-12 w-12 place-items-center rounded-full text-on-f shadow-lg transition group-hover:scale-110" style={{ background: 'var(--farve)' }}><IkonPlay className="ml-0.5 h-6 w-6" /></span>
        </span>
        <span className="absolute bottom-2 right-2 rounded bg-black/75 px-1.5 py-0.5 text-xs font-semibold tabular-nums text-[#ffffff]">{tid(v.varighed)}</span>
        {!v.synlig && <span className="absolute left-2 top-2 rounded-full bg-amber-400 px-2 py-0.5 text-xs font-bold text-amber-950">Skjult for elever</span>}
      </div>
      <div className="flex items-center gap-3 p-4">
        <span className="h-10 w-10 shrink-0">{KONCEPT_IKON[k.ikon]}</span>
        <span className="min-w-0">
          <span className="block font-bold leading-tight">{v.titel}</span>
          {k.navn !== v.titel && <span className="block text-xs text-slate-500">{k.navn}</span>}
        </span>
      </div>
    </a>
  );
}

type Boble = { p: R2Problem; n: number };
// Pladserne rundt om videoen: tre til venstre, tre til højre og to under.
const SIDE = 3;

function EnVideo({ api, v, data, adg, staff, autostart }: { api: Api; v: KVideo; data: KData; adg: Adgang; staff: boolean; autostart: boolean }) {
  const k = koncept(v.koncept)!;
  const farve = feltFarve(k.felt);
  const src = useFil(api, v.fil);
  const billede = useFil(api, v.miniature);
  const onTid = useVisning(api, v.id);
  const [slut, setSlut] = useState(false);
  const probs = data.problems.filter((p) => p.concept === k.id);
  const nummereret: Boble[] = probs.map((p, i) => ({ p, n: i + 1 }));
  const valgte = v.opgaver.length ? nummereret.filter((b) => v.opgaver.includes(b.p.id)) : nummereret.slice(0, 2 * SIDE);
  const laas = adg.laas(k);
  const f = fremdrift(data, k.id);
  const naeste = Math.max(1, probs.findIndex((p) => !data.status[p.id]?.solved) + 1);

  // Stregerne fra videoen til boblerne måles, når alt står på plads, og igen når vinduet ændrer størrelse.
  const felt = useRef<HTMLDivElement>(null);
  const midte = useRef<HTMLDivElement>(null);
  const [linjer, setLinjer] = useState<{ id: string; d: string }[]>([]);
  const [str, setStr] = useState({ w: 0, h: 0 });
  const noegle = valgte.map((b) => b.p.id).join();
  useLayoutEffect(() => {
    const maal = () => {
      const o = felt.current!, m = midte.current!;
      const mx = m.offsetLeft, my = m.offsetTop, mb = m.offsetWidth, mh = m.offsetHeight;
      setStr({ w: o.offsetWidth, h: o.offsetHeight });
      setLinjer([...o.querySelectorAll<HTMLElement>('[data-boble]')].map((el) => {
        const cx = el.offsetLeft + el.offsetWidth / 2, cy = el.offsetTop + 32; // cirklens midte (64 px)
        // Boblen flyver ud fra videoens midte.
        el.style.setProperty('--fx', `${mx + mb / 2 - cx}px`);
        el.style.setProperty('--fy', `${my + mh / 2 - cy}px`);
        const px = Math.max(mx + 12, Math.min(mx + mb - 12, cx)), py = Math.max(my + 12, Math.min(my + mh - 12, cy + (my + mh / 2 - cy) * 0.35));
        const side = cx < mx || cx > mx + mb;
        const d = side ? `M${px} ${py} C${(px + cx) / 2} ${py} ${(px + cx) / 2} ${cy} ${cx} ${cy}` : `M${cx} ${my + mh - 12} L${cx} ${cy}`;
        return { id: el.dataset.boble!, d };
      }));
    };
    maal();
    const ro = new ResizeObserver(maal);
    ro.observe(felt.current!); ro.observe(midte.current!);
    return () => ro.disconnect();
  }, [noegle, data.loaded, src]);

  const boble = (b: Boble, i: number) => <Boblen key={b.p.id} b={b} i={i} konceptId={k.id} data={data} laas={laas} />;
  return (
    <div className="space-y-6" style={{ ['--farve' as string]: farve }}>
      <div className="flex flex-wrap items-center gap-4">
        <a href="#koncepter" className="rounded-lg px-3 py-2 text-sm font-semibold ring-1 ring-slate-300 hover:bg-white">← Alle videoer</a>
        <span className="svaev h-12 w-12">{KONCEPT_IKON[k.ikon]}</span>
        <div className="min-w-0">
          <h1 className="text-2xl font-bold leading-tight">{v.titel}</h1>
          <p className="text-sm text-slate-500">{feltNavn(k.felt)}{k.navn !== v.titel && ` · ${k.navn}`}</p>
        </div>
        {!v.synlig && <span className="rounded-full bg-amber-400 px-2.5 py-1 text-xs font-bold text-amber-950">Skjult for elever</span>}
      </div>

      <div ref={felt} className="videofelt relative">
        <svg className="videolinjer pointer-events-none absolute inset-0 hidden lg:block" width={str.w} height={str.h} aria-hidden="true">
          {linjer.map((l, i) => <path key={l.id} d={l.d} pathLength={1} className="gren" fill="none" stroke={farve} strokeOpacity={laas ? 0.3 : 0.6} strokeWidth="2.5" strokeLinecap="round" style={{ animationDelay: `${450 + i * 90}ms` }} />)}
        </svg>
        <div className="videoside venstre">{valgte.slice(0, SIDE).map((b, i) => boble(b, i))}</div>
        <div ref={midte} className="videomidte relative z-10">
          {src ? <Afspiller src={src} poster={billede} vtt={v.undertekster} musik={v.musik} varighed={v.varighed} titel={v.titel} onSlut={() => setSlut(true)} onTid={onTid} autostart={autostart} />
            : <div className="grid aspect-video place-items-center rounded-2xl bg-[#1a1b26] text-sm text-[#a9b1d6]">{src === null ? 'Videoen kunne ikke hentes. Prøv at genindlæse siden.' : <Spinner />}</div>}
        </div>
        <div className="videoside hoejre">{valgte.slice(SIDE, 2 * SIDE).map((b, i) => boble(b, i + SIDE))}</div>
        {valgte.length > 2 * SIDE && <div className="videobund">{valgte.slice(2 * SIDE).map((b, i) => boble(b, i + 2 * SIDE))}</div>}
      </div>

      <div className="flex flex-col items-center gap-3 text-center">
        {laas ? (
          <p className="flex items-center gap-2 rounded-xl bg-white px-4 py-3 text-sm font-semibold ring-1 ring-slate-200"><IkonLaas />Opgaverne er låst: {laas}</p>
        ) : probs.length > 0 && (
          <a href={`#koncept/${k.id}/opg/${naeste}`} className={'rounded-xl px-6 py-3 font-bold text-on-f transition hover:-translate-y-0.5 ' + (slut ? 'bliv-puls' : '')}
            style={{ background: farve, boxShadow: `0 4px 0 color-mix(in srgb, ${farve} 55%, #000)`, ['--puls' as string]: farve }}>{f.loest ? 'Fortsæt med opgaverne' : 'Løs opgaverne'} →</a>
        )}
        {v.beskrivelse && <MathTekst tekst={v.beskrivelse} />}
      </div>

      <div className="mx-auto max-w-3xl"><Kommentarer api={api} video={v.id} staff={staff} /></div>
    </div>
  );
}

// Beskrivelsen er skrevet af en mentor som ren tekst med matematik i \( \); < og & må ikke blive til HTML.
const MathTekst = ({ tekst }: { tekst: string }) => (
  <MathHtml className="max-w-2xl whitespace-pre-line text-sm text-slate-600" html={tekst.replace(/&/g, '&amp;').replace(/</g, '&lt;')} />
);

function Boblen({ b: { p, n }, i, konceptId, data, laas }: { b: Boble; i: number; konceptId: string; data: KData; laas: string | null }) {
  const s = data.status[p.id];
  const niv = p.niveau ? NIVEAU[p.niveau] : null;
  const indhold = (
    <>
      <span className="boblecirkel relative grid h-16 w-16 place-items-center rounded-full bg-white text-xl font-black shadow-lg transition"
        style={{ border: `4px solid ${niv?.farve ?? 'var(--farve)'}`, ...(s?.solved ? { background: niv?.farve ?? 'var(--farve)', color: 'var(--on-f)' } : {}) }}>
        {laas ? <IkonLaas className="h-6 w-6" /> : n}
        {s?.solved && <span className="absolute -right-1.5 -top-1.5 grid h-6 w-6 place-items-center rounded-full bg-white text-sm ring-2" style={{ color: niv?.farve, ['--tw-ring-color' as string]: niv?.farve }}>✓</span>}
      </span>
      <span className="mt-1.5 text-xs font-semibold">Opgave {n}</span>
    </>
  );
  const klasse = 'boble flex flex-col items-center';
  const style = { animationDelay: `${350 + i * 90}ms` };
  const label = `Opgave ${n}${niv ? `, ${niv.navn.toLowerCase()}` : ''}${s?.solved ? ', løst' : s?.pending ? ', venter på feedback' : ''}`;
  return laas
    ? <span data-boble={p.id} className={klasse + ' laast opacity-70'} style={style} title={laas} aria-label={`${label}, låst: ${laas}`} role="img">{indhold}</span>
    : <a data-boble={p.id} href={`#koncept/${konceptId}/opg/${n}`} className={klasse} style={style} title={label} aria-label={label}>{indhold}</a>;
}
