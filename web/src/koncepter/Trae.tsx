import { useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react';
import type { NotifLektie } from '../api';
import MathHtml from '../MathHtml';
import { VIS_LEKTIER } from '../Notifikationer';
import { lektieFlag, lektieTitel } from '../moeder';
import { FELTER, KONCEPTER, SKJULTE_GRENE, feltFarve, feltNavn, koncept, type Felt, type Koncept } from './data';
import { KONCEPT_IKON, IkonLaas } from './icons';
import { fremdrift, kravTekst, lektieNu, naeste, type Adgang, type Fremdrift, type KData } from './state';
import { klik } from './lyd';
import { TestKnude, TestKort } from './Test';

// Forsiden: træet. Regneteknik er rødderne og stammen; den deler sig i fem grene (Kombinatorik, Geometri,
// Bevisteknikker, Talteori, Algebra), og koncepterne sidder op ad hver gren, fra grundlæggende til avanceret. Klik på et koncept
// for at se et lille kort med "Start". Gruppens lektier (Admin → Løs inden) lyser i guld: lyset løber fra stammen ud til dem. På smalle skærme vises felterne i stedet under hinanden som en snoet sti.

// Grenene fra venstre mod højre. Skjulte grene (se SKJULTE_GRENE) er ikke med, og resten står midt over stammen.
const GRENE: Felt[] = ['kombinatorik', 'geometri', 'bevisteknikker', 'talteori', 'algebra'];
// Lærredet vokser med den længste gren, så det øverste koncept altid har plads (ikonet stikker op over piedestalen)
// og aldrig lægger sig oven på kortet "Fortsæt hvor du slap" og felt-knapperne.
const TRIN = 98, TOP_Y = 110;
const W = 1280, MIDT = W / 2;
type Pos = { x: number; y: number };

function layout(grene: Felt[]) {
  const laengst = Math.max(...grene.map((f) => KONCEPTER.filter((c) => c.felt === f).length));
  const DY = Math.max(0, TOP_Y + 140 + (laengst - 1) * TRIN - 930);
  const H = 1450 + DY, HUB_Y = 930 + DY, REGNE_Y = 1200 + DY;
  const TEST_Y = 1080 + DY; // Regneteknik-testen på stammen
  const KOL = Object.fromEntries(grene.map((f, i) => [f, MIDT + (i - (grene.length - 1) / 2) * 250])) as Record<Felt, number>;
  const pos: Record<string, Pos> = {};
  const hubs = { regneteknik: { x: MIDT, y: REGNE_Y }, ...Object.fromEntries(grene.map((f) => [f, { x: KOL[f], y: HUB_Y }])) } as Record<Felt, Pos>;
  const regne = KONCEPTER.filter((c) => c.felt === 'regneteknik');
  regne.forEach((c, i) => { pos[c.id] = { x: MIDT + (i - (regne.length - 1) / 2) * 135, y: REGNE_Y + 150 + (i % 2) * 40 }; });
  for (const f of grene) {
    KONCEPTER.filter((c) => c.felt === f).forEach((c, i) => { pos[c.id] = { x: KOL[f] + (i % 2 ? 58 : -58), y: HUB_Y - 140 - i * TRIN }; });
  }
  return { pos, hubs, KOL, H, HUB_Y, REGNE_Y, TEST_Y };
}
const kurve = (a: Pos, b: Pos) => `M${a.x},${a.y} C${a.x},${(a.y + b.y) / 2} ${b.x},${(a.y + b.y) / 2} ${b.x},${b.y}`;

function useSmal() {
  const q = '(max-width: 767px)';
  const [smal, setSmal] = useState(() => matchMedia(q).matches);
  useEffect(() => {
    const m = matchMedia(q);
    const on = () => setSmal(m.matches);
    m.addEventListener('change', on);
    return () => m.removeEventListener('change', on);
  }, []);
  return smal;
}

const aaben = (c: Koncept) => { location.hash = `koncept/${c.id}`; };

export default function Trae({ data, adg }: { data: KData; adg: Adgang }) {
  const smal = useSmal();
  // Fra Min træningsplan ("Til træet →"): fremhæv det felt, eleven kom fra.
  const [felt, setFelt] = useState<Felt | null>(() => {
    const f = sessionStorage.getItem('trae-felt') as Felt | null;
    sessionStorage.removeItem('trae-felt');
    return f;
  });
  useEffect(() => {
    if (felt) setTimeout(() => document.getElementById(`felt-${felt}`)?.scrollIntoView({ behavior: 'smooth', block: 'center' }), 400);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);
  const [valgt, setValgt] = useState<string | null>(null);
  const forslag = naeste(data, adg);
  const lektie = lektieNu(data);
  const lek = useMemo(() => new Set(lektie?.koncepter.filter((id) => koncept(id))), [lektie]);
  // "Vis i træet" (og klokken): alt andet end lektierne dæmpes, og siden ruller hen til dem.
  const [spot, setSpot] = useState(false);
  const visLektier = () => {
    if (!lek.size) return;
    setFelt(null); setValgt(null); setSpot(true);
    setTimeout(() => [...lek].flatMap((id) => document.getElementById(`koncept-${id}`) ?? [])
      .sort((a, b) => a.getBoundingClientRect().top - b.getBoundingClientRect().top)[0]?.scrollIntoView({ behavior: 'smooth', block: 'center' }), 150);
  };
  useEffect(() => {
    if (!data.loaded) return;
    const vis = () => { sessionStorage.removeItem(VIS_LEKTIER); visLektier(); };
    if (sessionStorage.getItem(VIS_LEKTIER)) vis();
    addEventListener(VIS_LEKTIER, vis);
    return () => removeEventListener(VIS_LEKTIER, vis);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [data.loaded, lek]);
  const nogetSkjult = FELTER.some((f) => adg.skjult(f.id));

  const vaelgFelt = (f: Felt) => {
    const ny = felt === f ? null : f;
    setFelt(ny);
    setSpot(false);
    setValgt(null);
    if (ny) document.getElementById(`felt-${ny}`)?.scrollIntoView({ behavior: 'smooth', block: 'center' });
  };

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <h1 className="text-2xl font-bold">Hvad skal vi træne i dag?</h1>
          <p className="mt-1 text-sm text-slate-600">Vælg et koncept i træet. Start nede ved rødderne, og klatr op ad grenene.</p>
        </div>
      </div>

      {lektie && <LektieKort l={lektie} data={data} spot={spot} onSpot={() => (spot ? setSpot(false) : visLektier())} />}
      {forslag && <Forslag k={forslag} f={fremdrift(data, forslag.id)} />}

      {/* Felterne som chips (som emnerne øverst hos Brilliant). */}
      <div className="-mx-1 flex gap-2 overflow-x-auto px-1 pb-1">
        {FELTER.filter((f) => !adg.skjult(f.id)).map((f) => (
          <button key={f.id} onClick={() => vaelgFelt(f.id)} aria-pressed={felt === f.id}
            className={'flex shrink-0 items-center gap-2 rounded-xl border-2 px-3 py-2 text-sm font-semibold transition '
              + (felt === f.id ? 'shadow-lg' : 'border-slate-200 bg-white hover:-translate-y-0.5 hover:border-slate-300')}
            style={felt === f.id ? { borderColor: feltFarve(f.id), background: `color-mix(in srgb, ${feltFarve(f.id)} 16%, var(--color-white))` } : undefined}>
            <span className="flex h-7 w-7 items-center justify-center rounded-lg text-sm font-black text-on-f" style={{ background: feltFarve(f.id) }}>{f.tegn}</span>
            {f.navn}
          </button>
        ))}
      </div>

      {nogetSkjult && data.loaded && <NyeGrene adg={adg} />}
      {adg.alt && (
        <p className="text-sm text-slate-500">
          For eleverne er {SKJULTE_GRENE.felter.map(feltNavn).join(' og ')} skjult, indtil de har løst {kravTekst()}. De grå koncepter er ikke tjekket endnu og er lukkede for eleverne.
        </p>
      )}

      {/* Elever: vent på status, så de skjulte grene ikke springer ind, når den er hentet. */}
      {!data.loaded && !adg.alt ? <div className="py-24 text-center text-slate-500">Henter …</div>
        : smal ? <Sti data={data} adg={adg} lek={lek} spot={spot} valgt={valgt} setValgt={setValgt} /> : <Laerred data={data} adg={adg} lek={lek} spot={spot} felt={felt} valgt={valgt} setValgt={setValgt} />}
    </div>
  );
}

// Elevens vej til de skjulte grene.
function NyeGrene({ adg }: { adg: Adgang }) {
  return (
    <div className="flex flex-wrap items-center gap-x-6 gap-y-3 rounded-2xl border border-slate-200 bg-white px-4 py-3 shadow-sm">
      <p className="flex min-w-0 items-center gap-2 text-sm font-semibold"><IkonLaas className="h-4 w-4 shrink-0 text-slate-500" /> Løs {kravTekst()}, så vokser der nye grene på træet.</p>
      {adg.krav.map((x) => (
        <div key={x.felt} className="flex items-center gap-2 text-xs font-semibold" style={{ color: feltFarve(x.felt) }}>
          {feltNavn(x.felt)}
          <Bar f={{ total: x.antal, loest: Math.min(x.loest, x.antal), venter: 0 }} farve={feltFarve(x.felt)} className="w-24" />
          <span className="tabular-nums text-slate-500">{Math.min(x.loest, x.antal)}/{x.antal}</span>
        </div>
      ))}
    </div>
  );
}

// Gruppens lektier: hvornår, mentorens besked og hvert koncept med fremdrift.
function LektieKort({ l, data, spot, onSpot }: { l: NotifLektie; data: KData; spot: boolean; onSpot: () => void }) {
  const ks = l.koncepter.map(koncept).filter((k): k is Koncept => !!k);
  return (
    <section className="lektie-kort rounded-2xl p-4 shadow-sm sm:p-5" aria-label="Løs inden næste møde">
      <div className="flex flex-wrap items-center gap-x-3 gap-y-2">
        <h2 className="text-lg font-bold">{lektieTitel(l.moede_tid)}</h2>
        {ks.length > 0 && (
          <button onClick={() => { klik(); onSpot(); }} aria-pressed={spot}
            className="ml-auto rounded-lg px-3 py-1.5 text-sm font-semibold ring-1 ring-amber-400 transition hover:bg-amber-100">
            {spot ? 'Vis hele træet' : 'Vis i træet'}
          </button>
        )}
      </div>
      {l.besked && <p className="mt-2 whitespace-pre-line break-words text-sm text-slate-700">{l.besked}</p>}
      {ks.length > 0 && (
        <div className="mt-3 grid gap-2 sm:grid-cols-2">
          {ks.map((k) => {
            const f = fremdrift(data, k.id);
            const klaret = f.total > 0 && f.loest === f.total;
            return (
              <button key={k.id} onClick={() => { klik(); aaben(k); }} style={{ ['--f' as string]: feltFarve(k.felt) }}
                className="flex items-center gap-3 rounded-xl border border-slate-200 bg-white p-3 text-left transition hover:-translate-y-0.5 hover:border-amber-400">
                <span className="h-11 w-11 shrink-0">{KONCEPT_IKON[k.ikon]}</span>
                <span className="min-w-0 flex-1">
                  <span className="block font-bold leading-tight">{k.navn}</span>
                  {f.total > 0 && <Bar f={f} farve={feltFarve(k.felt)} className="mt-2" />}
                </span>
                <span className="shrink-0 text-sm font-bold" style={{ color: klaret ? 'var(--color-emerald-700)' : feltFarve(k.felt) }}>
                  {klaret ? 'Klaret ✓' : f.loest ? 'Fortsæt →' : 'Start →'}
                </span>
              </button>
            );
          })}
        </div>
      )}
    </section>
  );
}

function Forslag({ k, f }: { k: Koncept; f: Fremdrift }) {
  return (
    <div className="flex items-center gap-4 rounded-2xl border border-slate-200 bg-white p-4 shadow-sm" style={{ ['--f' as string]: feltFarve(k.felt) }}>
      <div className="svaev h-16 w-16 shrink-0">{KONCEPT_IKON[k.ikon]}</div>
      <div className="min-w-0 flex-1">
        <div className="text-xs font-semibold uppercase tracking-wide" style={{ color: feltFarve(k.felt) }}>{f.loest ? 'Fortsæt hvor du slap' : 'Et godt sted at starte'}</div>
        <div className="text-lg font-bold">{k.navn}</div>
        <Bar f={f} farve={feltFarve(k.felt)} className="mt-1.5 max-w-xs" />
      </div>
      <button onClick={() => { klik(); aaben(k); }} className="shrink-0 rounded-xl px-5 py-2.5 font-bold text-on-f shadow-md transition hover:brightness-110 active:translate-y-0.5"
        style={{ background: feltFarve(k.felt), boxShadow: `0 4px 0 color-mix(in srgb, ${feltFarve(k.felt)} 55%, #000)` }}>
        {f.loest ? 'Fortsæt' : 'Start'}
      </button>
    </div>
  );
}

export function Bar({ f, farve, className = '' }: { f: Fremdrift; farve: string; className?: string }) {
  const pct = f.total ? (100 * f.loest) / f.total : 0;
  const pctV = f.total ? (100 * f.venter) / f.total : 0;
  return (
    <div className={'flex h-2 overflow-hidden rounded-full bg-slate-200 ' + className}>
      <div className="fyld h-full rounded-full" style={{ width: `${pct}%`, background: farve }} />
      <div className="fyld h-full" style={{ width: `${pctV}%`, background: `color-mix(in srgb, ${farve} 40%, transparent)` }} />
    </div>
  );
}

// ------------------------------------------------------------------ Bred skærm: hele træet på ét lærred
function Laerred({ data, adg, lek, spot, felt, valgt, setValgt }: { data: KData; adg: Adgang; lek: Set<string>; spot: boolean; felt: Felt | null; valgt: string | null; setValgt: (id: string | null) => void }) {
  const box = useRef<HTMLDivElement>(null);
  const [s, setS] = useState(1);
  useLayoutEffect(() => {
    const el = box.current!;
    const ro = new ResizeObserver(() => setS(Math.min(1, el.clientWidth / W)));
    ro.observe(el);
    return () => ro.disconnect();
  }, []);
  const vist = GRENE.filter((f) => !adg.skjult(f));
  // eslint-disable-next-line react-hooks/exhaustive-deps
  const { pos, hubs, KOL, H, HUB_Y, REGNE_Y, TEST_Y } = useMemo(() => layout(vist), [vist.join()]);
  const koncepter = KONCEPTER.filter((c) => pos[c.id]);
  const dim = (f: Felt) => (spot || (felt && felt !== f) ? 0.22 : 1);
  const dimK = (c: Koncept) => (spot && lek.has(c.id) ? 1 : dim(c.felt));
  const fr = useMemo(() => Object.fromEntries(KONCEPTER.map((c) => [c.id, fremdrift(data, c.id)])), [data]);
  const klaret = (id: string) => fr[id].total > 0 && fr[id].loest === fr[id].total;
  // Grenen op til et koncept lyser, når det forrige er klaret (de grå springes over).
  const lyser = (cs: Koncept[], i: number) => { const foer = cs.slice(0, i).filter((c) => !adg.graa(c)).pop(); return !foer || klaret(foer.id); };

  // Grenene: stamme, de viste grene, kæderne op ad hver gren og rødderne under Regneteknik.
  const grene: { d: string; f: Felt; w: number; delay: number; lys: boolean }[] = [];
  const stammeTop = { x: MIDT, y: HUB_Y + 120 };
  grene.push({ d: `M${MIDT},${REGNE_Y - 30} L${MIDT},${stammeTop.y}`, f: 'regneteknik', w: 26, delay: 0, lys: true });
  for (const f of vist) {
    grene.push({ d: kurve(stammeTop, { x: KOL[f], y: HUB_Y + 30 }), f, w: 16, delay: 0.35, lys: true });
    const cs = KONCEPTER.filter((c) => c.felt === f);
    cs.forEach((c, i) => {
      const fra = i === 0 ? { x: KOL[f], y: HUB_Y - 30 } : pos[cs[i - 1].id];
      grene.push({ d: kurve(fra, pos[c.id]), f, w: 7, delay: 0.75 + i * 0.1, lys: lyser(cs, i) });
    });
  }
  KONCEPTER.filter((c) => c.felt === 'regneteknik').forEach((c, i) => {
    grene.push({ d: kurve({ x: MIDT, y: REGNE_Y + 30 }, pos[c.id]), f: 'regneteknik', w: 7, delay: 0.2 + i * 0.08, lys: true });
  });

  // Guldlyset: fra stammen, op ad grenen og ud til det yderste lektie-koncept på hver gren.
  const lys: string[] = [];
  for (const f of ['regneteknik', ...vist] as Felt[]) {
    const cs = KONCEPTER.filter((c) => c.felt === f);
    const sidste = Math.max(...cs.map((c, i) => (lek.has(c.id) ? i : -1)));
    if (sidste < 0) continue;
    if (f === 'regneteknik') { cs.filter((c) => lek.has(c.id)).forEach((c) => lys.push(kurve({ x: MIDT, y: REGNE_Y + 30 }, pos[c.id]))); continue; }
    lys.push(kurve(stammeTop, { x: KOL[f], y: HUB_Y + 30 }));
    for (let i = 0; i <= sidste; i++) lys.push(kurve(i ? pos[cs[i - 1].id] : { x: KOL[f], y: HUB_Y - 30 }, pos[cs[i].id]));
  }

  const v = valgt ? KONCEPTER.find((c) => c.id === valgt)! : null;
  return (
    <div ref={box} className="relative w-full" style={{ height: H * s, overflowX: 'clip', overflowY: 'visible' }} onClick={() => setValgt(null)}>
      <div className="absolute left-0 top-0 origin-top-left" style={{ width: W, height: H, transform: `scale(${s})` }}>
        <svg className="absolute inset-0" width={W} height={H} aria-hidden="true">
          <defs>
            <radialGradient id="jord" cx="50%" cy="50%" r="50%">
              <stop offset="0%" stopColor="var(--f-regneteknik)" stopOpacity=".18" />
              <stop offset="100%" stopColor="var(--f-regneteknik)" stopOpacity="0" />
            </radialGradient>
          </defs>
          <ellipse cx={MIDT} cy={REGNE_Y + 160} rx={470} ry={150} fill="url(#jord)" />
          {grene.map((g, i) => (
            <path key={i} d={g.d} pathLength={1} className="gren" fill="none" strokeLinecap="round"
              stroke={feltFarve(g.f)} strokeWidth={g.w}
              style={{ animationDelay: `${g.delay}s`, opacity: dim(g.f) * (g.lys ? 0.85 : 0.3), transition: 'opacity .3s' }} />
          ))}
          {lys.map((d) => <g key={d}><path d={d} className="lektie-skaer" /><path d={d} className="lektie-lys" /></g>)}
        </svg>

        {FELTER.filter((f) => hubs[f.id]).map((f, i) => (
          <Hub key={f.id} id={f.id} navn={f.navn} tegn={f.tegn} pos={hubs[f.id]} opacity={dim(f.id)} delay={f.id === 'regneteknik' ? 0.05 : 0.55 + i * 0.05} />
        ))}

        {koncepter.map((c) => {
          const p = pos[c.id];
          const delay = c.felt === 'regneteknik' ? 0.3 + KONCEPTER.indexOf(c) * 0.06 : 0.85 + (KONCEPTER.filter((x) => x.felt === c.felt).indexOf(c)) * 0.1;
          return (
            <div key={c.id} id={`koncept-${c.id}`} className="absolute" style={{ left: p.x - 60, top: p.y - 30, width: 120, opacity: dimK(c), transition: 'opacity .3s' }}>
              <Knude k={c} f={fr[c.id]} laas={!!adg.laas(c)} graa={adg.graa(c)} lektie={lek.has(c.id) ? lektieFlag(lektieNu(data)!.moede_tid) : null} valgt={valgt === c.id} delay={delay}
                onClick={(e) => { e.stopPropagation(); klik(); setValgt(valgt === c.id ? null : c.id); }} />
            </div>
          );
        })}

        {/* Regneteknik-testen sidder på stammen, hvor rødderne bliver til grenene (se Test.tsx). */}
        <div className="absolute" style={{ left: MIDT - 60, top: TEST_Y - 40, width: 120, opacity: dim('regneteknik'), transition: 'opacity .3s' }}>
          <TestKnude data={data} valgt={valgt === 'test'} onClick={(e) => { e.stopPropagation(); klik(); setValgt(valgt === 'test' ? null : 'test'); }} />
        </div>
        {valgt === 'test' && (
          <div className="absolute z-20" style={{ left: MIDT + 75, top: TEST_Y - 70, width: 280 }} onClick={(e) => e.stopPropagation()}>
            <TestKort data={data} />
          </div>
        )}

        {v && (
          <div className="absolute z-20" style={{ left: Math.max(10, Math.min(W - 290, pos[v.id].x - 140)), top: pos[v.id].y > H - 320 ? pos[v.id].y - 300 : pos[v.id].y + 78, width: 280 }}
            onClick={(e) => e.stopPropagation()}>
            <KortPop k={v} f={fr[v.id]} laas={adg.laas(v)} graa={adg.graa(v)} />
          </div>
        )}
      </div>
    </div>
  );
}

function Hub({ id, navn, tegn, pos, opacity, delay }: { id: Felt; navn: string; tegn: string; pos: Pos; opacity: number; delay: number }) {
  return (
    <div id={`felt-${id}`} className="pop-ind absolute flex items-center gap-3 rounded-2xl border-2 bg-white px-4 py-2.5 shadow-lg"
      style={{ left: pos.x - 108, top: pos.y - 30, width: 216, borderColor: feltFarve(id), opacity, animationDelay: `${delay}s`,
        boxShadow: `0 6px 0 color-mix(in srgb, ${feltFarve(id)} 45%, #000)`, transition: 'opacity .3s' }}>
      <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl text-lg font-black text-on-f" style={{ background: feltFarve(id) }}>{tegn}</span>
      <span className="text-lg font-bold">{navn}</span>
    </div>
  );
}

// Et koncept: ikonet svæver over en piedestal i feltets farve, med en ring for fremdriften og navnet under.
function Knude({ k, f, laas, graa, lektie, valgt, delay, onClick }: { k: Koncept; f: Fremdrift; laas: boolean; graa: boolean; lektie: string | null; valgt: boolean; delay: number; onClick: (e: React.MouseEvent) => void }) {
  const tom = laas || graa || (f.total === 0 && !k.video);
  const klaret = !tom && f.loest === f.total;
  return (
    <button onClick={onClick} aria-expanded={valgt} title={k.navn}
      className={'knude pop-ind group flex w-full flex-col items-center outline-none ' + (valgt ? 'valgt ' : '') + (tom ? 'graa-k' : '')}
      style={{ ['--f' as string]: feltFarve(k.felt), animationDelay: `${delay}s` }}>
      <div className={'piedestal ' + (tom ? 'graa' : '')}>
        {lektie && !klaret && <><span className="lektie-ring" /><span className="lektie-ring to" /></>}
        <div className="side" /><div className="top" />
        <Ring f={f} />
        <div className={'ikon-holder ' + (tom ? 'opacity-60 grayscale-[.6]' : '')}>{KONCEPT_IKON[k.ikon]}</div>
        {laas && <span className="absolute -right-1 -top-9 flex h-6 w-6 items-center justify-center rounded-full bg-slate-200 text-slate-600 shadow" aria-label="Låst"><IkonLaas className="h-3.5 w-3.5" /></span>}
        {lektie && <span className={'lektie-flag ' + (klaret ? 'klaret' : '')}>{klaret ? 'Klaret' : lektie}</span>}
        {klaret && <span className="absolute -right-1 -top-9 flex h-6 w-6 items-center justify-center rounded-full bg-amber-400 text-xs font-black text-[#16161e] shadow">★</span>}
      </div>
      <span className={'relative z-10 mt-1 rounded-md bg-night/80 px-1.5 py-0.5 text-center text-[13px] font-semibold leading-tight ' + (tom ? 'text-slate-500' : 'text-fg')}>{k.navn}</span>
    </button>
  );
}

// Fremdriftsringen rundt om piedestalens top (en ellipse; strøget fylder den løste andel).
function Ring({ f }: { f: Fremdrift }) {
  if (!f.total) return null;
  const pct = f.loest / f.total;
  return (
    <svg className="pointer-events-none absolute -inset-x-[5px] -top-[5px]" width={94} height={54} viewBox="0 0 94 54">
      <ellipse cx={47} cy={27} rx={44} ry={24} fill="none" stroke="var(--color-slate-300)" strokeWidth={3} opacity={0.6} />
      <ellipse cx={47} cy={27} rx={44} ry={24} fill="none" stroke="var(--color-amber-400)" strokeWidth={3.5} pathLength={1}
        strokeDasharray={`${pct} 1`} strokeLinecap="round" transform="rotate(-90 47 27)" style={{ transition: 'stroke-dasharray .7s' }} />
    </svg>
  );
}

function KortPop({ k, f, laas, graa }: { k: Koncept; f: Fremdrift; laas: string | null; graa: boolean }) {
  const farve = feltFarve(k.felt);
  if (laas) {
    return (
      <div className="pop rounded-2xl border border-slate-200 bg-white p-4 text-center shadow-2xl">
        <div className="text-lg font-bold">{k.navn}</div>
        <MathHtml html={k.kort} inline className="mt-1 block text-sm text-slate-600" />
        <p className="mt-3 flex items-center justify-center gap-2 rounded-xl bg-slate-100 px-3 py-2.5 text-sm font-semibold text-slate-600"><IkonLaas className="h-4 w-4 shrink-0" /> {laas}</p>
      </div>
    );
  }
  const tekst = f.total === 0 ? (k.video ? 'Se video' : 'Kig ind') : f.loest === 0 ? 'Start' : f.loest === f.total ? 'Gentag' : 'Fortsæt';
  return (
    <div className="pop rounded-2xl border border-slate-200 bg-white p-4 text-center shadow-2xl" style={{ ['--f' as string]: farve }}>
      <div className="text-lg font-bold">{k.navn}</div>
      <MathHtml html={k.kort} inline className="mt-1 block text-sm text-slate-600" />
      {f.total > 0 ? <Bar f={f} farve={farve} className="mx-auto mt-3 w-40" /> : <p className="mt-2 text-xs font-semibold text-slate-500">Opgaverne kommer snart</p>}
      {graa && <p className="mt-2 text-xs font-semibold text-slate-500">Ikke tjekket endnu · lukket for eleverne</p>}
      <button onClick={() => { klik(); aaben(k); }}
        className="mt-4 w-full rounded-xl px-4 py-2.5 font-bold text-on-f transition hover:brightness-110 active:translate-y-0.5"
        style={{ background: farve, boxShadow: `0 4px 0 color-mix(in srgb, ${farve} 55%, #000)` }}>
        {tekst}
      </button>
    </div>
  );
}

// ------------------------------------------------------------------ Smal skærm: én snoet sti pr. felt
function Sti({ data, adg, lek, spot, valgt, setValgt }: { data: KData; adg: Adgang; lek: Set<string>; spot: boolean; valgt: string | null; setValgt: (id: string | null) => void }) {
  const ryk = [0, 56, 84, 56, 0, -56, -84, -56];
  return (
    <div className="space-y-6">
      {FELTER.filter((f) => !adg.skjult(f.id)).map((f) => (
        <section key={f.id} id={`felt-${f.id}`} className="scroll-mt-20">
          <div className="sticky top-[60px] z-10 rounded-2xl border-2 bg-white px-4 py-3 text-center shadow-md" style={{ borderColor: feltFarve(f.id) }}>
            <div className="text-[11px] font-bold uppercase tracking-widest" style={{ color: feltFarve(f.id) }}>{f.tegn}</div>
            <div className="font-bold">{f.navn}</div>
          </div>
          <div className="mt-4 flex flex-col items-center gap-4">
            {KONCEPTER.filter((c) => c.felt === f.id).map((c, i) => {
              const fr = fremdrift(data, c.id);
              return (
                <div key={c.id} id={`koncept-${c.id}`} className={'flex w-full flex-col items-center transition-opacity ' + (lek.has(c.id) ? 'pt-6' : spot ? 'opacity-25' : '')}>
                  <div style={{ transform: `translateX(${ryk[i % ryk.length]}px)`, width: 120 }}>
                    <Knude k={c} f={fr} laas={!!adg.laas(c)} graa={adg.graa(c)} lektie={lek.has(c.id) ? lektieFlag(lektieNu(data)!.moede_tid) : null} valgt={valgt === c.id} delay={i * 0.06} onClick={() => { klik(); setValgt(valgt === c.id ? null : c.id); }} />
                  </div>
                  {valgt === c.id && <div className="mt-3 w-full max-w-xs"><KortPop k={c} f={fr} laas={adg.laas(c)} graa={adg.graa(c)} /></div>}
                </div>
              );
            })}
          </div>
          {f.id === 'regneteknik' && (
            <div className="mt-6 flex flex-col items-center">
              <div style={{ width: 120 }}>
                <TestKnude data={data} valgt={valgt === 'test'} onClick={() => { klik(); setValgt(valgt === 'test' ? null : 'test'); }} />
              </div>
              {valgt === 'test' && <div className="mt-3 w-full max-w-xs"><TestKort data={data} /></div>}
            </div>
          )}
        </section>
      ))}
    </div>
  );
}
