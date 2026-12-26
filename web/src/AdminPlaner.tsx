import { useCallback, useEffect, useMemo, useState } from 'react';
import type { AdminKoncepter, AdminKUser, Api, Niveau } from './api';
import { Card, Spinner } from './App';
import { fmtDateTime } from './format';
import { NIVEAU } from './koncepter/data';
import Plan, { Bjaelke, NIV, iPlaner } from './koncepter/Plan';

// Admin → Træningsplaner: hvordan hver elev klarer sig i koncept-opgaverne (træet), set i forhold til elevens mål fra
// ansøgningen. Regneteknik tæller ikke med. Klik på en elev for at se hele planen (pr. sværhedsgrad og pr. felt).
// Fjerner Regneteknik-opgaverne fra opgavelisten og fra hver elevs løste, ventende, hint og forsøg.
function udenRegneteknik(d: AdminKoncepter): AdminKoncepter {
  const regne = new Set(d.problems.filter((p) => !iPlaner(p.concept)).map((p) => p.id));
  const med = (id: string) => !regne.has(id);
  return {
    problems: d.problems.filter((p) => med(p.id)),
    users: d.users.map((u) => ({
      ...u, solved: u.solved.filter(med), pending: u.pending.filter(med), hints: u.hint_ids.filter(med).length,
      tries: u.tries_koncept ? Object.entries(u.tries_koncept).reduce((s, [c, n]) => s + (iPlaner(c) ? n : 0), 0) : u.tries,
    })),
  };
}

type Sort = 'navn' | 'loest' | 'aktivitet' | 'maal';
const MAAL_KORT: Record<Niveau, string> = { '1-2': 'Opg. 1–2', '3': 'Opg. 3', '4-5': 'Opg. 4–5' };

