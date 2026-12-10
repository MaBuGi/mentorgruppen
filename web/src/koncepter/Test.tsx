// Regneteknik-testen (se test.ts). Knuden sidder på træets stamme, der hvor Regneteknik-rødderne bliver til grenene:
// testen er porten fra regneteknikken til de fire felter.
// #test                     forsiden for det forsøg, eleven skal tage nu (eleven vælger ikke sæt); ellers resultatet
// #test/rtest-test[-2]      1./2. forsøg: ét emne ad gangen, svarene gemmes i browseren, intet rettes før afleveringen
// #test/<sæt>/resultat      resultatet: point i alt og pr. emne (= pr. koncept i Regneteknik), dine svar, prøv igen
// #test/oevesaet            øvesættene, som åbner, når testen er afleveret (bestået eller ej)
// #test/rtest-oeve-<n>[/…]  et øvesæt (som testen)
import { useEffect, useMemo, useState } from 'react';
import type { Api, R2Problem } from '../api';
import MathHtml from '../MathHtml';
import { feltFarve, koncept } from './data';
import { KONCEPT_IKON, IkonKryds } from './icons';
import { SvarFejl, forbered } from './udtryk';
import { fanfare, forkert, klik, rigtig } from './lyd';
import type { KData } from './state';
import {
  BESTAAET, EMNER, MAKS, OEVESAET, PR_EMNE, TEST, TEST2, aktivtForsoeg, emneScore, erForsoeg, senesteForsoeg, fmtTid, gemKladde, gemResultat, hentKladde, opgaver, point,
  oevesaetAabne, resultat, saet, scoreAf, testScore, type Resultat, type TestSti, type Udfald,
} from './test';

const FARVE = feltFarve('regneteknik');
const knapStil = (farve = FARVE) => ({ background: farve, boxShadow: `0 5px 0 color-mix(in srgb, ${farve} 55%, #000)` });

export default function Test({ api, data, sti }: { api: Api; data: KData; sti: TestSti }) {
  useEffect(() => { scrollTo(0, 0); }, [sti.id, sti.resultat, sti.oevesaet]);
  const s = sti.id ? saet(sti.id) : undefined;
  const res = s ? resultat(data, s.id) : null;
  const aktiv = aktivtForsoeg(data);
  const seneste = senesteForsoeg(data);
  const aabne = oevesaetAabne(data);
  // 2. forsøg må kun åbnes, når 1. forsøg er afleveret uden at være bestået (eller 2. forsøg allerede er i gang/taget).
  const maaTage = (id: string) => id === TEST.id || aktiv?.id === TEST2.id || !!resultat(data, TEST2.id);
  return (
    <div className="flex min-h-screen flex-col" style={{ ['--f' as string]: FARVE, ['--c' as string]: FARVE }}>
      {!data.loaded ? <div className="py-24 text-center text-slate-500">Henter …</div>
        : sti.oevesaet ? (aabne ? <Oevesaet data={data} /> : <Omdiriger to="test" />)
        : !s ? (aktiv ? <Forside data={data} f={aktiv} /> : <Omdiriger to={`test/${seneste!.id}/resultat`} />)
        : (erForsoeg(s.id) ? !maaTage(s.id) : !aabne) ? <Omdiriger to="test" />
        : <Saet api={api} data={data} sti={sti} id={s.id} res={res} />}
    </div>
  );
}

function Saet({ api, data, sti, id, res }: { api: Api; data: KData; sti: TestSti; id: string; res: Resultat | null }) {
  return (
    <>
      {res && !sti.resultat && !hentKladde(id) ? <Omdiriger to={`test/${id}/resultat`} />
        : sti.resultat && res ? <ResultatSide api={api} data={data} id={id} res={res} />
        : <Tag api={api} data={data} id={id} />}
    </>
  );
}

function Omdiriger({ to }: { to: string }) {
  useEffect(() => { location.replace(`#${to}`); }, [to]);
  return null;
}

function Top({ children, tilbage = 'trae', titel = 'Tilbage' }: { children?: React.ReactNode; tilbage?: string; titel?: string }) {
  return (
    <header className="sticky top-0 z-30 border-b border-slate-200 bg-night/95 backdrop-blur">
      <div className="mx-auto flex max-w-3xl items-center gap-3 px-4 py-3">
        <a href={`#${tilbage}`} title={titel} aria-label={titel} className="rounded-lg p-1.5 text-slate-600 hover:bg-slate-100 hover:text-fg">
          <IkonKryds className="h-6 w-6" />
        </a>
        {children}
      </div>
    </header>
  );
}

