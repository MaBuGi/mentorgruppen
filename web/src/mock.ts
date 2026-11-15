// Kun til lokal afprøvning (`npm run dev:mock`): den rigtige schema.sql + seed.sql kører i PGlite (Postgres i
// browseren) bag en efterligning af Supabase-auth. Login: en vilkårlig e-mail og koden 123456.
// Kommer aldrig med i `npm run build`, fordi makeApi kun importerer filen, når VITE_MOCK=1.
import { PGlite } from '@electric-sql/pglite';
import shim from '../../test/auth_shim.sql?raw';
import schema from '../../supabase/schema.sql?raw';
import seed from '../../supabase/seed.sql?raw';
import konkStub from '../../test/konkurrence_stub.sql?raw';
import type { Api, User } from './api';

// Konkurrencen: supabase/seed_konkurrence.sql, hvis den findes (gitignored), ellers en lille stub fra test/.
const konkReal = import.meta.glob('../../supabase/seed_konkurrence.sql', { query: '?raw', import: 'default', eager: true }) as Record<string, string>;
const konkSeed = Object.values(konkReal)[0] ?? konkStub;

const KEY = 'traeningsgym-mock-user';
const KONK_KEY = 'traeningsgym-mock-konk';
const DEMO = ['Asger', 'Freja', 'Malthe', 'Ida', 'Viktor', 'Clara', 'Oskar', 'Alma'];

export async function mockApi(): Promise<Api> {
  const db = new PGlite('idb://traeningsgym-mock');
  const fresh = !(await db.query(`select 1 from pg_tables where tablename = 'attempts'`)).rows.length;
  if (fresh) {
    await db.exec(shim);
    await db.exec(schema);
    await db.exec(seed);
    // Datoerne fra seed.sql bevares, bortset fra at uge 1 altid er åben, når mocken oprettes.
    await db.exec(`update weeks set opens_at = now() - interval '2 days' where id = 1`);
    await demoData(db);
  }

  // Konkurrencen (også i en mock-database fra før Konkurrence fandtes). Ændres seed-filen, lægges den ind igen,
  // og demoholdene laves forfra. Konkurrencen startes 20 minutter før nu og slutter om 40 minutter (eller sæt
  // tiderne i konsollen: mockDb.exec("update contests set opens_at = now() + interval '1 minute'")).
  const konkHash = String(hash(konkSeed));
  if (fresh || !(await db.query(`select 1 from pg_tables where tablename = 'contests'`)).rows.length || localStorage.getItem(KONK_KEY) !== konkHash) {
    await db.exec(schema);
    await db.exec(`delete from teams`);
    await db.exec(konkSeed);
    await db.exec(`update contests set opens_at = now() - interval '20 minutes', closes_at = now() + interval '40 minutes', revealed = false`);
    await demoTeams(db);
    localStorage.setItem(KONK_KEY, konkHash);
  }

  (window as unknown as { mockDb: PGlite }).mockDb = db; // til fejlsøgning i konsollen
  let user: User | null = JSON.parse(localStorage.getItem(KEY) ?? 'null');
  const listeners = new Set<(u: User | null) => void>();
  const setUser = (u: User | null) => {
    user = u;
    localStorage.setItem(KEY, JSON.stringify(u));
    listeners.forEach((cb) => cb(u));
  };

  async function q<T>(sql: string, params: unknown[] = []): Promise<T[]> {
    try {
      return await db.transaction(async (tx) => {
        await tx.query(`select set_config('request.jwt.claims', $1, true)`,
          [JSON.stringify(user ? { sub: user.id, email: user.email, role: 'authenticated' } : {})]);
        await tx.exec(`set local role ${user ? 'authenticated' : 'anon'}`);
        return (await tx.query<T>(sql, params)).rows;
      });
    } catch (e) {
      const err = e as { message: string; code?: string };
      if (err.code === '23505') throw new Error('Det navn er taget. Vælg et andet.');
      throw new Error(err.message);
    }
  }
  const one = async <T>(sql: string, params: unknown[] = []) => (await q<{ r: T }>(sql, params))[0]?.r;

  return {
    mock: true,
    async currentUser() { return user; },
    onAuthChange(cb) { listeners.add(cb); return () => listeners.delete(cb); },
    async sendCode(email) {
      if (!/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(email)) throw new Error('Ugyldig e-mail');
    },
    async verifyCode(email, code) {
      if (code !== '123456') throw new Error('Token has expired or is invalid');
      const e = email.trim().toLowerCase();
      await db.query(`insert into auth.users (email) values ($1) on conflict (email) do nothing`, [e]);
      await db.query(`update auth.users set last_sign_in_at = now() where email = $1`, [e]);
      const id = (await db.query<{ id: string }>(`select id from auth.users where email = $1`, [e])).rows[0].id;
      setUser({ id, email: e });
    },
    async signOut() { setUser(null); },
    async getProfile() {
      return (await q<{ display_name: string }>(`select display_name from profiles`))[0]?.display_name ?? null;
    },
    async saveProfile(name) {
      await q(`insert into profiles (user_id, display_name) values (auth.uid(), $1)
               on conflict (user_id) do update set display_name = excluded.display_name`, [name.trim()]);
    },
    weeks: () => q(`select * from weeks order by id`),
    problems: (week) => q(`select * from problems where week_id = $1 order by nr`, [week]),
    attempts: () => q(`select problem_id, letter, correct, points, created_at from attempts order by created_at`),
    submit: (problem, letter) => one(`select submit_answer($1, $2) as r`, [problem, letter]),
    scoreboard: (week) => one(`select scoreboard($1) as r`, [week]),
    isAdmin: () => one(`select is_admin() as r`),
    adminProgress: (week) => one(`select admin_progress($1) as r`, [week]),
    contests: () => q(`select * from contests order by id`),
    contestProblems: (contest) => q(`select * from contest_problems where contest_id = $1 order by nr`, [contest]),
    teams: (contest) => one(`select contest_teams($1) as r`, [contest]),
    myTeam: (contest) => one(`select my_team($1) as r`, [contest]),
    async createTeam(contest, name) { await q(`select create_team($1, $2)`, [contest, name]); },
    async joinTeam(team) { await q(`select join_team($1)`, [team]); },
    contestSubmit: (problem, letter) => one(`select contest_submit($1, $2) as r`, [problem, letter]),
    teamScoreboard: (contest) => one(`select team_scoreboard($1) as r`, [contest]),
    async revealContest(contest, revealed) { await q(`select reveal_contest($1, $2)`, [contest, revealed]); },
    adminContest: (contest) => one(`select admin_contest($1) as r`, [contest]),
  };
}

