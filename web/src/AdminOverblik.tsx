// Admin → Overblik: hvor meget hver elev har lavet i træet. Scoreboard (kun for mentorer), løste opgaver pr. felt, og pr.
// opgave: løst, prøvet, hint, indsendt løsning og feedback. Data fra admin_koncepter(), som Træningsplaner også bruger.
import { useCallback, useEffect, useMemo, useState } from 'react';
import type { AdminKoncepter, AdminKUser, Api, Gruppe, Niveau } from './api';
import { Card, Spinner } from './App';
import { fmtDateTime } from './format';
import { FELTER, KONCEPTER, NIVEAU, feltFarve, koncept, type Felt, type Koncept } from './koncepter/data';
import { Bjaelke, NIV } from './koncepter/Plan';

type Opg = AdminKoncepter['problems'][number];
type Sub = AdminKUser['subs'][number];
type Elev = {
  u: AdminKUser; navn: string; gruppe: string | null; point: number; antal: number; // antal = forskellige løste opgaver
  pr: Record<Niveau, number>; loest: Set<string>; hint: Set<string>; proevet: Set<string>; subs: Map<string, Sub>;
};
type Sort = 'point' | 'navn' | 'aktivitet';
const POINT: Record<Niveau, number> = { '1-2': 1, '3': 2, '4-5': 3 };
const niv = (p: Opg): Niveau => p.niveau ?? '1-2';
const VENTER = 'var(--color-violet-800)', FEEDBACK = '#2f9bff';

// Samme opgave kan ligge i flere koncepter (samme ens); den giver kun point én gang, for den sværeste farve.
function lavElev(u: AdminKUser, opg: Map<string, Opg>, gruppe: string | null): Elev {
  const unikke = new Map<string, Niveau>();
  for (const id of u.solved) {
    const p = opg.get(id);
    if (!p) continue;
    const noegle = p.ens ? `ens:${p.ens}` : id, foer = unikke.get(noegle);
    if (!foer || POINT[niv(p)] > POINT[foer]) unikke.set(noegle, niv(p));
  }
  const pr: Record<Niveau, number> = { '1-2': 0, '3': 0, '4-5': 0 };
  for (const n of unikke.values()) pr[n]++;
  return {
    u, navn: u.name ?? u.email, gruppe, pr, antal: unikke.size, point: NIV.reduce((s, n) => s + pr[n] * POINT[n], 0),
    loest: new Set(u.solved), hint: new Set(u.hint_ids), proevet: new Set(u.tried), subs: new Map(u.subs.map((s) => [s.problem_id, s])),
  };
}