// ------------------------------------------------------------------ Skjoldet (knuden i træet og overskrifterne)
export function Skjold({ score, className = '' }: { score: number | null; className?: string }) {
  const pct = score === null ? 0 : score / MAKS;
  const d = 'M50 6 L88 20 V50 C88 74 70 90 50 98 C30 90 12 74 12 50 V20 Z';
  return (
    <svg viewBox="0 0 100 104" className={className} aria-hidden="true">
      <defs>
        <linearGradient id="skjold-g" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0" stopColor={`color-mix(in srgb, ${FARVE} 55%, #fff)`} />
          <stop offset="1" stopColor={FARVE} />
        </linearGradient>
      </defs>
      <path d={d} transform="translate(0 4)" fill={`color-mix(in srgb, ${FARVE} 45%, #0c0d14)`} />
      <path d={d} fill="url(#skjold-g)" />
      <path d={d} fill="none" stroke="var(--color-slate-300)" strokeWidth="5" opacity=".5" transform="translate(50 52) scale(.82) translate(-50 -52)" />
      {score !== null && (
        <path d={d} fill="none" stroke="var(--color-amber-400)" strokeWidth="5" pathLength={1} strokeDasharray={`${pct} 1`}
          strokeLinecap="round" transform="translate(50 52) scale(.82) translate(-50 -52)" style={{ transition: 'stroke-dasharray .7s' }} />
      )}
      <text x="50" y={score === null ? 62 : 56} textAnchor="middle" fontWeight="900" fontSize={score === null ? 22 : 26}
        fill="#16161e" style={{ fontFamily: 'var(--font-sans)' }}>{score === null ? 'TEST' : score}</text>
      {score !== null && <text x="50" y="74" textAnchor="middle" fontWeight="700" fontSize="11" fill="#16161e" opacity=".7">af {MAKS}</text>}
    </svg>
  );
}

// Knuden på stammen. Klik viser et lille kort med "Tag testen" (som koncepterne).
export function TestKnude({ data, valgt, onClick }: { data: KData; valgt: boolean; onClick: (e: React.MouseEvent) => void }) {
  const sc = testScore(data);
  return (
    <button onClick={onClick} aria-expanded={valgt} title="Regneteknik-test"
      className={'knude pop-ind group flex w-full flex-col items-center outline-none ' + (valgt ? 'valgt' : '')}
      style={{ ['--f' as string]: FARVE, animationDelay: '.7s' }}>
      <div className={'relative h-[74px] w-[70px] transition-transform duration-200 group-hover:-translate-y-1 group-hover:scale-105 ' + (valgt ? '-translate-y-1 scale-105' : '')}
        style={{ filter: `drop-shadow(0 4px 3px rgb(0 0 0 / .35))${valgt ? ` drop-shadow(0 0 14px color-mix(in srgb, ${FARVE} 60%, transparent))` : ''}` }}>
        <Skjold score={sc} className="h-full w-full" />
        {sc !== null && sc >= BESTAAET && <span className="absolute -right-2 -top-1 flex h-6 w-6 items-center justify-center rounded-full bg-amber-400 text-xs font-black text-[#16161e] shadow">★</span>}
      </div>
      <span className="relative z-10 mt-1 rounded-md bg-night/80 px-1.5 py-0.5 text-center text-[13px] font-semibold leading-tight text-fg">Regneteknik-test</span>
    </button>
  );
}

export function TestKort({ data }: { data: KData }) {
  const sc = testScore(data);
  const aktiv = aktivtForsoeg(data);
  const igang = !!aktiv && !!hentKladde(aktiv.id);
  const seneste = senesteForsoeg(data);
  return (
    <div className="pop rounded-2xl border border-slate-200 bg-white p-4 text-center shadow-2xl">
      <div className="text-lg font-bold">Regneteknik-test</div>
      <p className="mt-1 text-sm text-slate-600">30 opgaver: fem i hvert af de seks emner i Regneteknik. Du har to forsøg.</p>
      {sc !== null ? <p className="mt-2 text-sm font-semibold">Dit resultat: {sc} af {MAKS} point{sc >= BESTAAET ? ' · bestået ★' : ` (${BESTAAET} for at bestå)`}</p>
        : <p className="mt-2 text-xs font-semibold text-slate-500">Tag den, når du har trænet rødderne. Består du, åbner hele træet.</p>}
      <a href={aktiv ? '#test' : `#test/${seneste?.id}/resultat`} onClick={() => klik()}
        className="mt-4 block w-full rounded-xl px-4 py-2.5 font-bold text-on-f transition hover:brightness-110 active:translate-y-0.5"
        style={knapStil()}>{!aktiv ? 'Se resultatet' : igang ? 'Fortsæt testen' : aktiv.id === TEST2.id ? 'Tag 2. forsøg' : 'Tag testen'}</a>
      {aktiv && seneste && (
        <a href={`#test/${seneste.id}/resultat`} onClick={() => klik()} className="mt-2 block w-full rounded-xl px-4 py-2 text-sm font-bold ring-1 ring-slate-300 hover:bg-slate-50">Se dit resultat</a>
      )}
      {sc !== null && (
        <a href="#test/oevesaet" onClick={() => klik()} className="mt-2 block w-full rounded-xl px-4 py-2 text-sm font-bold ring-1 ring-slate-300 hover:bg-slate-50">Øvesæt →</a>
      )}
    </div>
  );
}