export default function AdminPlaner({ api }: { api: Api }) {
  const [data, setData] = useState<AdminKoncepter | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [sort, setSort] = useState<Sort>('aktivitet');
  const [maalFilter, setMaalFilter] = useState<Niveau | 'alle' | 'ingen'>('alle');
  const [valgt, setValgt] = useState<string | null>(null);

  const load = useCallback(async () => {
    try { setData(udenRegneteknik(await api.adminKoncepter())); setError(null); } catch (e) { setError((e as Error).message); }
  }, [api]);
  useEffect(() => {
    void load();
    const t = setInterval(load, 60_000);
    return () => clearInterval(t);
  }, [load]);

  const niveauOf = useMemo(() => Object.fromEntries((data?.problems ?? []).map((p) => [p.id, p.niveau ?? '1-2'])) as Record<string, Niveau>, [data]);
  const total = useMemo(() => {
    const t: Record<Niveau, number> = { '1-2': 0, '3': 0, '4-5': 0 };
    for (const p of data?.problems ?? []) t[p.niveau ?? '1-2']++;
    return t;
  }, [data]);
  const loestPr = (u: AdminKUser) => {
    const t: Record<Niveau, number> = { '1-2': 0, '3': 0, '4-5': 0 };
    for (const id of u.solved) if (niveauOf[id]) t[niveauOf[id]]++;
    return t;
  };
  // Andel af planen (niveauerne op til og med målet), som eleven har løst.
  const planPct = (u: AdminKUser) => {
    const l = loestPr(u);
    const niv = NIV.filter((n) => !u.goal || NIV.indexOf(n) <= NIV.indexOf(u.goal));
    const tot = niv.reduce((s, n) => s + total[n], 0);
    return tot ? niv.reduce((s, n) => s + l[n], 0) / tot : 0;
  };

  const users = useMemo(() => {
    let u = [...(data?.users ?? [])];
    if (maalFilter === 'ingen') u = u.filter((x) => !x.goal);
    else if (maalFilter !== 'alle') u = u.filter((x) => x.goal === maalFilter);
    const navn = (x: AdminKUser) => x.name ?? x.email;
    if (sort === 'navn') u.sort((a, b) => navn(a).localeCompare(navn(b), 'da'));
    if (sort === 'loest') u.sort((a, b) => planPct(b) - planPct(a) || b.solved.length - a.solved.length);
    if (sort === 'aktivitet') u.sort((a, b) => (b.last_activity ?? '').localeCompare(a.last_activity ?? ''));
    if (sort === 'maal') u.sort((a, b) => (b.goal ? NIV.indexOf(b.goal) : -1) - (a.goal ? NIV.indexOf(a.goal) : -1));
    return u;
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [data, sort, maalFilter]);

  // Den valgte elevs plan vises under tabellen: rul ned til den.
  useEffect(() => {
    if (valgt) setTimeout(() => document.getElementById('admin-plan')?.scrollIntoView({ behavior: 'smooth', block: 'start' }), 50);
  }, [valgt]);

  if (error) return <Card className="text-sm text-red-700">{error}</Card>;
  if (!data) return <Spinner />;
  const v = valgt ? data.users.find((u) => u.user_id === valgt) : null;
  const aktive = data.users.filter((u) => u.last_activity).length;
  const tael = (g: Niveau | null) => data.users.filter((u) => u.goal === g).length;

  return (
    <div className="space-y-5">
      <Card>
        <h2 className="text-lg font-semibold">Træningsplaner</h2>
        <p className="mt-1 text-sm text-slate-600">
          Fremdriften i koncept-opgaverne (træet) for elever, der har ansøgt om 2. runde, i forhold til deres mål fra ansøgningen. "Planen" er niveauerne op til og med
          målet. Regneteknik tæller ikke med. {data.users.length} har ansøgt, {data.users.filter((u) => !u.has_account).length} har ikke oprettet en konto endnu, og {aktive} er gået i gang. Klik på en elev for at se hele planen.
        </p>
        <div className="mt-3 flex flex-wrap items-center gap-2 text-sm">
          <span className="text-slate-500">Mål:</span>
          {(['alle', ...NIV, 'ingen'] as const).map((m) => (
            <button key={m} onClick={() => setMaalFilter(m)}
              className={'rounded-full px-3 py-1 font-medium ring-1 ' + (maalFilter === m ? 'bg-tc text-white ring-tc' : 'ring-slate-200 hover:ring-slate-300')}>
              {m === 'alle' ? `Alle (${data.users.length})` : m === 'ingen' ? `Intet mål (${tael(null)})` : `${MAAL_KORT[m]} (${tael(m)})`}
            </button>
          ))}
          <span className="ml-auto text-slate-500">Sortér:</span>
          <select value={sort} onChange={(e) => setSort(e.target.value as Sort)} className="rounded-md border border-slate-300 bg-white px-2 py-1">
            <option value="aktivitet">Seneste aktivitet</option>
            <option value="loest">Andel af planen løst</option>
            <option value="maal">Mål</option>
            <option value="navn">Navn</option>
          </select>
        </div>
      </Card>

      <Card className="overflow-x-auto p-0">
        <table className="w-full min-w-[46rem] text-sm">
          <thead>
            <tr className="border-b border-slate-200 text-left text-xs text-slate-500">
              <th className="px-4 py-2 font-semibold">Elev</th>
              <th className="px-2 py-2 font-semibold">Mål</th>
              {NIV.map((n) => (
                <th key={n} className="px-2 py-2 font-semibold" style={{ color: NIVEAU[n].farve }}>{MAAL_KORT[n]}</th>
              ))}
              <th className="px-2 py-2 text-right font-semibold">Forsøg</th>
              <th className="px-2 py-2 text-right font-semibold">Hint</th>
              <th className="px-4 py-2 font-semibold">Seneste aktivitet</th>
            </tr>
          </thead>
          <tbody>
            {users.map((u) => {
              const l = loestPr(u);
              return (
                <tr key={u.user_id} onClick={() => setValgt(valgt === u.user_id ? null : u.user_id)}
                  className={'cursor-pointer border-b border-slate-100 hover:bg-slate-50 ' + (valgt === u.user_id ? 'bg-tc-light' : '')}>
                  <td className="px-4 py-2.5">
                    <div className="font-medium">{u.name ?? '–'}</div>
                    <div className="text-xs text-slate-500">{u.email}</div>
                  </td>
                  <td className="px-2 py-2.5">
                    {u.goal ? <span className="rounded-full px-2 py-0.5 text-xs font-bold" style={{ color: NIVEAU[u.goal].farve, background: `color-mix(in srgb, ${NIVEAU[u.goal].farve} 15%, transparent)` }}>{MAAL_KORT[u.goal]}</span>
                      : <span className="text-xs text-slate-500">–</span>}
                  </td>
                  {NIV.map((n) => {
                    const over = u.goal && NIV.indexOf(n) > NIV.indexOf(u.goal);
                    return (
                      <td key={n} className={'w-36 px-2 py-2.5 ' + (over ? 'opacity-50' : '')}>
                        <Bjaelke t={{ loest: l[n], total: total[n] }} farve={NIVEAU[n].farve} />
                        <div className="mt-0.5 text-[11px] tabular-nums text-slate-500">{l[n]} / {total[n]}{u.goal === n ? ' · mål' : ''}</div>
                      </td>
                    );
                  })}
                  <td className="px-2 py-2.5 text-right tabular-nums">{u.tries}</td>
                  <td className="px-2 py-2.5 text-right tabular-nums">{u.hints}</td>
                  <td className="px-4 py-2.5 text-xs text-slate-500">
                    {u.last_activity ? fmtDateTime(u.last_activity) : u.has_account ? 'ikke startet' : 'ingen konto endnu'}
                    {u.pending.length > 0 && <div className="font-semibold text-violet-800">{u.pending.length} venter på feedback</div>}
                  </td>
                </tr>
              );
            })}
            {users.length === 0 && <tr><td colSpan={7} className="px-4 py-8 text-center text-slate-500">Ingen elever.</td></tr>}
          </tbody>
        </table>
      </Card>

      {v && (
        <div id="admin-plan">
          <Plan name={v.name ?? v.email} sub={v.email} maal={v.goal} problems={data.problems} solved={new Set(v.solved)} />
        </div>
      )}
    </div>
  );
}
