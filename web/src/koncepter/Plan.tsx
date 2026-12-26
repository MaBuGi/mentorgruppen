import { useMemo } from 'react';
import type { Niveau } from '../api';
import { FELTER, KONCEPTER, NIVEAU, feltFarve, koncept, type Felt } from './data';
import { KONCEPT_IKON } from './icons';

// En elevs træningsplan: navn og mål (fra ansøgningen: opg. 1–2, 3 eller 4–5) og hvor mange koncept-opgaver eleven
// har løst, pr. sværhedsgrad og pr. felt. Niveauerne op til og med målet er planen; dem over er ekstra.
// Vises lige nu kun for mentorerne (Admin → Træningsplaner); elevernes egen fane er skjult.
export const NIV: Niveau[] = ['1-2', '3', '4-5'];
const MAAL_TEKST: Record<Niveau, string> = {
  '1-2': 'Løse opgave 1–2 i 2. runde',
  '3': 'Løse opgave 3 i 2. runde',
  '4-5': 'Løse opgave 4–5 i 2. runde',
};
const RAAD: Record<Niveau, string> = {
  '1-2': 'Bliv helt sikker på de grønne opgaver i alle felter. Opgave 1–2 i 2. runde kræver gode grundteknikker og en klar begrundelse.',
  '3': 'Løs de grønne opgaver hurtigt og sikkert, og brug det meste af tiden på de gule. Det er dér, opgave 3 ligger.',
  '4-5': 'De grønne og gule skal sidde på rygraden. Brug tiden på de røde, og indsend fulde løsninger, så du får feedback på dine beviser.',
};

export type Tal = { loest: number; total: number };
const tom = (): Tal => ({ loest: 0, total: 0 });

export type PlanOpgave = { id: string; concept: string | null; niveau: Niveau | null };

// Regneteknik er grundtræning og tæller ikke med i træningsplanerne, heller ikke Regneteknik-testen (rtest-…).
export const iPlaner = (concept: string | null) => !concept || (!concept.startsWith('rtest-') && koncept(concept)?.felt !== 'regneteknik');
const PLAN_FELTER = FELTER.filter((f) => f.id !== 'regneteknik');