export default function AdminOverblik({ api }: { api: Api }) {
  const [data, setData] = useState<AdminKoncepter | null>(null);
  const [grupper, setGrupper] = useState<Gruppe[]>([]);
  const [fejl, setFejl] = useState<string | null>(null);
  const [felt, setFelt] = useState<Felt | null>(null);
  const [gruppe, setGruppe] = useState('alle'); // 'alle', gruppens navn eller '' (uden gruppe)
  const [sort, setSort] = useState<Sort>('point');
  const hent = useCallback(async () => {
    try {
      const [d, g] = await Promise.all([api.adminKoncepter(), api.adminGrupper()]);
      setData(d); setGrupper(g); setFejl(null);
    } catch (e) { setFejl((e as Error).message); }
  }, [api]);
  useEffect(() => {
    void hent();
    const t = setInterval(hent, 60_000);
    return () => clearInterval(t);
  }, [hent]);

  // Kun koncepter i træet (ikke Regneteknik-testen, som har sin egen fane).
  const opgaver = useMemo(() => (data?.problems ?? []).filter((p) => koncept(p.concept)), [data]);
  const elever = useMemo(() => {
    const opg = new Map(opgaver.map((p) => [p.id, p]));
    const navn = new Map(grupper.flatMap((g) => g.medlemmer.map((m) => [m, g.navn] as const)));
    return (data?.users ?? []).map((u) => lavElev(u, opg, navn.get(Number(u.application_id)) ?? null));
  }, [data, grupper, opgaver]);
  const vist = useMemo(() => {
    const e = elever.filter((x) => gruppe === 'alle' || (x.gruppe ?? '') === gruppe);
    const efterNavn = (a: Elev, b: Elev) => a.navn.localeCompare(b.navn, 'da');
    if (sort === 'navn') return e.sort(efterNavn);
    if (sort === 'aktivitet') return e.sort((a, b) => (b.u.last_activity ?? '').localeCompare(a.u.last_activity ?? '') || efterNavn(a, b));
    return e.sort((a, b) => b.point - a.point || efterNavn(a, b));
  }, [elever, gruppe, sort]);

  if (!data) return fejl ? <Card className="text-sm text-red-700">{fejl}</Card> : <Spinner />;
  return (
    <div className="space-y-5">
      {fejl && <Card className="text-sm text-red-700">{fejl}</Card>}
      <Scoreboard elever={elever} />
      <Card className="space-y-3 text-sm">
        <div className="flex flex-wrap gap-1.5">
          {[null, ...FELTER.map((f) => f.id)].map((f) => {
            const farve = f ? feltFarve(f) : 'var(--color-tc)', on = felt === f;
            return (
              <button key={f ?? 'alle'} onClick={() => setFelt(f)} aria-pressed={on} className="rounded-full border-2 px-3 py-1 font-semibold"
                style={{ borderColor: on ? farve : 'var(--color-slate-200)', background: on ? `color-mix(in srgb, ${farve} 22%, transparent)` : undefined }}>
                {f ? FELTER.find((x) => x.id === f)!.navn : 'Alle'}
              </button>
            );
          })}
        </div>
        <div className="flex flex-wrap items-center gap-x-5 gap-y-2">
          <label className="flex items-center gap-2"><span className="text-slate-500">Vis</span>
            <select value={gruppe} onChange={(e) => setGruppe(e.target.value)} className="rounded-md border border-slate-300 bg-white px-2 py-1">
              <option value="alle">Alle elever</option>
              {grupper.map((g) => <option key={g.id} value={g.navn}>{g.navn}</option>)}
              <option value="">Uden gruppe</option>
            </select>
          </label>
          <label className="flex items-center gap-2"><span className="text-slate-500">Sortér</span>
            <select value={sort} onChange={(e) => setSort(e.target.value as Sort)} className="rounded-md border border-slate-300 bg-white px-2 py-1">
              <option value="point">Point</option><option value="navn">Navn</option><option value="aktivitet">Seneste aktivitet</option>
            </select>
          </label>
        </div>
        {felt && <Forklaring />}
      </Card>
      {!vist.length ? <p className="text-center text-sm text-slate-500">Ingen elever.</p>
        : felt ? <FeltTabel key={felt} felt={felt} elever={vist} opgaver={opgaver} />
          : <AlleTabel elever={vist} opgaver={opgaver} vaelg={setFelt} />}
    </div>
  );
}

function Scoreboard({ elever }: { elever: Elev[] }) {
  const [alle, setAlle] = useState(false);
  const med = elever.filter((e) => e.point > 0).sort((a, b) => b.point - a.point || a.navn.localeCompare(b.navn, 'da'));
  const uden = elever.filter((e) => !e.point).map((e) => e.navn).sort((a, b) => a.localeCompare(b, 'da'));
  const max = med[0]?.point ?? 1;
  const MEDALJE = ['var(--color-gold)', 'var(--color-silver)', 'var(--color-bronze)'];
  return (
    <Card className="space-y-3 text-sm">
      <div>
        <h2 className="text-lg font-bold">Scoreboard</h2>
        <p className="text-slate-500">Kun mentorer kan se det. En grøn opgave giver 1 point, en gul 2 og en rød 3.</p>
      </div>
      <ol className="space-y-1">
        {(alle ? med : med.slice(0, 10)).map((e) => {
          const plads = med.findIndex((x) => x.point === e.point) + 1; // samme point = samme plads
          return (
            <li key={e.u.user_id} className="flex items-center gap-3">
              <span className="flex h-7 w-7 shrink-0 items-center justify-center rounded-full font-bold tabular-nums"
                style={plads <= 3 ? { background: MEDALJE[plads - 1], color: '#16161e' } : undefined}>{plads}</span>
              <span className="w-32 shrink-0 truncate font-semibold sm:w-48" title={e.navn}>{e.navn}</span>
              <span className="hidden w-20 shrink-0 truncate text-slate-500 md:block">{e.gruppe}</span>
              <span className="min-w-0 flex-1">
                <span className="flex h-2.5 overflow-hidden rounded-full" style={{ width: `${(100 * e.point) / max}%` }}>
                  {NIV.map((n) => <span key={n} style={{ width: `${(100 * e.pr[n] * POINT[n]) / e.point}%`, background: NIVEAU[n].farve }}
                    title={`${NIVEAU[n].navn}: ${e.pr[n]} løst`} />)}
                </span>
              </span>
              <span className="w-24 shrink-0 text-right tabular-nums"><b>{e.point}</b> point<span className="block text-xs text-slate-500">{e.antal} løst</span></span>
            </li>
          );
        })}
      </ol>
      {med.length > 10 && <button onClick={() => setAlle(!alle)} className="font-medium text-tc hover:underline">{alle ? 'Vis kun top 10' : `Vis alle ${med.length}`}</button>}
      {uden.length > 0 && <p className="text-slate-500">Ingen løste opgaver endnu: {uden.join(', ')}</p>}
    </Card>
  );
}

