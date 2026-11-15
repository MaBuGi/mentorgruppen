import { useCallback, useEffect, useMemo, useState } from 'react';
import type { Api, Attempt, Contest, ContestProblem, MyTeam, TeamInfo } from './api';
import { Card, Spinner } from './App';
import { ProblemCard, Stat } from './Problems';
import ScoreboardView from './Scoreboard';

// Holdkonkurrencen: eleverne danner hold, et svar fra ét medlem gælder for hele holdet (3 forsøg pr. opgave, 30/15/5).
// Før start: nedtælling, og man kan allerede oprette/vælge hold. Opgaverne dukker op, når nedtællingen når nul.
// De sidste freeze_minutes minutter er scoreboardet skjult (det styrer serveren); efter slut kan opgaverne ses, men ikke besvares.

type Phase = 'foer' | 'aaben' | 'slut';
type Filter = 'alle' | 'mangler' | 'loest';

const clock = new Intl.DateTimeFormat('da-DK', { hour: '2-digit', minute: '2-digit', timeZone: 'Europe/Copenhagen' });
const dayName = new Intl.DateTimeFormat('da-DK', { weekday: 'long', day: 'numeric', month: 'long', timeZone: 'Europe/Copenhagen' });
const ms = (s: string) => new Date(s).getTime();

export function contestPhase(c: Contest, now = Date.now()): Phase {
  if (now < ms(c.opens_at)) return 'foer';
  if (c.closes_at && now >= ms(c.closes_at)) return 'slut';
  return 'aaben';
}

function useNow(step = 1000) {
  const [now, setNow] = useState(Date.now());
  useEffect(() => {
    const t = setInterval(() => setNow(Date.now()), step);
    return () => clearInterval(t);
  }, [step]);
  return now;
}

function countdown(msLeft: number) {
  const s = Math.max(0, Math.ceil(msLeft / 1000));
  const h = Math.floor(s / 3600), m = Math.floor((s % 3600) / 60), sec = s % 60;
  const pad = (n: number) => String(n).padStart(2, '0');
  return h > 0 ? `${h}:${pad(m)}:${pad(sec)}` : `${m}:${pad(sec)}`;
}