export default function Plan({ name, sub, maal, problems, solved }: {
  name: string; sub?: string; maal: Niveau | null | undefined; problems: PlanOpgave[]; solved: Set<string>;
}) {
  // Optælling pr. niveau og pr. felt × niveau.
  const { pr, felt } = useMemo(() => {
    const pr: Record<Niveau, Tal> = { '1-2': tom(), '3': tom(), '4-5': tom() };
    const felt = Object.fromEntries(PLAN_FELTER.map((f) => [f.id, { '1-2': tom(), '3': tom(), '4-5': tom() }])) as Record<Felt, Record<Niveau, Tal>>;
    for (const p of problems) {
      const k = p.concept ? koncept(p.concept) : undefined;
      if (!k || !iPlaner(k.id)) continue;
      const n = p.niveau ?? '1-2';
      const ok = solved.has(p.id) ? 1 : 0;
      for (const t of [pr[n], felt[k.felt][n]]) { t.total++; t.loest += ok; }
    }
    return { pr, felt };
  }, [problems, solved]);

  const iPlan = (n: Niveau) => !maal || NIV.indexOf(n) <= NIV.indexOf(maal);
  const maalFarve = maal ? NIVEAU[maal].farve : 'var(--color-tc)';
  const planLoest = NIV.filter(iPlan).reduce((s, n) => s + pr[n].loest, 0);
  const planTotal = NIV.filter(iPlan).reduce((s, n) => s + pr[n].total, 0);

  return (
    <div className="space-y-6">
      {/* Navn og mål */}
      <div className="relative overflow-hidden rounded-2xl border border-slate-200 bg-white p-6 shadow-sm">
        <div className="absolute inset-y-0 left-0 w-1.5" style={{ background: maalFarve }} />
        <div className="text-xs font-bold uppercase tracking-widest text-slate-500">Min træningsplan</div>
        <h1 className="mt-1 text-3xl font-bold">{name}</h1>
        {sub && <div className="text-sm text-slate-500">{sub}</div>}
        <div className="mt-3 flex flex-wrap items-center gap-3">
          <span className="text-sm text-slate-600">Mål:</span>
          {maal === undefined ? <span className="text-sm text-slate-500">…</span>
            : maal ? (
              <span className="inline-flex items-center gap-2 rounded-full px-3 py-1.5 text-sm font-bold"
                style={{ color: maalFarve, background: `color-mix(in srgb, ${maalFarve} 15%, transparent)` }}>
                <span className="h-2.5 w-2.5 rounded-full" style={{ background: maalFarve }} />{MAAL_TEKST[maal]}
              </span>
            ) : <span className="text-sm text-slate-500">Intet mål (ingen ansøgning med denne e-mail).</span>}
        </div>
        {maal && <p className="mt-3 max-w-2xl text-sm leading-relaxed text-slate-600"><b>Fokus:</b> {RAAD[maal]}</p>}
        {planTotal > 0 && (
          <div className="mt-5 max-w-xl">
            <div className="mb-1 flex justify-between text-sm"><span className="font-semibold">Planen i alt</span><span className="tabular-nums text-slate-600">{planLoest} / {planTotal} løst</span></div>
            <Bjaelke t={{ loest: planLoest, total: planTotal }} farve={maalFarve} hoej />
          </div>
        )}
      </div>

      {/* Pr. sværhedsgrad */}
      <div className="grid gap-4 sm:grid-cols-3">
        {NIV.map((n) => {
          const t = pr[n];
          const fokus = maal === n;
          return (
            <div key={n} className={'rounded-2xl border-2 bg-white p-5 transition ' + (iPlan(n) ? '' : 'opacity-60')}
              style={{ borderColor: fokus ? NIVEAU[n].farve : 'var(--color-slate-200)' }}>
              <div className="flex items-center justify-between">
                <span className="inline-flex items-center gap-2 font-bold" style={{ color: NIVEAU[n].farve }}>
                  <span className="h-3 w-3 rounded-full" style={{ background: NIVEAU[n].farve }} />{NIVEAU[n].navn}
                </span>
                {fokus ? <span className="rounded-full px-2 py-0.5 text-[11px] font-bold text-on-f" style={{ background: NIVEAU[n].farve }}>Mål</span>
                  : !iPlan(n) && <span className="text-[11px] font-semibold text-slate-500">Ekstra</span>}
              </div>
              <div className="mt-3 text-3xl font-bold tabular-nums">{t.loest}<span className="text-lg font-semibold text-slate-500"> / {t.total}</span></div>
              <Bjaelke t={t} farve={NIVEAU[n].farve} className="mt-2" />
            </div>
          );
        })}
      </div>

      {/* Pr. felt */}
      <div className="grid gap-4 md:grid-cols-2">
        {PLAN_FELTER.map((f) => {
          const ikon = KONCEPTER.find((k) => k.felt === f.id)!.ikon;
          const sum = NIV.reduce((s, n) => ({ loest: s.loest + felt[f.id][n].loest, total: s.total + felt[f.id][n].total }), tom());
          return (
            <div key={f.id} className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm" style={{ ['--f' as string]: feltFarve(f.id) }}>
              <div className="flex items-center gap-3">
                <div className="h-12 w-12 shrink-0">{KONCEPT_IKON[ikon]}</div>
                <div className="min-w-0 flex-1">
                  <div className="font-bold">{f.navn}</div>
                  <div className="text-xs text-slate-500">{sum.total ? `${sum.loest} / ${sum.total} løst` : 'Opgaverne kommer snart'}</div>
                </div>
              </div>
              <div className="mt-4 space-y-2.5">
                {NIV.map((n) => {
                  const t = felt[f.id][n];
                  return (
                    <div key={n} className={'grid grid-cols-[6.5rem_1fr_3.5rem] items-center gap-3 text-sm ' + (iPlan(n) ? '' : 'opacity-55')}>
                      <span className="inline-flex items-center gap-1.5 text-xs font-semibold" style={{ color: NIVEAU[n].farve }}>
                        <span className="h-2 w-2 rounded-full" style={{ background: NIVEAU[n].farve }} />{NIVEAU[n].navn}
                      </span>
                      <Bjaelke t={t} farve={NIVEAU[n].farve} />
                      <span className="text-right text-xs tabular-nums text-slate-600">{t.total ? `${t.loest} / ${t.total}` : '–'}</span>
                    </div>
                  );
                })}
              </div>
            </div>
          );
        })}
      </div>
    </div>
  );
}

export function Bjaelke({ t, farve, hoej, className = '' }: { t: Tal; farve: string; hoej?: boolean; className?: string }) {
  const pct = t.total ? (100 * t.loest) / t.total : 0;
  return (
    <div className={(hoej ? 'h-3.5 ' : 'h-2.5 ') + 'overflow-hidden rounded-full bg-slate-200 ' + className}
      role="progressbar" aria-valuemin={0} aria-valuemax={t.total} aria-valuenow={t.loest}>
      <div className="fyld h-full rounded-full" style={{ width: `${pct}%`, background: farve }} />
    </div>
  );
}
