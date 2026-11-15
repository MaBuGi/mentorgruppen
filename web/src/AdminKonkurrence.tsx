import { useCallback, useEffect, useState } from 'react';
import type { AdminContest, Api, Contest } from './api';
import { Card, Spinner } from './App';
import { Box, Cell, Legend } from './Admin';
import { contestPhase } from './Konkurrence';
import ScoreboardView from './Scoreboard';
import { fmtDateTime } from './format';

const TOPIC: Record<string, string> = { algebra: 'Alg', kombinatorik: 'Komb', talteori: 'Tal', geometri: 'Geo' };

// Admin → Konkurrence: alle hold × opgaver med svar, scoreboardet (også når det er skjult for eleverne)
// og knappen, der viser resultatet for alle efter konkurrencen.
export default function AdminKonkurrence({ api }: { api: Api }) {
  const [contest, setContest] = useState<Contest | null | undefined>(undefined);
  const [data, setData] = useState<AdminContest | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  const load = useCallback(async () => {
    try {
      const c = (await api.contests()).at(-1) ?? null;
      setContest(c);
      if (c) setData(await api.adminContest(c.id));
      setError(null);
    } catch (e) {
      setError((e as Error).message);
    }
  }, [api]);
  useEffect(() => {
    void load();
    const t = setInterval(load, 30_000);
    return () => clearInterval(t);
  }, [load]);

  async function reveal(on: boolean) {
    if (!contest) return;
    setBusy(true);
    try {
      await api.revealContest(contest.id, on);
      await load();
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setBusy(false);
    }
  }

  if (error) return <Card className="text-sm text-red-700">{error}</Card>;
  if (contest === undefined) return <Spinner />;
  if (!contest) return <Card className="text-sm">Der er ingen konkurrence i databasen endnu (kør supabase/seed_konkurrence.sql).</Card>;
  if (!data) return <Spinner />;

  const phase = contestPhase(contest);
  const active = data.teams.filter((t) => Object.keys(t.cells).length > 0);
  const onTeams = data.teams.reduce((s, t) => s + t.members.length, 0);

  return (
    <div className="space-y-5">
      <Card className="flex flex-wrap items-center gap-x-6 gap-y-3">
        <div>
          <div className="text-xs font-semibold uppercase tracking-wide text-slate-500">{contest.title}</div>
          <div className="text-sm text-slate-600">
            {fmtDateTime(contest.opens_at)} – {fmtDateTime(contest.closes_at)} · scoreboard skjult de sidste {contest.freeze_minutes} min.
          </div>
          <div className="mt-1 text-sm font-semibold text-tc">
            {phase === 'foer' ? 'Ikke startet' : phase === 'aaben' ? 'I gang' : 'Slut'}
            {' · '}{contest.revealed ? 'resultatet er vist for alle' : 'resultatet er ikke vist for alle'}
          </div>
        </div>
        <div className="ml-auto">
          {contest.revealed
            ? <button disabled={busy} onClick={() => reveal(false)} className="rounded-lg px-4 py-2 text-sm font-semibold text-slate-600 ring-1 ring-slate-300 hover:bg-slate-50 disabled:opacity-50">Skjul resultatet igen</button>
            : <button disabled={busy} onClick={() => reveal(true)} className="rounded-lg bg-tc px-4 py-2 text-sm font-semibold text-white hover:bg-tc-dark disabled:opacity-50">Vis resultatet for alle</button>}
        </div>
      </Card>

      <div className="grid gap-4 sm:grid-cols-4">
        <Box label="Hold" value={data.teams.length} />
        <Box label="Elever på hold" value={onTeams} />
        <Box label="Uden hold" value={data.unassigned.length} />
        <Box label="Gns. point (aktive hold)" value={active.length ? Math.round(active.reduce((s, t) => s + t.points, 0) / active.length) : 0} />
      </div>

      <ScoreboardView title="Top 3 hold" load={() => api.teamScoreboard(contest.id)} start={new Date(contest.opens_at).getTime()}
        end={contest.closes_at ? new Date(contest.closes_at).getTime() : null}
        subtitle="Det, eleverne ser (når scoreboardet ikke er skjult). Opdateres automatisk." refreshKey={contest.revealed} />

      <Card className="p-0">
        <div className="flex flex-wrap items-center gap-3 border-b border-slate-200 px-4 py-3">
          <h2 className="font-semibold text-tc">Alle hold</h2>
          <Legend />
        </div>
        <div className="overflow-x-auto">
          <table className="w-full border-collapse text-xs">
            <thead>
              <tr className="bg-slate-50 text-slate-500">
                <th className="px-2 py-2 text-right font-semibold">#</th>
                <th className="sticky left-0 z-10 bg-slate-50 px-3 py-2 text-left font-semibold">Hold</th>
                <th className="px-2 py-2 text-right font-semibold">Point</th>
                {data.problems.map((p) => (
                  <th key={p.id} className="w-7 px-0.5 py-2 text-center font-semibold" title={`${p.source} · ${p.topic} · svar ${p.answer}`}>
                    {p.nr}<div className="text-[9px] font-normal">{TOPIC[p.topic] ?? p.topic}</div>
                  </th>
                ))}
                <th className="px-3 py-2 text-left font-semibold">Seneste svar</th>
              </tr>
            </thead>
            <tbody>
              {data.teams.map((t, i) => (
                <tr key={t.id} className="border-t border-slate-100 hover:bg-slate-50/60">
                  <td className="px-2 text-right tabular-nums text-slate-500">{i + 1}</td>
                  <td className="sticky left-0 z-10 max-w-64 bg-white px-3 py-1.5">
                    <div className="truncate font-medium">{t.name}</div>
                    <div className="truncate text-[11px] text-slate-500" title={t.members.map((m) => `${m.name ?? '?'} <${m.email}>`).join('\n')}>
                      {t.members.length ? t.members.map((m) => m.name ?? m.email).join(', ') : 'ingen medlemmer'}
                    </div>
                  </td>
                  <td className="px-2 text-right text-sm font-bold tabular-nums text-tc">{t.points}</td>
                  {data.problems.map((p) => <Cell key={p.id} cell={t.cells[p.id]} answer={p.answer} />)}
                  <td className="whitespace-nowrap px-3 text-slate-500">{fmtDateTime(t.last_activity)}</td>
                </tr>
              ))}
            </tbody>
            <tfoot>
              <tr className="border-t-2 border-slate-200 bg-slate-50 text-slate-500">
                <td /><td className="sticky left-0 bg-slate-50 px-3 py-2 font-semibold">Løst af</td><td />
                {data.problems.map((p) => {
                  const n = active.filter((t) => t.cells[p.id]?.solved).length;
                  return <td key={p.id} className="text-center tabular-nums" title={`${n} af ${active.length} aktive hold`}>{active.length ? Math.round((100 * n) / active.length) : 0}%</td>;
                })}
                <td />
              </tr>
              <tr className="bg-slate-50 text-slate-500">
                <td /><td className="sticky left-0 bg-slate-50 px-3 pb-2 font-semibold">Svar</td><td />
                {data.problems.map((p) => <td key={p.id} className="pb-2 text-center font-mono font-semibold text-tc">{p.answer}</td>)}
                <td />
              </tr>
            </tfoot>
          </table>
        </div>
      </Card>

      {data.unassigned.length > 0 && (
        <Card>
          <h2 className="font-semibold text-tc">Uden hold ({data.unassigned.length})</h2>
          <ul className="mt-2 grid gap-x-6 gap-y-1 text-sm sm:grid-cols-2 lg:grid-cols-3">
            {data.unassigned.map((u) => (
              <li key={u.email} className="truncate">{u.name} <span className="text-slate-500">· {u.email}</span></li>
            ))}
          </ul>
        </Card>
      )}
    </div>
  );
}