// ------------------------------------------------------------------ Forsiden (før testen)
function Emner() {
  return (
    <div className="mt-4 flex flex-wrap justify-center gap-1.5">
      {EMNER.map((e) => {
        const k = koncept(e.koncept);
        return (
          <span key={e.koncept} className="flex items-center gap-1.5 rounded-full border border-slate-200 bg-white py-1 pl-1 pr-3 text-sm font-semibold">
            <span className="h-6 w-6">{k && KONCEPT_IKON[k.ikon]}</span>{e.navn}
          </span>
        );
      })}
    </div>
  );
}

function Forside({ data, f }: { data: KData; f: typeof TEST }) {
  const k = hentKladde(f.id);
  const andet = f.id === TEST2.id;
  const foer = andet ? resultat(data, TEST.id) : null;
  const besvaret = k ? k.svar.filter((x) => x.trim()).length : 0;
  return (
    <>
      <Top titel="Tilbage til træet" />
      <main className="mx-auto w-full max-w-3xl flex-1 px-4 py-8">
        <div className="flex flex-col items-center text-center">
          <Skjold score={null} className="svaev pop-ind h-28 w-28" />
          <div className="mt-3 text-xs font-bold uppercase tracking-widest" style={{ color: FARVE }}>Regneteknik</div>
          <h1 className="mt-1 text-3xl font-bold">Regneteknik-test{andet ? ': 2. forsøg' : ''}</h1>
          {foer && <p className="mt-1 text-sm font-semibold text-slate-600">1. forsøg: {scoreAf(foer.udfald)} af {MAKS} point. Nu med nye opgaver.</p>}
          <p className="mt-2 max-w-lg text-slate-600">
            30 opgaver: fem i hvert emne, fra den letteste til den sværeste. Opgave 1–4 giver 1 point, opgave 5 giver 2,
            i alt {MAKS}. Du har bestået med {BESTAAET} point. Du får ingen svar undervejs: alt rettes, når du afleverer.
          </p>
          <Emner />
          <p className="mt-3 text-sm text-slate-500">Brug ca. en time. Lommeregner er ikke tilladt; papir og blyant er.</p>
          <p className="mt-1 text-sm font-semibold text-slate-600">{andet
            ? 'Det er dit sidste forsøg: øv dig gerne på øvesættene først. Består du, åbner hele træet med det samme.'
            : 'Består du, får du adgang til hele træet med det samme. Du har to forsøg; efter det første åbner otte øvesæt.'}</p>
          <a href={`#test/${f.id}`} onClick={() => klik()} className="mt-6 rounded-2xl px-8 py-3 text-lg font-bold text-on-f transition hover:brightness-110 active:translate-y-0.5"
            style={knapStil()}>{k ? `Fortsæt testen (${besvaret} af 30 besvaret)` : andet ? 'Start 2. forsøg' : 'Start testen'}</a>
          {andet && <a href="#test/oevesaet" className="mt-3 text-sm font-semibold underline">Til øvesættene</a>}
        </div>
      </main>
    </>
  );
}

// ------------------------------------------------------------------ Øvesættene (åbner, når testen er afleveret)
function Oevesaet({ data }: { data: KData }) {
  return (
    <>
      <Top tilbage={`test/${TEST.id}/resultat`} titel="Tilbage til dit testresultat" />
      <main className="mx-auto w-full max-w-3xl flex-1 px-4 py-8">
        <div className="flex flex-col items-center text-center">
          <div className="text-xs font-bold uppercase tracking-widest" style={{ color: FARVE }}>Regneteknik</div>
          <h1 className="mt-1 text-3xl font-bold">Øvesæt</h1>
          <p className="mt-2 max-w-lg text-slate-600">
            Ni sæt bygget som testen: 30 opgaver, fem i hvert emne, {MAKS} point. De står fra det letteste til det sværeste.
            Tag dem i rækkefølge, og træn de emner, der driller, i træet ind imellem.
          </p>
          <Emner />
        </div>

        <div className="mt-8 grid gap-3 sm:grid-cols-2">
          {OEVESAET.map((s, i) => {
            const r = resultat(data, s.id);
            const k = hentKladde(s.id);
            const sc = r ? scoreAf(r.udfald) : null;
            const besvaret = k ? k.svar.filter((x) => x.trim()).length : 0;
            return (
              <a key={s.id} href={`#test/${s.id}${r && !k ? '/resultat' : ''}`} onClick={() => klik()}
                className="pop-ind flex items-center gap-4 rounded-2xl border-2 border-slate-200 bg-white p-4 transition hover:-translate-y-0.5 hover:border-slate-300"
                style={{ animationDelay: `${i * 0.04}s`, ...(r ? { borderColor: `color-mix(in srgb, ${FARVE} 55%, transparent)` } : {}) }}>
                <span className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl text-lg font-black text-on-f" style={{ background: FARVE }}>{i + 1}</span>
                <span className="min-w-0 flex-1">
                  <span className="block font-bold">{s.navn}</span>
                  <span className="block text-sm text-slate-500">
                    {sc !== null ? `${sc} af ${MAKS} point${sc >= BESTAAET ? ' · ★' : ''}` : k ? `I gang: ${besvaret} af 30 besvaret` : 'Ikke taget endnu'}
                  </span>
                  {r && <span className="mt-1.5 flex gap-0.5">{EMNER.map((_, e) => { const x = emneScore(r.udfald, e); return <span key={e} className="h-1.5 flex-1 rounded-full" style={{ background: x.s === x.m ? FARVE : x.s ? `color-mix(in srgb, ${FARVE} 45%, var(--color-slate-200))` : 'var(--color-slate-200)' }} />; })}</span>}
                </span>
                <span className="text-sm font-bold" style={{ color: FARVE }}>{r && !k ? 'Se' : k ? 'Fortsæt' : 'Start'} →</span>
              </a>
            );
          })}
        </div>
      </main>
    </>
  );
}