export default function Konkurrence({ api }: { api: Api }) {
  const [contest, setContest] = useState<Contest | null | undefined>(undefined);
  const [team, setTeam] = useState<MyTeam | null | undefined>(undefined);
  const [problems, setProblems] = useState<ContestProblem[] | null>(null);
  const [picking, setPicking] = useState(false);
  const [filter, setFilter] = useState<Filter>('alle');
  const [error, setError] = useState<string | null>(null);
  const now = useNow();

  // Den nyeste konkurrence. Hentes igen hvert minut, hvis tiderne bliver rettet.
  const loadContest = useCallback(async () => {
    try {
      const cs = await api.contests();
      setContest((old) => {
        const c = cs.at(-1) ?? null;
        return old && c && JSON.stringify(old) === JSON.stringify(c) ? old : c;
      });
    } catch (e) {
      setError((e as Error).message);
    }
  }, [api]);
  useEffect(() => {
    void loadContest();
    const t = setInterval(loadContest, 60_000);
    return () => clearInterval(t);
  }, [loadContest]);

  const contestId = contest?.id ?? null;
  const loadTeam = useCallback(async () => {
    if (contestId == null) return;
    try {
      setTeam(await api.myTeam(contestId));
    } catch (e) {
      setError((e as Error).message);
    }
  }, [api, contestId]);
  // Holdkammeraternes svar dukker op inden for 20 sekunder.
  useEffect(() => {
    void loadTeam();
    const t = setInterval(loadTeam, 20_000);
    return () => clearInterval(t);
  }, [loadTeam]);

  const phase = contest ? contestPhase(contest, now) : null;
  const started = phase === 'aaben' || phase === 'slut';

  // Opgaverne hentes, når nedtællingen når nul. Er serverens ur lidt bagud, er listen tom: prøv igen om 3 s.
  useEffect(() => {
    if (contestId == null || !started) return;
    let stop = false;
    let timer: ReturnType<typeof setTimeout>;
    const get = async () => {
      try {
        const p = await api.contestProblems(contestId);
        if (stop) return;
        setProblems(p);
        if (p.length === 0) timer = setTimeout(get, 3000);
      } catch (e) {
        if (!stop) setError((e as Error).message);
      }
    };
    void get();
    return () => { stop = true; clearTimeout(timer); };
  }, [api, contestId, started]);

  const byProblem = useMemo(() => {
    const m: Record<string, Attempt[]> = {};
    for (const a of team?.attempts ?? []) (m[a.problem_id] ??= []).push(a);
    return m;
  }, [team]);

  const stats = useMemo(() => {
    let solved = 0, locked = 0;
    for (const p of problems ?? []) {
      const list = byProblem[p.id] ?? [];
      if (list.some((a) => a.correct)) solved++;
      else if (list.length >= 3) locked++;
    }
    return { points: (team?.attempts ?? []).reduce((s, a) => s + a.points, 0), solved, locked };
  }, [byProblem, problems, team]);

  if (error) return <Card className="text-sm text-red-700">{error}</Card>;
  if (contest === undefined) return <Spinner />;
  if (!contest || !phase) {
    return <Card className="text-center"><h2 className="text-lg font-semibold text-tc">Ingen konkurrence endnu</h2></Card>;
  }

  const opens = ms(contest.opens_at);
  const closes = contest.closes_at ? ms(contest.closes_at) : null;
  const freezeAt = closes != null ? closes - contest.freeze_minutes * 60e3 : null;
  const frozenNow = freezeAt != null && now >= freezeAt && !contest.revealed;
  const myName = team?.members.find((m) => m.me)?.name ?? null;
  const total = problems?.length ?? 0;
  const shown = (problems ?? []).filter((p) => {
    const list = byProblem[p.id] ?? [];
    const done = list.some((a) => a.correct) || list.length >= 3;
    return filter === 'alle' || (filter === 'loest' ? done : !done);
  });

  return (
    <div className="space-y-5">
      <Card className={phase === 'foer' ? 'text-center' : ''}>
        <div className="text-xs font-semibold uppercase tracking-wide text-slate-500">
          {contest.title} · {dayName.format(opens)} kl. {clock.format(opens)}{closes != null && `–${clock.format(closes)}`}
        </div>
        {phase === 'foer' && (
          <>
            <h2 className="mt-2 text-2xl font-bold text-tc">Konkurrencen starter kl. {clock.format(opens)}</h2>
            <div className="mt-2 font-mono text-5xl font-bold tabular-nums text-tc">{countdown(opens - now)}</div>
            <p className="mt-3 text-sm text-slate-600">Opgaverne dukker op her, når nedtællingen når nul. Find jeres hold allerede nu.</p>
          </>
        )}
        {phase === 'aaben' && (
          <div className="mt-1 flex flex-wrap items-baseline gap-x-4 gap-y-1">
            <h2 className="text-xl font-bold text-tc">Konkurrencen er i gang</h2>
            {closes != null && (
              <span className="text-sm text-slate-600">
                Slutter kl. {clock.format(closes)} · <b className="font-mono tabular-nums text-tc">{countdown(closes - now)}</b> tilbage
              </span>
            )}
          </div>
        )}
        {phase === 'slut' && <h2 className="mt-1 text-xl font-bold text-tc">Konkurrencen er slut</h2>}
        <p className={'mt-2 text-sm text-slate-600 ' + (phase === 'foer' ? 'mx-auto max-w-xl' : '')}>
          I svarer som hold: et svar fra ét medlem gælder for hele holdet. Holdet har 3 forsøg pr. opgave og får 30, 15 eller 5 point
          for et rigtigt svar i 1., 2. eller 3. forsøg. Scoreboardet er skjult de sidste {contest.freeze_minutes} minutter.
        </p>
      </Card>

      {team === undefined && <Spinner />}
      {team !== undefined && (!team || picking) && phase !== 'slut' && (
        <TeamPicker api={api} contestId={contest.id} current={team}
          onDone={async () => { setPicking(false); await loadTeam(); }} onCancel={team ? () => setPicking(false) : undefined} />
      )}
      {team && !picking && (
        <Card className="flex flex-wrap items-center gap-x-8 gap-y-4">
          <div className="min-w-48">
            <div className="text-xs font-semibold uppercase tracking-wide text-slate-500">Jeres hold</div>
            <div className="text-xl font-bold text-tc">{team.name}</div>
            <div className="mt-1 flex flex-wrap gap-1">
              {team.members.map((m) => (
                <span key={m.name} className={'rounded-full px-2 py-0.5 text-xs ' + (m.me ? 'bg-tc text-white' : 'bg-slate-100 text-slate-700')}>{m.name}</span>
              ))}
            </div>
            {phase !== 'slut' && (
              <button onClick={() => setPicking(true)} className="mt-2 text-xs text-slate-500 underline hover:text-tc">Skift hold</button>
            )}
          </div>
          {started && (
            <>
              <Stat label="Holdets point" value={stats.points} big />
              <Stat label="Løst" value={`${stats.solved}/${total}`} />
              <Stat label="Låst" value={stats.locked} />
              {total > 0 && (
                <div className="min-w-40 flex-1">
                  <div className="h-2.5 overflow-hidden rounded-full bg-slate-100">
                    <div className="h-full rounded-full bg-tc transition-all" style={{ width: `${(100 * stats.solved) / total}%` }} />
                  </div>
                  <div className="mt-1 text-right text-xs text-slate-500">{Math.round((100 * stats.solved) / total)} % løst</div>
                </div>
              )}
            </>
          )}
        </Card>
      )}

      {started && (
        <ScoreboardView title="Top 3 hold" load={() => api.teamScoreboard(contest.id)} start={opens} end={closes}
          subtitle="Holdenes point under konkurrencen. Opdateres automatisk."
          refreshKey={`${stats.points}/${frozenNow}/${phase}/${contest.revealed}`}
          hiddenText={phase === 'slut' ? 'Konkurrencen er slut. Resultatet bliver afsløret om lidt!' : `Scoreboardet er skjult de sidste ${contest.freeze_minutes} minutter.`} />
      )}

      {started && (
        <>
          <h2 className="pt-2 text-lg font-semibold text-tc">Opgaver</h2>
          {!team && phase === 'aaben' && (
            <p className="rounded-lg bg-amber-50 px-3 py-2 text-sm font-medium text-amber-900">Vælg et hold ovenfor for at kunne svare.</p>
          )}
          {team && (
            <div className="flex gap-1 text-sm">
              {([['alle', 'Alle'], ['mangler', 'Mangler'], ['loest', 'Færdige']] as [Filter, string][]).map(([k, label]) => (
                <button key={k} onClick={() => setFilter(k)}
                  className={'rounded-full px-3 py-1 ' + (filter === k ? 'bg-tc text-white' : 'bg-white text-slate-600 ring-1 ring-slate-200 hover:ring-tc')}>
                  {label}
                </button>
              ))}
            </div>
          )}
          {(!problems || problems.length === 0) && <Spinner />}
          <div className="grid gap-4 lg:grid-cols-2">
            {shown.map((p) => (
              <ProblemCard key={p.id} problem={p} attempts={byProblem[p.id] ?? []} team
                readOnly={phase === 'slut' || !team}
                submit={(l) => api.contestSubmit(p.id, l)}
                onAttempt={(a) => {
                  setTeam((t) => (t ? { ...t, attempts: [...t.attempts, { ...a, by: myName }] } : t));
                  void loadTeam();
                }}
                onStale={loadTeam} />
            ))}
          </div>
          {problems && problems.length > 0 && shown.length === 0 && <p className="py-8 text-center text-sm text-slate-500">Ingen opgaver her.</p>}
        </>
      )}
    </div>
  );
}