function ElevCelle({ e, sub }: { e: Elev; sub: string }) {
  return (
    <th scope="row" className="sticky left-0 z-10 w-36 min-w-36 max-w-36 bg-white px-3 py-1.5 text-left font-normal sm:w-52 sm:min-w-52 sm:max-w-52">
      <span className="block truncate font-semibold" title={`${e.navn} · ${e.u.email}`}>{e.navn}</span>
      <span className="block truncate text-xs text-slate-500">{sub}</span>
    </th>
  );
}

function AlleTabel({ elever, opgaver, vaelg }: { elever: Elev[]; opgaver: Opg[]; vaelg: (f: Felt) => void }) {
  const pr = FELTER.map((f) => ({ f, ids: opgaver.filter((p) => koncept(p.concept)!.felt === f.id).map((p) => p.id) }));
  return (
    <div className="overflow-x-auto rounded-2xl border border-slate-200 bg-white shadow-sm">
      <table className="w-full border-collapse text-sm">
        <thead>
          <tr className="border-b border-slate-200 text-left text-xs">
            <th className="sticky left-0 z-10 bg-white px-3 py-2 text-slate-500">Elev</th>
            {pr.map(({ f }) => <th key={f.id} className="px-2 py-2"><button onClick={() => vaelg(f.id)} className="font-bold hover:underline" style={{ color: feltFarve(f.id) }}>{f.navn}</button></th>)}
            <th className="px-3 py-2 text-slate-500">Seneste aktivitet</th>
          </tr>
        </thead>
        <tbody>
          {elever.map((e) => (
            <tr key={e.u.user_id} className="border-b border-slate-100">
              <ElevCelle e={e} sub={[`${e.point} point`, e.gruppe].filter(Boolean).join(' · ')} />
              {pr.map(({ f, ids }) => {
                const t = { loest: ids.filter((id) => e.loest.has(id)).length, total: ids.length };
                return (
                  <td key={f.id} className="min-w-28 px-2 py-1.5">
                    <button onClick={() => vaelg(f.id)} className="block w-full text-left" aria-label={`${e.navn}, ${f.navn}: ${t.loest} af ${t.total} løst`}>
                      <Bjaelke t={t} farve={feltFarve(f.id)} />
                      <span className="mt-0.5 block text-[11px] tabular-nums text-slate-500">{t.loest} / {t.total}</span>
                    </button>
                  </td>
                );
              })}
              <td className="whitespace-nowrap px-3 text-xs text-slate-500">{e.u.last_activity ? fmtDateTime(e.u.last_activity) : e.u.has_account ? 'ikke startet' : 'ingen konto endnu'}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

function FeltTabel({ felt, elever, opgaver }: { felt: Felt; elever: Elev[]; opgaver: Opg[] }) {
  const grupper = KONCEPTER.filter((k) => k.felt === felt)
    .map((k): { k: Koncept; ps: Opg[] } => ({ k, ps: opgaver.filter((p) => p.concept === k.id).sort((a, b) => a.nr - b.nr) }))
    .filter((x) => x.ps.length);
  const alle = grupper.flatMap((x) => x.ps);
  if (!alle.length) return <p className="text-center text-sm text-slate-500">Ingen opgaver endnu.</p>;
  const kant = (i: number) => (i === 0 ? ' border-l-2 border-slate-200 pl-1.5' : '');
  return (
    <div className="overflow-x-auto rounded-2xl border border-slate-200 bg-white shadow-sm">
      <table className="border-collapse text-xs">
        <thead>
          <tr>
            <th rowSpan={2} className="sticky left-0 z-10 bg-white px-3 py-2 text-left text-slate-500">Elev</th>
            {grupper.map(({ k, ps }) => (
              <th key={k.id} colSpan={ps.length} title={k.navn} className="border-l-2 border-slate-200 px-1.5 pt-2 text-left font-bold" style={{ color: feltFarve(felt) }}>
                <span className="block overflow-hidden text-ellipsis whitespace-nowrap" style={{ maxWidth: ps.length * 30 }}>{k.navn}</span>
              </th>
            ))}
          </tr>
          <tr className="border-b border-slate-200">
            {grupper.flatMap(({ k, ps }) => ps.map((p, i) => (
              <th key={p.id} className={'px-0.5 py-1 text-center' + kant(i)} title={`${k.navn}, opgave ${i + 1} (${NIVEAU[niv(p)].navn.toLowerCase()})`}>
                <a href={`#koncept/${k.id}/opg/${i + 1}`} className="font-bold hover:underline" style={{ color: NIVEAU[niv(p)].farve }}>{i + 1}</a>
              </th>
            )))}
          </tr>
        </thead>
        <tbody>
          {elever.map((e) => (
            <tr key={e.u.user_id} className="border-b border-slate-100">
              <ElevCelle e={e} sub={`${alle.filter((p) => e.loest.has(p.id)).length} / ${alle.length} løst`} />
              {grupper.flatMap(({ k, ps }) => ps.map((p, i) => <td key={p.id} className={'p-0.5' + kant(i)}><Celle e={e} p={p} titel={`${e.navn} · ${k.navn}, opgave ${i + 1}`} /></td>))}
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

const FELT = 'relative flex h-6 w-6 items-center justify-center rounded text-[11px] font-bold ';
const LOEST = 'bg-emerald-600 text-white', PROEVET = 'bg-amber-200 text-amber-950', INTET = 'bg-slate-100 text-slate-600';
const Prik = ({ farve }: { farve: string }) => <span className="absolute -right-1 -top-1 h-2.5 w-2.5 rounded-full ring-2 ring-white" style={{ background: farve }} />;

function Celle({ e, p, titel }: { e: Elev; p: Opg; titel: string }) {
  const loest = e.loest.has(p.id), hint = e.hint.has(p.id), s = e.subs.get(p.id);
  const proevet = !loest && (e.proevet.has(p.id) || !!s);
  const tekst = [loest ? 'løst' : proevet ? 'prøvet, ikke løst' : 'ikke løst', hint && 'brugte hint',
    s && (s.reviewed_at ? 'løsning sendt, har fået feedback' : 'løsning sendt, venter på feedback')].filter(Boolean).join(', ');
  const css = FELT + (loest ? LOEST : proevet ? PROEVET : INTET);
  const indhold = <>{hint && 'H'}{s && <Prik farve={s.reviewed_at ? FEEDBACK : VENTER} />}</>;
  return s ? <a href={`#admin/r2/${s.id}`} className={css + ' hover:ring-2 hover:ring-tc'} title={`${titel}: ${tekst}. Klik for at se løsningen.`} aria-label={`${titel}: ${tekst}`}>{indhold}</a>
    : <div className={css} title={`${titel}: ${tekst}`}>{indhold}</div>;
}

function Forklaring() {
  const x: [React.ReactNode, string][] = [
    [<span className={FELT + LOEST} />, 'Løst'], [<span className={FELT + PROEVET} />, 'Prøvet, ikke løst'], [<span className={FELT + INTET} />, 'Ikke startet'],
    [<span className={FELT + INTET}>H</span>, 'Brugte hint'],
    [<span className={FELT + INTET}><Prik farve={VENTER} /></span>, 'Løsning sendt, venter på feedback'],
    [<span className={FELT + INTET}><Prik farve={FEEDBACK} /></span>, 'Løsning sendt, har fået feedback'],
  ];
  return <div className="flex flex-wrap gap-x-5 gap-y-2 text-xs text-slate-600">{x.map(([i, t]) => <span key={t} className="flex items-center gap-2">{i}{t}</span>)}</div>;
}