// ------------------------------------------------------------------ Selve testen
const PLADS: Record<R2Problem['svartype'], (form: string | null) => string> = {
  tal: () => 'Dit svar, fx 12, −3 eller 3/4',
  udtryk: () => 'Dit svar, fx a^3, 2ab eller (a+b)/(a−b)',
  loesninger: (form) => ((form ?? 'x').includes(',') ? 'Fx (1, 2); (3, −4), "ingen" eller "uendeligt mange"' : `Fx ${form ?? 'x'} = −3 eller ${form ?? 'x'} = 2, "ingen" eller "alle"`),
};

function tjekForm(p: R2Problem, svar: string): { tex?: string; fejl?: string } {
  if (!svar.trim()) return {};
  if (p.svartype === 'tal') {
    return /^[+\-−]?\s*(\d+([.,]\d+)?|\d+\s*\/\s*\d+)$/.test(svar.trim()) ? {} : { fejl: 'Skriv et tal, fx 12, −3 eller 3/4.' };
  }
  try { return { tex: forbered(p.svartype, p.form, svar).tex }; } catch (e) {
    if (e instanceof SvarFejl) return { fejl: e.message };
    return { fejl: 'Det forstår jeg ikke.' };
  }
}

function SvarFelt({ p, svar, onSvar, autoFocus }: { p: R2Problem; svar: string; onSvar: (s: string) => void; autoFocus?: boolean }) {
  const [vist, setVist] = useState(svar);
  useEffect(() => { const t = setTimeout(() => setVist(svar), 300); return () => clearTimeout(t); }, [svar]);
  const t = tjekForm(p, vist);
  return (
    <div className="mt-4">
      <input value={svar} onChange={(e) => onSvar(e.target.value)} inputMode={p.svartype === 'tal' ? 'decimal' : 'text'}
        autoComplete="off" autoCapitalize="off" spellCheck={false} autoFocus={autoFocus && matchMedia('(pointer: fine)').matches}
        placeholder={PLADS[p.svartype](p.form)} aria-label="Dit svar" maxLength={120}
        className={'w-full rounded-xl border-2 bg-white px-4 py-2.5 text-lg outline-none transition focus:ring-4 '
          + (t.fejl ? 'border-amber-400 focus:ring-amber-400/20' : 'border-slate-300 focus:border-[var(--f)] focus:ring-[color-mix(in_srgb,var(--f)_25%,transparent)]')} />
      <div className="mt-1.5 min-h-5 text-sm">
        {t.fejl ? <span className="text-amber-700">{t.fejl}</span>
          : t.tex ? <span className="text-slate-600">Du har skrevet: <MathHtml html={`\\(${t.tex}\\)`} inline /></span>
          : null}
      </div>
    </div>
  );
}

