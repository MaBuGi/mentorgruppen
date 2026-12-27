// Admin → Tider: elevernes tider i juleferien (Min side → Mine tider), til at lave grupperne.
// Én række pr. ansøger med en lille tidslinje pr. dag (rød = optaget). Vælg elever med fluebenet for at se de tider,
// hvor de alle kan (mindst 1,5 time i træk, kl. 8–22).
import { useEffect, useMemo, useState } from 'react';
import type { AdminTider as Data, Api, Dage, Tidsrum } from './api';
import { Card, Spinner } from './App';
import { TIDER, vindue } from './config';
import { HELLIGDAGE, alleDage, dagNavn, flet, kl } from './Tider';

const MOEDE = 90; // minutter

export const MAAL: Record<string, string> = { 'Løse opgave 1-2': '1–2', 'Løse opgave 3': '3', 'Løse opgave 4-5': '4–5' };
export const MAAL_FARVE: Record<string, string> = { 'Løse opgave 1-2': '#9ece6a', 'Løse opgave 3': '#e0af68', 'Løse opgave 4-5': '#f7768e' };

// Optaget en given dag (hele dagen = hele tidslinjen).
export function optaget(dage: Dage, d: string): Tidsrum[] {
  const v = dage[d];
  if (!v) return [];
  if (v.hele) return [{ fra: TIDER.start, til: TIDER.slut, note: 'hele dagen' }];
  return v.tider ?? [];
}

// Ledige tidsrum på mindst MOEDE minutter, hvor ingen af de valgte er optaget.
function ledige(busy: Tidsrum[], dag: string): Tidsrum[] {
  const { start, slut } = vindue(dag);
  const ud: Tidsrum[] = [];
  let t = start;
  for (const b of flet(busy.map((x) => ({ fra: x.fra, til: x.til })))) {
    if (b.fra - t >= MOEDE) ud.push({ fra: t, til: b.fra });
    t = Math.max(t, b.til);
  }
  if (slut - t >= MOEDE) ud.push({ fra: t, til: slut });
  return ud;
}