function hash(s: string) {
  let h = 5381;
  for (let i = 0; i < s.length; i++) h = ((h * 33) ^ s.charCodeAt(i)) | 0;
  return h >>> 0;
}

// Fire demohold af demoeleverne, der har svaret på konkurrencens opgaver siden starten.
async function demoTeams(db: PGlite) {
  const people = (await db.query<{ user_id: string }>(
    `select pr.user_id from profiles pr join auth.users au on au.id = pr.user_id where au.email like '%@example.dk' order by au.created_at`)).rows;
  const probs = (await db.query<{ id: string; letter: string }>(
    `select p.id, a.letter from contest_problems p join contest_answers a on a.problem_id = p.id where p.contest_id = 1 order by p.nr`)).rows;
  const start = (await db.query<{ t: Date }>(`select opens_at as t from contests where id = 1`)).rows[0].t.getTime();
  const plan: [string, number[], number][] = [['Pi-raterne', [0, 1, 2], 0.75], ['Vinkeljægerne', [3, 4], 0.6], ['Primtallene', [5, 6], 0.5], ['Euler-banden', [7], 0.4]];
  let seedN = 11;
  const rnd = () => ((seedN = (seedN * 16807) % 2147483647) / 2147483647);
  for (const [name, idx, skill] of plan) {
    const members = idx.map((i) => people[i]?.user_id).filter(Boolean);
    if (!members.length) continue;
    const team = (await db.query<{ id: number }>(`insert into teams (contest_id, name, created_by) values (1, $1, $2) returning id`, [name, members[0]])).rows[0].id;
    for (const u of members) await db.query(`insert into team_members (contest_id, user_id, team_id) values (1, $1, $2)`, [u, team]);
    let t = start;
    for (const p of probs.slice(0, Math.ceil(probs.length * (0.3 + 0.5 * rnd())))) {
      const wrong = 'ABCDE'.split('').filter((l) => l !== p.letter);
      for (let k = 0; k < 3; k++) {
        t += 60e3 * (1 + 3 * rnd());
        if (t > Date.now() - 30e3) break;
        const right = rnd() < skill;
        await db.query(`insert into team_attempts (team_id, problem_id, user_id, letter, correct, points, created_at) values ($1, $2, $3, $4, $5, $6, $7)`,
          [team, p.id, members[Math.floor(rnd() * members.length)], right ? p.letter : wrong[k], right, right ? [30, 15, 5][k] : 0, new Date(t).toISOString()]);
        if (right) break;
      }
    }
  }
}

// Otte opdigtede deltagere, der har løst noget af uge 1 i løbet af de sidste to dage.
async function demoData(db: PGlite) {
  const probs = (await db.query<{ id: string; letter: string }>(
    `select p.id, a.letter from problems p join answers a on a.problem_id = p.id where p.week_id = 1 order by p.nr`)).rows;
  let seedN = 7;
  const rnd = () => ((seedN = (seedN * 16807) % 2147483647) / 2147483647);
  for (const [i, name] of DEMO.entries()) {
    const id = (await db.query<{ id: string }>(`insert into auth.users (email, last_sign_in_at) values ($1, now()) returning id`,
      [`${name.toLowerCase()}@example.dk`])).rows[0].id;
    await db.query(`insert into profiles (user_id, display_name) values ($1, $2)`, [id, name]);
    const skill = 0.35 + 0.08 * i;
    const n = Math.floor(probs.length * (0.2 + 0.6 * rnd()));
    let t = Date.now() - 48 * 3600e3 * (0.4 + 0.6 * rnd());
    for (const p of probs.slice(0, n)) {
      const wrong = 'ABCDE'.split('').filter((l) => l !== p.letter);
      for (let k = 0; k < 3; k++) {
        t += 4 * 60e3 * (1 + 5 * rnd());
        const right = rnd() < skill;
        const letter = right ? p.letter : wrong[k];
        const pts = right ? [30, 15, 5][k] : 0;
        await db.query(`insert into attempts (user_id, problem_id, letter, correct, points, created_at) values ($1, $2, $3, $4, $5, $6)`,
          [id, p.id, letter, right, pts, new Date(Math.min(t, Date.now() - 60e3)).toISOString()]);
        if (right) break;
      }
    }
  }
}