function Tag({ api, data, id }: { api: Api; data: KData; id: string }) {
  const s = saet(id)!;
  const erTest = erForsoeg(id);
  const andet = id === TEST2.id;
  const tilbage = erTest ? 'test' : 'test/oevesaet';
  const ps = useMemo(() => opgaver(data, id), [data, id]);
  const [kladde, setKladde] = useState(() => hentKladde(id) ?? { svar: Array(30).fill(''), start: Date.now() });
  const [emne, setEmne] = useState(() => { const i = kladde.svar.findIndex((x) => !x.trim()); return i < 0 ? EMNER.length - 1 : Math.floor(i / PR_EMNE); });
  const [nu, setNu] = useState(Date.now());
  const [skjulUr, setSkjulUr] = useState(false);
  const [spoerg, setSpoerg] = useState(false);
  const [retter, setRetter] = useState<number | null>(null);
  const [fejl, setFejl] = useState<string | null>(null);
  useEffect(() => { gemKladde(id, kladde); }, [id, kladde]);
  useEffect(() => { const t = setInterval(() => setNu(Date.now()), 1000); return () => clearInterval(t); }, []);
  useEffect(() => { scrollTo({ top: 0, behavior: 'smooth' }); }, [emne]);

  if (ps.length !== EMNER.length * PR_EMNE) {
    return <><Top tilbage={tilbage} /><p className="py-24 text-center text-slate-500">Sættet er ikke lagt ind endnu.</p></>;
  }
  const saetSvar = (i: number, v: string) => setKladde((k) => ({ ...k, svar: k.svar.map((x, j) => (j === i ? v : x)) }));
  const besvaret = kladde.svar.filter((x) => x.trim()).length;
  const sek = (nu - kladde.start) / 1000;

  async function aflever() {
    setSpoerg(false); setFejl(null); setRetter(0);
    const udfald: Udfald[] = [];
    try {
      for (let i = 0; i < ps.length; i++) {
        const p = ps[i], svar = kladde.svar[i].trim();
        let u: Udfald = 'blank';
        if (svar && !tjekForm(p, svar).fejl) {
          const v = p.svartype === 'tal' ? undefined : forbered(p.svartype, p.form, svar).vaerdier;
          u = (await api.kCheck(p.id, svar, v)).rigtig ? 'rigtig' : 'forkert';
        } else if (!data.status[p.id]?.opened_at) {
          await api.kOpen(p.id); // så serveren ved, at sættet er afleveret
        }
        udfald.push(u);
        setRetter(i + 1);
      }
    } catch (e) {
      setFejl((e as Error).message);
      setRetter(null);
      return;
    }
    const r: Resultat & { svar: string[] } = { udfald, sek: Math.round(sek), dato: new Date().toISOString(), svar: kladde.svar };
    gemResultat(id, r);
    await data.reload();
    if (scoreAf(udfald) >= BESTAAET) fanfare(); else rigtig();
    location.hash = `test/${id}/resultat`;
  }

  const fra = emne * PR_EMNE;
  const k = koncept(EMNER[emne].koncept);
  return (
    <>
      <Top tilbage={erTest ? 'trae' : tilbage} titel="Gem og luk (dine svar bliver gemt)">
        {/* Fremdriften: 30 streger i seks grupper; et besvaret felt er fyldt. Klik på en gruppe for at gå til emnet. */}
        <div className="flex flex-1 items-center gap-2" role="progressbar" aria-valuemin={0} aria-valuemax={30} aria-valuenow={besvaret}>
          {EMNER.map((e, g) => (
            <button key={e.koncept} onClick={() => setEmne(g)} title={e.navn}
              className={'flex flex-1 gap-0.5 rounded-md p-1 transition hover:bg-slate-100 ' + (g === emne ? 'ring-2' : '')}
              style={{ ['--tw-ring-color' as string]: FARVE }}>
              {Array.from({ length: PR_EMNE }, (_, j) => (
                <span key={j} className="h-2.5 flex-1 rounded-full" style={{ background: kladde.svar[g * PR_EMNE + j].trim() ? FARVE : 'var(--color-slate-200)' }} />
              ))}
            </button>
          ))}
        </div>
        <button onClick={() => setSkjulUr(!skjulUr)} title={skjulUr ? 'Vis tiden' : 'Skjul tiden'}
          className="w-16 rounded-lg px-2 py-1 text-right font-mono text-sm tabular-nums text-slate-600 hover:bg-slate-100">
          {skjulUr ? '⏱' : fmtTid(sek)}
        </button>
      </Top>

      <main className="mx-auto w-full max-w-3xl flex-1 px-4 py-8">
        <div className="mb-6 flex items-center gap-4">
          <div className="h-16 w-16 shrink-0">{k && KONCEPT_IKON[k.ikon]}</div>
          <div>
            <div className="text-xs font-bold uppercase tracking-widest" style={{ color: FARVE }}>{erTest ? `Regneteknik-test${andet ? ' · 2. forsøg' : ''}` : s.navn} · emne {emne + 1} af {EMNER.length}</div>
            <h1 className="text-2xl font-bold">{EMNER[emne].navn}</h1>
          </div>
        </div>

        <div className="space-y-4">
          {ps.slice(fra, fra + PR_EMNE).map((p, j) => (
            <section key={p.id} className="pop-ind rounded-2xl border border-slate-200 bg-white p-5 shadow-sm" style={{ animationDelay: `${j * 0.04}s` }}>
              <div className="mb-2 flex items-center justify-between">
                <span className="font-bold" style={{ color: FARVE }}>Opgave {j + 1}</span>
                <span className="text-xs font-semibold text-slate-500">{point(fra + j)} point</span>
              </div>
              <MathHtml html={p.text} className="space-y-2 text-[17px] leading-relaxed" />
              <SvarFelt p={p} svar={kladde.svar[fra + j]} onSvar={(v) => saetSvar(fra + j, v)} autoFocus={j === 0} />
            </section>
          ))}
        </div>

        {fejl && <p className="mt-4 rounded-xl bg-rose-50 px-4 py-3 text-sm text-rose-800 ring-1 ring-rose-200">Afleveringen gik i stå: {fejl} Prøv igen.</p>}
        <div className="mt-6 flex items-center justify-between gap-3">
          <button onClick={() => { klik(); setEmne(emne - 1); }} disabled={emne === 0}
            className="rounded-xl px-4 py-2 font-semibold text-slate-600 hover:bg-slate-100 disabled:invisible">← {emne > 0 && EMNER[emne - 1].navn}</button>
          {emne < EMNER.length - 1 ? (
            <button onClick={() => { klik(); setEmne(emne + 1); }} className="rounded-xl px-5 py-2.5 font-bold text-on-f transition hover:brightness-110 active:translate-y-0.5" style={knapStil()}>
              {EMNER[emne + 1].navn} →
            </button>
          ) : (
            <button onClick={() => { klik(); setSpoerg(true); }} className="rounded-xl px-6 py-3 text-lg font-bold text-on-f transition hover:brightness-110 active:translate-y-0.5" style={knapStil()}>
              Aflever
            </button>
          )}
        </div>
        {emne < EMNER.length - 1 && (
          <p className="mt-4 text-center text-sm text-slate-500">
            {besvaret} af 30 besvaret · <button onClick={() => setSpoerg(true)} className="font-semibold underline">Aflever nu</button>
          </p>
        )}
      </main>

      {spoerg && (
        <div className="fixed inset-0 z-40 flex items-center justify-center bg-black/50 p-4" onClick={() => setSpoerg(false)}>
          <div role="dialog" aria-modal="true" className="pop w-full max-w-sm rounded-3xl border border-slate-200 bg-white p-7 text-center shadow-2xl" onClick={(e) => e.stopPropagation()}>
            <Skjold score={null} className="mx-auto h-20 w-20" />
            <h2 className="mt-3 text-xl font-bold">Aflever {erTest ? 'testen' : s.navn}?</h2>
            <p className="mt-2 text-sm text-slate-600">
              {besvaret < 30 ? `Du har besvaret ${besvaret} af 30 opgaver. De blanke giver 0 point.` : 'Du har besvaret alle 30 opgaver.'}
              {' '}Når du har afleveret, kan du ikke ændre dine svar, men du kan prøve de forkerte igen bagefter.
              {erTest && (andet ? ' Det er dit sidste forsøg.' : ' Består du ikke, får du ét forsøg mere med nye opgaver.')}
            </p>
            <div className="mt-6 grid gap-3">
              <button onClick={aflever} className="rounded-2xl px-6 py-3 text-lg font-bold text-on-f" style={knapStil()}>Ja, aflever</button>
              <button onClick={() => setSpoerg(false)} className="rounded-2xl px-6 py-3 font-semibold ring-1 ring-slate-300 hover:bg-slate-50">Nej, jeg regner videre</button>
            </div>
          </div>
        </div>
      )}
      {retter !== null && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 p-4">
          <div role="alertdialog" aria-live="polite" className="w-full max-w-xs rounded-3xl bg-white p-7 text-center shadow-2xl">
            <Skjold score={null} className="svaev mx-auto h-20 w-20" />
            <p className="mt-3 font-bold">Retter … {retter} af 30</p>
            <div className="mt-3 h-2 overflow-hidden rounded-full bg-slate-200"><div className="fyld h-full rounded-full" style={{ width: `${(100 * retter) / 30}%`, background: FARVE }} /></div>
          </div>
        </div>
      )}
    </>
  );
}

