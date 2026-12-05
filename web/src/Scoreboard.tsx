import { useCallback, useEffect, useRef, useState } from 'react';
import { CartesianGrid, Legend, Line, LineChart, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts';
import type { Scoreboard, ScoreRow } from './api';
import { Card, Spinner } from './App';
import { cssColor, useTheme } from './theme';

const MEDAL = ['var(--color-gold)', 'var(--color-silver)', 'var(--color-bronze)'];

// Grafens farver i det aktuelle tema (SVG-attributter kan ikke bruge var()).
function useChartColors() {
  const theme = useTheme();
  void theme;
  return {
    grid: cssColor('--color-slate-200'), tick: cssColor('--color-slate-500'), axis: cssColor('--color-slate-300'),
    medal: ['--color-gold', '--color-silver', '--color-bronze'].map(cssColor),
  };
}

const day = new Intl.DateTimeFormat('da-DK', { day: 'numeric', month: 'short', timeZone: 'Europe/Copenhagen' });
const dayTime = new Intl.DateTimeFormat('da-DK', { weekday: 'short', day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit', timeZone: 'Europe/Copenhagen' });
const clock = new Intl.DateTimeFormat('da-DK', { hour: '2-digit', minute: '2-digit', timeZone: 'Europe/Copenhagen' });

// Podie (top 3) + graf over kumulerede point. Bruges til Træningsgym (elever, kun på admin-siden) og Konkurrence (hold).
// load hentes igen hvert 30. sekund, og når refreshKey ændrer sig.
export default function ScoreboardView({ load, start, end: endAt, subtitle, title = 'Scoreboard', refreshKey, hiddenText }: {
  load: () => Promise<Scoreboard>; start: number; end?: number | null; subtitle: string; title?: string;
  refreshKey?: unknown; hiddenText?: string;
}) {
  const [data, setData] = useState<Scoreboard | null>(null);
  const c = useChartColors();
  const [error, setError] = useState<string | null>(null);
  const loadRef = useRef(load);
  loadRef.current = load;

  const fetch = useCallback(async () => {
    try {
      setData(await loadRef.current());
      setError(null);
    } catch (e) {
      setError((e as Error).message);
    }
  }, []);
  useEffect(() => {
    void fetch();
    const t = setInterval(fetch, 30_000);
    return () => clearInterval(t);
  }, [fetch, refreshKey]);

  // Tidsaksen går til nu (eller til slut, hvis konkurrencen er slut).
  const end = Math.min(Date.now(), endAt ?? Infinity);
  const from = Math.min(end, start);
  const short = end - from < 2 * 86400e3; // under to døgn: klokkeslæt på aksen
  const top = data?.rows.filter((r) => r.pos <= 3) ?? [];
  const mine = data?.rows.find((r) => r.me && r.pos > 3);

  return (
    <div className="space-y-5">
      <h2 className="text-lg font-semibold text-tc">{title}</h2>
      {error && <Card className="text-sm text-red-700">{error}</Card>}
      {!data && !error && <Spinner />}
      {data?.hidden && (
        <Card className="text-center">
          <div className="text-3xl">🙈</div>
          <p className="mt-2 font-semibold text-tc">{hiddenText ?? 'Scoreboardet er skjult lige nu.'}</p>
        </Card>
      )}
      {data && !data.hidden && (
        <>
          {data.frozen && (
            <p className="rounded-lg bg-amber-50 px-3 py-2 text-sm font-medium text-amber-900">
              Scoreboardet er skjult for eleverne lige nu. Kun administratorer kan se det.
            </p>
          )}
          <div className="grid items-end gap-4 sm:grid-cols-3">
            {[0, 1, 2].map((i) => <Podium key={i} row={top[i]} place={i + 1} />)}
          </div>
          {mine && (
            <p className="text-center text-sm text-slate-600">
              I ligger nr. <b>{mine.rank}</b> med <b>{mine.points}</b> point.
            </p>
          )}

          <Card>
            <h2 className="mb-1 font-semibold text-tc">Point over tid</h2>
            <p className="mb-4 text-xs text-slate-500">{subtitle}</p>
            <div className="h-80 w-full">
              <ResponsiveContainer>
                <LineChart data={merged(chartRows(data.rows), from, end)} margin={{ top: 5, right: 20, bottom: 5, left: 0 }}>
                  <CartesianGrid stroke={c.grid} strokeDasharray="3 3" />
                  <XAxis dataKey="t" type="number" scale="time" domain={[from, end]}
                    ticks={short ? undefined : dayTicks(from, end)} tickFormatter={(t) => (short ? clock : day).format(t)} tick={{ fontSize: 12, fill: c.tick }} stroke={c.axis} />
                  <YAxis allowDecimals={false} tick={{ fontSize: 12, fill: c.tick }} stroke={c.axis} width={44} />
                  <Tooltip contentStyle={{ background: 'var(--color-slate-50)', border: '1px solid var(--color-slate-200)', borderRadius: 8, color: 'var(--color-fg)' }} labelFormatter={(t) => dayTime.format(t as number)} formatter={(v, n) => [`${v} point`, n]} />
                  <Legend />
                  {chartRows(data.rows).map((r, i) => (
                    <Line key={r.name} name={r.name} dataKey={`k${i}`} type="stepAfter"
                      stroke={c.medal[r.pos - 1]} strokeWidth={2.5} dot={false} isAnimationActive={false} />
                  ))}
                </LineChart>
              </ResponsiveContainer>
            </div>
          </Card>
        </>
      )}
    </div>
  );
}

function chartRows(rows: ScoreRow[]) {
  return rows.filter((r) => r.pos <= 3 && r.points > 0);
}

// Kumulerede point som trapper på én fælles tidsakse (så tooltippen viser alles point på samme tidspunkt):
// 0 ved start, et trin pr. rigtigt svar, vandret ud til nu.
function merged(rows: ScoreRow[], start: number, end: number) {
  const ser = rows.map((r) => r.series.map((s) => ({ t: new Date(s.t).getTime(), p: s.p })));
  const times = [...new Set([start, ...ser.flat().map((s) => s.t), end])].sort((a, b) => a - b);
  return times.map((t) => {
    const point: Record<string, number> = { t };
    ser.forEach((s, i) => { point[`k${i}`] = s.filter((x) => x.t <= t).at(-1)?.p ?? 0; });
    return point;
  });
}

// Én akse-mærkat pr. døgn (lokal midnat), højst ca. 8 stk.
function dayTicks(start: number, end: number) {
  const d = new Date(start);
  d.setHours(0, 0, 0, 0);
  const ticks: number[] = [];
  for (d.setDate(d.getDate() + 1); d.getTime() <= end; d.setDate(d.getDate() + 1)) ticks.push(d.getTime());
  const step = Math.ceil(ticks.length / 8);
  return ticks.filter((_, i) => i % step === 0);
}

function Podium({ row, place }: { row?: ScoreRow; place: number }) {
  // Podiet: 2 – 1 – 3 på bred skærm, 1 – 2 – 3 under hinanden på mobil.
  const height = ['sm:pt-10', 'sm:pt-6', 'sm:pt-4'][place - 1];
  return (
    <div className={['order-1 sm:order-2', 'order-2 sm:order-1', 'order-3'][place - 1]}>
      <Card className={'text-center ' + height + (row?.me ? ' ring-2 ring-tc/40' : '')}>
        <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-full text-xl font-black text-white shadow"
          style={{ background: MEDAL[place - 1] }}>{place}</div>
        <div className="mt-3 truncate text-lg font-bold">{row ? row.name : '–'}</div>
        <div className="text-2xl font-bold tabular-nums text-tc">{row ? row.points : 0}</div>
        <div className="text-xs text-slate-500">point{row?.members != null && ` · ${row.members} ${row.members === 1 ? 'medlem' : 'medlemmer'}`}</div>
        {row?.me && <div className="mt-1 text-xs font-semibold text-tc">Jeres hold</div>}
      </Card>
    </div>
  );
}