function TeamPicker({ api, contestId, current, onDone, onCancel }: {
  api: Api; contestId: number; current: MyTeam | null; onDone: () => void; onCancel?: () => void;
}) {
  const [teams, setTeams] = useState<TeamInfo[] | null>(null);
  const [name, setName] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const load = useCallback(async () => {
    try {
      setTeams(await api.teams(contestId));
    } catch (e) {
      setError((e as Error).message);
    }
  }, [api, contestId]);
  useEffect(() => {
    void load();
    const t = setInterval(load, 15_000);
    return () => clearInterval(t);
  }, [load]);

  async function run(fn: () => Promise<void>) {
    setBusy(true);
    setError(null);
    try {
      await fn();
      onDone();
    } catch (e) {
      setError((e as Error).message);
      void load();
    } finally {
      setBusy(false);
    }
  }
  const valid = name.trim().length >= 2 && name.trim().length <= 30;

  return (
    <Card>
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <h2 className="text-lg font-semibold text-tc">{current ? 'Skift hold' : 'Vælg et hold'}</h2>
          <p className="mt-1 text-sm text-slate-600">
            Én fra holdet opretter det, og de andre vælger det på listen. Alle kan vælge et hvilket som helst hold.
            {current && ' Holdets point bliver på det gamle hold, hvis du skifter.'}
          </p>
        </div>
        {onCancel && <button onClick={onCancel} className="rounded-md px-2 py-1 text-sm text-slate-500 hover:bg-slate-100">Annullér</button>}
      </div>

      <form className="mt-4 flex flex-wrap gap-2" onSubmit={(e) => { e.preventDefault(); if (valid) void run(() => api.createTeam(contestId, name)); }}>
        <input value={name} onChange={(e) => setName(e.target.value)} maxLength={30} placeholder="Nyt holdnavn"
          className="min-w-0 flex-1 rounded-lg border border-slate-300 px-3 py-2 outline-none focus:border-tc focus:ring-2 focus:ring-tc/20" />
        <button disabled={busy || !valid} className="rounded-lg bg-tc px-4 py-2 text-sm font-semibold text-white hover:bg-tc-dark disabled:opacity-50">
          Opret hold
        </button>
      </form>
      {error && <p className="mt-3 rounded-lg bg-red-50 p-3 text-sm text-red-700">{error}</p>}

      {!teams && <Spinner />}
      {teams && teams.length === 0 && <p className="mt-4 text-sm text-slate-500">Der er ingen hold endnu. Opret det første!</p>}
      {teams && teams.length > 0 && (
        <ul className="mt-4 grid gap-2 sm:grid-cols-2">
          {teams.map((t) => (
            <li key={t.id} className={'flex items-center gap-3 rounded-lg border px-3 py-2 ' + (t.mine ? 'border-tc bg-tc-light' : 'border-slate-200')}>
              <div className="min-w-0 flex-1">
                <div className="truncate font-semibold">{t.name}</div>
                <div className="truncate text-xs text-slate-500">{t.members.length ? t.members.join(', ') : 'ingen medlemmer'}</div>
              </div>
              {t.mine
                ? <span className="text-xs font-semibold text-tc">Dit hold</span>
                : <button disabled={busy} onClick={() => run(() => api.joinTeam(t.id))}
                    className="rounded-md bg-white px-3 py-1 text-sm font-medium text-tc ring-1 ring-tc/40 hover:bg-tc hover:text-white disabled:opacity-50">
                    Vælg
                  </button>}
            </li>
          ))}
        </ul>
      )}
    </Card>
  );
}