const sc0 = (r: Resultat) => scoreAf(r.udfald);

// ------------------------------------------------------------------ Resultatet
function ResultatSide({ api, data, id, res }: { api: Api; data: KData; id: string; res: Resultat & { svar?: string[] } }) {
  const s = saet(id)!;
  const erTest = erForsoeg(id);
  const andet = id === TEST2.id;
  const nyt = erTest && !andet && sc0(res) < BESTAAET && !resultat(data, TEST2.id); // 1. forsøg ikke bestået: 2. forsøg venter
  const ps = opgaver(data, id);
  const sc = scoreAf(res.udfald);
  const bestaaet = sc >= BESTAAET;
  const [aaben, setAaben] = useState<number | null>(null);
  const svageste = EMNER.map((e, i) => ({ e, i, ...emneScore(res.udfald, i) })).filter((x) => x.s < x.m).sort((a, b) => a.s / a.m - b.s / b.m);
  return (
    <>
      <Top tilbage={erTest ? 'trae' : 'test/oevesaet'} titel={erTest ? 'Tilbage til træet' : 'Til øvesættene'} />
      <main className="mx-auto w-full max-w-3xl flex-1 px-4 py-8">
        <div className="flex flex-col items-center text-center">
          <Skjold score={sc} className="pop-ind h-36 w-36" />
          <div className="mt-3 text-xs font-bold uppercase tracking-widest" style={{ color: FARVE }}>{erTest ? `Regneteknik-test${andet ? ' · 2. forsøg' : ''}` : `Regneteknik · ${s.navn}`}</div>
          <h1 className="mt-1 text-3xl font-bold">{sc} af {MAKS} point</h1>
          <span className={'mt-2 rounded-full px-3 py-1 text-sm font-bold ' + (sc >= BESTAAET ? 'text-[#16161e]' : 'bg-slate-100 text-slate-600')}
            style={sc >= BESTAAET ? { background: 'var(--color-amber-400)' } : undefined}>
            {!erTest ? (bestaaet ? '★ Det havde bestået testen' : `${BESTAAET} point skal til i testen`)
              : bestaaet ? '★ Bestået' : `Ikke bestået: ${BESTAAET} point skal til`}
          </span>
          {erTest && !bestaaet && !(testScore(data)! >= BESTAAET) && (
            <span className="mt-2 text-sm font-semibold text-slate-600">
              {nyt ? 'Du har ét forsøg mere, med nye opgaver. Øv dig på øvesættene først.' : 'Du har brugt begge forsøg. Hele træet åbner 20. december.'}
            </span>
          )}
          <p className="mt-1 text-slate-600">
            {sc === MAKS ? 'Fuldt hus! Regneteknikken sidder lige i skabet.'
              : sc >= BESTAAET ? (erTest ? 'Flot! Du har nu adgang til hele træet: Kombinatorik, Geometri, Talteori og Algebra.' : 'Flot! Regneteknikken sidder. Kig på dem, der drillede.')
              : sc >= MAKS / 2 ? `Godt på vej. Træn de emner, der trækker ned, og øv dig på ${erTest ? 'øvesættene' : 'det næste øvesæt'}.`
              : `Det er derfor, vi træner. Start med emnerne nedenfor, og øv dig på ${erTest ? 'øvesættene' : 'det næste øvesæt'} bagefter.`}
            {res.sek > 0 && <> Du brugte {fmtTid(res.sek)}.</>}
          </p>
        </div>

        <h2 className="mt-8 text-lg font-bold">Pr. emne</h2>
        <div className="mt-3 space-y-2.5">
          {EMNER.map((e, i) => {
            const k = koncept(e.koncept);
            const x = emneScore(res.udfald, i);
            return (
              <div key={e.koncept} className="rounded-2xl border border-slate-200 bg-white shadow-sm">
                <button onClick={() => setAaben(aaben === i ? null : i)} aria-expanded={aaben === i} className="flex w-full items-center gap-3 p-3 text-left">
                  <span className="h-11 w-11 shrink-0">{k && KONCEPT_IKON[k.ikon]}</span>
                  <span className="min-w-0 flex-1">
                    <span className="block font-bold">{e.navn}</span>
                    <span className="mt-1 flex gap-1">
                      {res.udfald.slice(i * PR_EMNE, (i + 1) * PR_EMNE).map((u, j) => (
                        <span key={j} title={`Opgave ${j + 1}: ${u === 'rigtig' ? 'rigtig' : u === 'forkert' ? 'forkert' : 'ikke besvaret'}`}
                          className={'flex h-5 w-5 items-center justify-center rounded-full text-[11px] font-black ' + (u === 'rigtig' ? 'text-[#16161e]' : u === 'forkert' ? 'bg-rose-100 text-rose-700' : 'bg-slate-100 text-slate-500')}
                          style={u === 'rigtig' ? { background: FARVE } : undefined}>{u === 'rigtig' ? '✓' : u === 'forkert' ? '✕' : '–'}</span>
                      ))}
                    </span>
                  </span>
                  <span className="text-right">
                    <span className="block font-bold tabular-nums">{x.s}/{x.m}</span>
                    <span className="text-xs text-slate-500">{aaben === i ? 'Skjul' : 'Se svar'}</span>
                  </span>
                </button>
                {aaben === i && (
                  <div className="space-y-3 border-t border-slate-200 p-4">
                    {ps.slice(i * PR_EMNE, (i + 1) * PR_EMNE).map((p, j) => (
                      <Gennemsyn key={p.id} api={api} data={data} p={p} nr={j + 1} u={res.udfald[i * PR_EMNE + j]} svar={res.svar?.[i * PR_EMNE + j]} />
                    ))}
                    {x.s < x.m && k && (
                      <a href={`#koncept/${k.id}`} className="block rounded-xl px-4 py-2.5 text-center font-bold text-on-f" style={knapStil()}>Træn {e.navn} →</a>
                    )}
                  </div>
                )}
              </div>
            );
          })}
        </div>

        {svageste.length > 0 && (
          <div className="mt-8 rounded-2xl border-2 p-5" style={{ borderColor: FARVE }}>
            <div className="text-xs font-bold uppercase tracking-widest" style={{ color: FARVE }}>Næste skridt</div>
            <p className="mt-1 font-semibold">Træn {svageste.slice(0, 2).map((x) => x.e.navn).join(' og ')} i træet, og øv dig så på et øvesæt.</p>
            <div className="mt-3 flex flex-wrap gap-2">
              {svageste.slice(0, 3).map((x) => (
                <a key={x.e.koncept} href={`#koncept/${x.e.koncept}`} className="rounded-xl px-4 py-2 text-sm font-bold ring-1 ring-slate-300 hover:bg-slate-50">{x.e.navn} →</a>
              ))}
            </div>
          </div>
        )}
        <div className="mt-6 flex flex-wrap justify-center gap-3">
          <a href="#test/oevesaet" className="rounded-xl px-5 py-2.5 font-bold text-on-f" style={knapStil()}>{erTest ? 'Til øvesættene' : 'Tag et nyt øvesæt'}</a>
          {(nyt || (!erTest && aktivtForsoeg(data)?.id === TEST2.id)) && (
            <a href="#test" className="rounded-xl px-5 py-2.5 font-bold ring-2 hover:bg-slate-50" style={{ ['--tw-ring-color' as string]: FARVE }}>Tag 2. forsøg</a>
          )}
          <a href="#trae" className="rounded-xl px-5 py-2.5 font-semibold ring-1 ring-slate-300 hover:bg-slate-50">Til træet</a>
        </div>
      </main>
    </>
  );
}

