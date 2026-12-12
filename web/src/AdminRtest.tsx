// Admin → Regneteknik: hvordan eleverne har klaret Regneteknik-testen (1. og 2. forsøg) og hvor mange øvesæt de har lavet.
// Udfaldet pr. opgave er elevens første svar ved afleveringen (som eleven selv så det); Prøv igen bagefter tæller ikke.
import { useCallback, useEffect, useMemo, useState } from 'react';
import type { AdminRtest as Data, Api } from './api';
import { Card, Spinner } from './App';
import { fmtDateTime } from './format';
import { BESTAAET, EMNER, MAKS, PR_EMNE, TEST, TEST2, emneScore, point, scoreAf, type Udfald } from './koncepter/test';

type Forsoeg = Data['forsoeg'][number];
type Raekke = { email: string; navn: string | null; f: Forsoeg; nr: 1 | 2; score: number; oeve: number };
type Sort = 'point' | 'navn' | 'dato';

export default function AdminRtest({ api }: { api: Api }) {
  const [data, setData] = useState<Data | null>(null);
  const [fejl, setFejl] = useState<string | null>(null);
  const [sort, setSort] = useState<Sort>('point');
  const [alle, setAlle] = useState(false); // vis også 1. forsøg for dem, der har taget 2. forsøg

  const hent = useCallback(() => api.adminRtest().then((d) => { setData(d); setFejl(null); })
    .catch((e) => setFejl((e as Error).message)), [api]);
  useEffect(() => {
    void hent();
    const t = setInterval(hent, 60_000);
    return () => clearInterval(t);
  }, [hent]);

  const { raekker, elever } = useMemo(() => {
    const fs = data?.forsoeg ?? [];
    const oeve = new Map<string, number>();
    for (const f of fs) if (f.saet.startsWith('rtest-oeve-')) oeve.set(f.email, (oeve.get(f.email) ?? 0) + 1);
    const r: Raekke[] = fs.filter((f) => f.saet === TEST.id || f.saet === TEST2.id).map((f) => ({
      email: f.email, navn: f.navn, f, nr: f.saet === TEST.id ? 1 : 2, score: scoreAf(udfald(f)), oeve: oeve.get(f.email) ?? 0,
    }));
    // Pr. elev: det seneste forsøg (2. forsøg, hvis det er taget).
    const seneste = new Map<string, Raekke>();
    for (const x of r) if (!seneste.has(x.email) || x.nr > seneste.get(x.email)!.nr) seneste.set(x.email, x);
    return { raekker: r, elever: [...seneste.values()] };
  }, [data]);

  const vist = useMemo(() => {
    const v = [...(alle ? raekker : elever)];
    const navn = (x: Raekke) => x.navn ?? x.email;
    if (sort === 'point') v.sort((a, b) => b.score - a.score || navn(a).localeCompare(navn(b), 'da'));
    if (sort === 'navn') v.sort((a, b) => navn(a).localeCompare(navn(b), 'da') || a.nr - b.nr);
    if (sort === 'dato') v.sort((a, b) => b.f.afleveret.localeCompare(a.f.afleveret));
    return v;
  }, [alle, raekker, elever, sort]);

  if (fejl && !data) return <Card className="text-sm text-red-700">{fejl}</Card>;
  if (!data) return <Spinner />;

  const bestaaet = elever.filter((x) => x.score >= BESTAAET).length;
  const foerste = raekker.filter((x) => x.nr === 1);
  // Gennemsnit pr. emne i 1. forsøg (alle har taget det samme sæt).
  const emneGns = EMNER.map((_, e) => foerste.length ? foerste.reduce((s, x) => s + emneScore(udfald(x.f), e).s, 0) / foerste.length : 0);
  const emneMaks = EMNER.map((_, e) => emneScore(Array(EMNER.length * PR_EMNE).fill('rigtig'), e).m);

  return (
    <div className="space-y-5">
      <div className="grid gap-4 sm:grid-cols-4">
        <Box label="Har afleveret testen" value={elever.length} />
        <Box label={`Bestået (≥ ${BESTAAET}/${MAKS})`} value={bestaaet} />
        <Box label="Gns. point, 1. forsøg" value={foerste.length ? (foerste.reduce((s, x) => s + x.score, 0) / foerste.length).toFixed(1).replace('.', ',') : '–'} />
        <Box label="Ansøgere uden testen" value={data.mangler.length} />
      </div>

      {foerste.length > 0 && (
        <Card className="space-y-2">
          <h2 className="font-semibold text-tc">Gennemsnit pr. emne (1. forsøg)</h2>
          <div className="grid gap-2 sm:grid-cols-3 lg:grid-cols-6">
            {EMNER.map((em, e) => {
              const andel = emneGns[e] / emneMaks[e];
              return (
                <div key={em.koncept} className="rounded-lg p-2 ring-1 ring-slate-200">
                  <div className="text-xs text-slate-500">{em.navn}</div>
                  <div className="text-lg font-bold tabular-nums">{emneGns[e].toFixed(1).replace('.', ',')}<span className="text-sm font-normal text-slate-500">/{emneMaks[e]}</span></div>
                  <div className="mt-1 h-1.5 rounded bg-slate-100"><div className="h-1.5 rounded" style={{ width: `${andel * 100}%`, background: farve(andel) }} /></div>
                </div>
              );
            })}
          </div>
        </Card>
      )}

      <Card className="p-0">
        <div className="flex flex-wrap items-center gap-3 border-b border-slate-200 px-4 py-3">
          <h2 className="font-semibold text-tc">Resultater</h2>
          <span className="flex items-center gap-3 text-xs text-slate-500">
            <Prik u="rigtig" /> rigtig <Prik u="forkert" /> forkert <Prik u="blank" /> blank · opgave 5 i hvert emne giver 2 point
          </span>
          <div className="ml-auto flex flex-wrap items-center gap-3 text-sm">
            <label className="flex items-center gap-1.5 text-slate-500">
              <input type="checkbox" checked={alle} onChange={(e) => setAlle(e.target.checked)} /> vis begge forsøg
            </label>
            <label htmlFor="rt-sort" className="text-slate-500">Sortér</label>
            <select id="rt-sort" value={sort} onChange={(e) => setSort(e.target.value as Sort)} className="rounded-md border border-slate-300 px-2 py-1">
              <option value="point">point</option><option value="navn">navn</option><option value="dato">afleveret</option>
            </select>
            <button onClick={() => csv(raekker)} className="rounded-md bg-tc px-3 py-1 font-medium text-white hover:bg-tc-dark">CSV</button>
          </div>
        </div>
        {vist.length === 0 ? <p className="px-4 py-6 text-sm text-slate-500">Ingen har afleveret testen endnu.</p> : (
          <div className="overflow-x-auto">
            <table className="w-full border-collapse text-xs">
              <thead>
                <tr className="bg-slate-50 text-slate-500">
                  <th className="sticky left-0 z-10 bg-slate-50 px-3 py-2 text-left font-semibold">Elev</th>
                  <th className="px-2 py-2 text-right font-semibold">Point</th>
                  {EMNER.map((em) => <th key={em.koncept} className="px-1 py-2 text-center font-semibold">{em.navn}</th>)}
                  <th className="px-2 py-2 text-right font-semibold" title="Afleverede øvesæt">Øvesæt</th>
                  <th className="px-3 py-2 text-left font-semibold">Afleveret</th>
                </tr>
              </thead>
              <tbody>
                {vist.map((x) => {
                  const u = udfald(x.f);
                  return (
                    <tr key={x.email + x.nr} className="border-t border-slate-100 hover:bg-slate-50/60">
                      <td className="sticky left-0 z-10 max-w-56 bg-white px-3 py-1.5">
                        <div className="truncate font-medium">{x.navn ?? <i className="text-slate-400">intet navn</i>}</div>
                        <div className="truncate text-[11px] text-slate-500">{x.email}</div>
                      </td>
                      <td className="whitespace-nowrap px-2 text-right">
                        <span className={'text-sm font-bold tabular-nums ' + (x.score >= BESTAAET ? 'text-emerald-500' : 'text-rose-400')}>{x.score}</span>
                        <span className="text-slate-500">/{MAKS}</span>
                        <div className="text-[10px] text-slate-500">{x.nr === 2 ? '2. forsøg' : '1. forsøg'}{x.score >= BESTAAET ? ' · bestået' : ''}</div>
                      </td>
                      {EMNER.map((em, e) => {
                        const { s, m } = emneScore(u, e);
                        return (
                          <td key={em.koncept} className="px-1.5 py-1.5 text-center">
                            <div className="flex justify-center gap-0.5">
                              {Array.from({ length: PR_EMNE }, (_, j) => {
                                const i = e * PR_EMNE + j;
                                const svar = x.f.opg[i]?.[1];
                                return <Prik key={j} u={u[i]} stor={point(i) === 2}
                                  titel={`Opgave ${i + 1} (${point(i)} p): ${u[i]}${svar ? ` · svar: ${svar}` : ''}`} />;
                              })}
                            </div>
                            <div className="mt-0.5 tabular-nums text-slate-500">{s}/{m}</div>
                          </td>
                        );
                      })}
                      <td className="px-2 text-right tabular-nums text-slate-600">{x.oeve || ''}</td>
                      <td className="whitespace-nowrap px-3 text-slate-500">{fmtDateTime(x.f.afleveret)}</td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </Card>

      {data.mangler.length > 0 && (
        <Card className="space-y-2">
          <h2 className="font-semibold text-tc">Ansøgere, der ikke har afleveret testen</h2>
          <p className="text-xs text-slate-500">Også dem, der er i gang: svarene sendes først, når sættet afleveres.</p>
          <div className="flex flex-wrap gap-2 text-sm">
            {data.mangler.map((m) => <span key={m.email} title={m.email} className="rounded-lg px-2.5 py-1 ring-1 ring-slate-300">{m.navn}</span>)}
          </div>
        </Card>
      )}
    </div>
  );
}

const udfald = (f: Forsoeg): Udfald[] => f.opg.map((o) => o[0]);
const farve = (andel: number) => (andel >= 0.75 ? '#10b981' : andel >= 0.5 ? '#f59e0b' : '#f43f5e');

function Prik({ u, stor, titel }: { u: Udfald; stor?: boolean; titel?: string }) {
  const c = u === 'rigtig' ? 'bg-emerald-500' : u === 'forkert' ? 'bg-rose-500' : 'bg-slate-300';
  return <span title={titel} className={'inline-block rounded-sm ' + c + ' ' + (stor ? 'h-3.5 w-3' : 'h-3.5 w-2')} />;
}

function Box({ label, value }: { label: string; value: number | string }) {
  return (
    <Card className="py-3">
      <div className="text-xs text-slate-500">{label}</div>
      <div className="text-2xl font-bold tabular-nums">{value}</div>
    </Card>
  );
}

function csv(rs: Raekke[]) {
  const hoved = ['navn', 'email', 'forsoeg', 'point', 'bestaaet', ...EMNER.map((e) => e.navn), ...Array.from({ length: EMNER.length * PR_EMNE }, (_, i) => `opg${i + 1}`), 'oevesaet', 'afleveret'];
  const linjer = rs.map((x) => {
    const u = udfald(x.f);
    return [x.navn ?? '', x.email, x.nr, x.score, x.score >= BESTAAET ? 'ja' : 'nej', ...EMNER.map((_, e) => emneScore(u, e).s),
      ...u.map((v) => (v === 'rigtig' ? 1 : v === 'forkert' ? 0 : '')), x.oeve, x.f.afleveret];
  });
  const tekst = [hoved, ...linjer].map((l) => l.map((v) => `"${String(v).replace(/"/g, '""')}"`).join(';')).join('\n');
  const a = document.createElement('a');
  a.href = URL.createObjectURL(new Blob(['﻿' + tekst], { type: 'text/csv;charset=utf-8' }));
  a.download = 'regneteknik-test.csv';
  a.click();
}