export default function AdminTider({ api }: { api: Api }) {
  const [data, setData] = useState<Data | null>(null);
  const [fejl, setFejl] = useState<string | null>(null);
  const [valgte, setValgte] = useState<Set<number>>(new Set());
  const dage = useMemo(alleDage, []);

  useEffect(() => {
    const hent = () => api.adminTider().then(setData).catch((e) => setFejl((e as Error).message));
    void hent();
    const t = setInterval(hent, 60_000);
    return () => clearInterval(t);
  }, [api]);

  if (fejl) return <Card className="text-sm text-red-700">{fejl}</Card>;
  if (!data) return <Spinner />;
  const svaret = data.filter((a) => a.updated_at).length;
  const vaelg = (id: number) => setValgte((s) => { const n = new Set(s); if (n.has(id)) n.delete(id); else n.add(id); return n; });
  const gruppe = data.filter((a) => valgte.has(a.id));

  return (
    <div className="space-y-5">
      <Card className="space-y-1">
        <div className="flex flex-wrap items-baseline gap-x-4">
          <h2 className="text-lg font-bold">Tider i juleferien</h2>
          <span className="text-sm"><b className="tabular-nums">{svaret}</b> af <b className="tabular-nums">{data.length}</b> har svaret</span>
          <span className="text-sm text-slate-500">Frist: {TIDER.frist}</span>
        </div>
        <p className="text-sm text-slate-500">Rød = optaget. Sæt flueben ved 2–5 elever for at se de tider, hvor de alle kan (mindst 1,5 time, kl. {TIDER.start / 60}–{TIDER.slut / 60}; 4.–8. januar kl. 16–20). Dagene fra 3. januar er kun til de grupper, der mangler en tid til 3. møde; hvem der har svaret på dem, står under Admin → Grupper.</p>
        {svaret < data.length && (
          <p className="text-sm text-slate-500">Mangler: {data.filter((a) => !a.updated_at).map((a) => a.name).join(', ')}</p>
        )}
      </Card>

      {gruppe.length > 0 && <Faelles gruppe={gruppe} dage={dage} onRyd={() => setValgte(new Set())} />}

      <div className="overflow-x-auto rounded-2xl border border-slate-200 bg-white shadow-sm">
        <table className="w-full border-collapse text-sm">
          <thead>
            <tr className="text-left text-xs text-slate-500">
              <th className="sticky left-0 z-10 bg-white p-2 font-semibold">Elev</th>
              {dage.map((d) => (
                <th key={d} className={'min-w-16 p-1 text-center font-medium ' + (HELLIGDAGE[d] ? 'text-amber-400' : '')} title={HELLIGDAGE[d]}>
                  {dagNavn(d, true).split(' ').slice(0, 2).join(' ')}
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {data.map((a) => (
              <tr key={a.id} className={'border-t border-slate-200 ' + (valgte.has(a.id) ? 'bg-tc-light' : '')}>
                <td className="sticky left-0 z-10 max-w-60 bg-inherit p-2" style={{ background: valgte.has(a.id) ? undefined : 'var(--color-white)' }}>
                  <label className="flex cursor-pointer items-start gap-2">
                    <input type="checkbox" className="mt-1" checked={valgte.has(a.id)} onChange={() => vaelg(a.id)} />
                    <span className="min-w-0">
                      <span className={'block truncate font-semibold ' + (a.updated_at ? '' : 'opacity-50')}>{a.name}</span>
                      <span className="flex items-center gap-1.5 text-xs text-slate-500">
                        {a.goal && <span className="rounded-full px-1.5 font-semibold" style={{ background: MAAL_FARVE[a.goal], color: '#16161e' }}>opg. {MAAL[a.goal]}</span>}
                        {a.grade}{!a.updated_at && ' · har ikke svaret'}
                      </span>
                      {a.bemaerkning && <span className="mt-0.5 block text-xs italic text-slate-500" title={a.bemaerkning}>“{a.bemaerkning}”</span>}
                    </span>
                  </label>
                </td>
                {dage.map((d) => <td key={d} className="p-1"><Mini tider={optaget(a.dage, d)} tom={!a.updated_at} /></td>)}
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );
}

function Mini({ tider, tom }: { tider: Tidsrum[]; tom: boolean }) {
  const span = TIDER.slut - TIDER.start;
  const pct = (m: number) => ((Math.min(Math.max(m, TIDER.start), TIDER.slut) - TIDER.start) / span) * 100;
  const titel = tider.map((t) => (t.note === 'hele dagen' ? 'Hele dagen' : `${kl(t.fra)}–${kl(t.til)}${t.note ? ' ' + t.note : ''}`)).join('\n');
  return (
    <div className="relative h-5 overflow-hidden rounded" title={titel || undefined}
      style={{ background: tom ? 'var(--color-slate-100)' : 'var(--color-emerald-100)' }}>
      {tider.map((t, i) => (
        <div key={i} className="absolute inset-y-0 bg-rose-400" style={{ left: `${pct(t.fra)}%`, width: `${pct(t.til) - pct(t.fra)}%` }} />
      ))}
    </div>
  );
}

function Faelles({ gruppe, dage, onRyd }: { gruppe: Data; dage: string[]; onRyd: () => void }) {
  const svar = gruppe.filter((a) => a.updated_at);
  return (
    <Card className="space-y-3 border-l-4 border-l-tc">
      <div className="flex flex-wrap items-baseline gap-x-3">
        <h3 className="font-bold">Fælles ledige tider</h3>
        <span className="text-sm text-slate-500">{gruppe.map((a) => a.name.split(' ')[0]).join(', ')}</span>
        <button onClick={onRyd} className="ml-auto text-sm text-slate-500 hover:underline">Ryd</button>
      </div>
      {svar.length < gruppe.length && (
        <p className="text-sm text-amber-400">{gruppe.length - svar.length} af dem har ikke svaret endnu; de tæller som ledige.</p>
      )}
      <div className="grid gap-x-6 gap-y-1 text-sm sm:grid-cols-2">
        {dage.map((d) => {
          const l = ledige(gruppe.flatMap((a) => optaget(a.dage, d)), d);
          return (
            <div key={d} className="flex gap-3 border-t border-slate-200 py-1">
              <span className={'w-28 shrink-0 ' + (l.length ? 'font-semibold' : 'text-slate-500 opacity-60')}>{dagNavn(d, true)}</span>
              <span className={l.length ? 'text-emerald-700' : 'text-slate-500 opacity-60'}>
                {l.length ? l.map((t) => `${kl(t.fra)}–${kl(t.til)}`).join(', ') : 'ingen'}
              </span>
            </div>
          );
        })}
      </div>
    </Card>
  );
}