// Én opgave i resultatet: dit svar og om det var rigtigt. Er det forkert eller blankt, kan du prøve igen (det ændrer
// ikke testens point).
function Gennemsyn({ api, data, p, nr, u, svar }: { api: Api; data: KData; p: R2Problem; nr: number; u: Udfald; svar?: string }) {
  const [igen, setIgen] = useState('');
  const [msg, setMsg] = useState<{ ok: boolean; t: string } | null>(null);
  const [busy, setBusy] = useState(false);
  const loest = u !== 'rigtig' && !!data.status[p.id]?.solved;
  async function tjek(e: React.FormEvent) {
    e.preventDefault();
    const t = tjekForm(p, igen);
    if (!igen.trim() || t.fejl) { setMsg({ ok: false, t: t.fejl ?? 'Skriv et svar.' }); return; }
    setBusy(true);
    try {
      const v = p.svartype === 'tal' ? undefined : forbered(p.svartype, p.form, igen).vaerdier;
      const r = await api.kCheck(p.id, igen, v);
      if (r.rigtig) { rigtig(); setMsg({ ok: true, t: 'Rigtigt nu!' }); await data.reload(); }
      else { forkert(); setMsg({ ok: false, t: 'Stadig ikke rigtigt. Regn det igennem på papir.' }); }
    } catch (err) { setMsg({ ok: false, t: (err as Error).message }); } finally { setBusy(false); }
  }
  return (
    <div className={'rounded-xl p-3 ring-1 ' + (u === 'rigtig' ? 'ring-slate-200' : 'ring-rose-200')}>
      <div className="mb-1 flex items-center justify-between text-sm">
        <span className="font-bold">Opgave {nr}</span>
        <span className={'font-semibold ' + (u === 'rigtig' ? 'text-emerald-700' : u === 'forkert' ? 'text-rose-700' : 'text-slate-500')}>
          {u === 'rigtig' ? `✓ ${point(nr - 1)} point` : u === 'forkert' ? '✕ Forkert' : '– Ikke besvaret'}
        </span>
      </div>
      <MathHtml html={p.text} className="space-y-1 text-[15px] leading-relaxed" />
      {svar?.trim() && <p className="mt-1 text-sm text-slate-600">Dit svar: <span className="font-mono">{svar}</span></p>}
      {u !== 'rigtig' && (loest || msg?.ok ? (
        <p className="mt-2 text-sm font-semibold text-emerald-700">✓ Løst bagefter (tæller ikke i testen).</p>
      ) : (
        <form onSubmit={tjek} className="mt-2 flex gap-2">
          <input value={igen} onChange={(e) => { setIgen(e.target.value); setMsg(null); }} placeholder={'Prøv igen: ' + PLADS[p.svartype](p.form)}
            className="min-w-0 flex-1 rounded-lg border-2 border-slate-300 bg-white px-3 py-1.5 outline-none focus:border-[var(--f)]" aria-label="Prøv igen" />
          <button disabled={busy || !igen.trim()} className="rounded-lg px-4 font-bold text-on-f disabled:opacity-40" style={{ background: FARVE }}>{busy ? '…' : 'Tjek'}</button>
        </form>
      ))}
      {msg && !msg.ok && <p className="mt-1 text-sm text-rose-700">{msg.t}</p>}
    </div>
  );
}
