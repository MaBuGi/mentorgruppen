// Kun til lokal afprøvning (`npm run dev:mock`): den rigtige schema.sql + seed.sql kører i PGlite (Postgres i
// browseren) bag en efterligning af Supabase-auth. Login: en vilkårlig e-mail og koden 123456, eller en adgangskode,
// når den er valgt (gemt i localStorage).
// Kommer aldrig med i `npm run build`, fordi makeApi kun importerer filen, når VITE_MOCK=1.
import { PGlite } from '@electric-sql/pglite';
import shim from '../../test/auth_shim.sql?raw';
import schema from '../../supabase/schema.sql?raw';
import seed from '../../supabase/seed.sql?raw';
import konkStub from '../../test/konkurrence_stub.sql?raw';
import r2Stub from '../../test/runde2_stub.sql?raw';
import kStub from '../../test/koncepter_stub.sql?raw';
import { r2Slug, type Api, type Gruppe, type KVideo, type Lektie, type ApplyResult, type LatexMeta, type LatexQueue, type User, type UdbakkeStatus } from './api';

// Konkurrencen: supabase/seed_konkurrence.sql, hvis den findes (gitignored), ellers en lille stub fra test/.
const konkReal = import.meta.glob('../../supabase/seed_konkurrence.sql', { query: '?raw', import: 'default', eager: true }) as Record<string, string>;
const konkSeed = Object.values(konkReal)[0] ?? konkStub;
// Runde 2: supabase/seed_runde2.sql, hvis den findes (gitignored), ellers stubben.
const r2Real = import.meta.glob('../../supabase/seed_runde2.sql', { query: '?raw', import: 'default', eager: true }) as Record<string, string>;
const r2Seed = Object.values(r2Real)[0] ?? r2Stub;
// Koncepterne (træet): supabase/seed_koncepter.sql, hvis den findes (gitignored), ellers stubben.
const kReal = import.meta.glob('../../supabase/seed_koncepter.sql', { query: '?raw', import: 'default', eager: true }) as Record<string, string>;
const kSeed = Object.values(kReal)[0] ?? kStub;
const R2_KEY = 'traeningsgym-mock-r2';

const KEY = 'traeningsgym-mock-user';
const PW_KEY = 'traeningsgym-mock-passwords';
const KONK_KEY = 'traeningsgym-mock-konk';
const DEMO = ['Asger', 'Freja', 'Malthe', 'Ida', 'Viktor', 'Clara', 'Oskar', 'Alma'];

export async function mockApi(): Promise<Api> {
  const db = new PGlite('idb://traeningsgym-mock');
  (globalThis as { __mockDb?: unknown }).__mockDb = db; // kun til fejlsøgning i mock-tilstanden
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
    await db.exec(shim);
    await db.exec(schema);
    await db.exec(`delete from teams`);
    await db.exec(konkSeed);
    await db.exec(`update contests set opens_at = now() - interval '20 minutes', closes_at = now() + interval '40 minutes', revealed = false`);
    await demoTeams(db);
    localStorage.setItem(KONK_KEY, konkHash);
  }

  // Runde 2 (også i en mock-database fra før Runde 2 fandtes): Storage-efterligningen, opgaverne og et par demo-
  // indsendelser med tegnede billeder. Billederne ligger som data-URL'er i mock_blobs (kun i mocken).
  const r2Hash = String(hash(shim + schema + r2Seed + kSeed));
  if (localStorage.getItem(R2_KEY) !== r2Hash) {
    await db.exec(shim);
    await db.exec(schema);
    await db.exec(`create table if not exists public.mock_blobs (name text primary key, data text not null)`);
    await db.exec(r2Seed);
    await db.exec(kSeed);
    await db.exec(`update r2_problems set opens_at = least(opens_at, now() - interval '1 hour')`);
    if (!(await db.query(`select 1 from r2_submissions limit 1`)).rows.length) await demoR2(db);
    if (!(await db.query(`select 1 from applications limit 1`)).rows.length) await demoApplications(db);
    await db.exec(`update applications set goal = (array['Løse opgave 1-2', 'Løse opgave 3', 'Løse opgave 4-5'])[1 + id % 3] where goal is null and email like '%@example.dk'`);
    await demoAssistant(db);
    if (!(await db.query(`select 1 from tider limit 1`)).rows.length) await demoTider(db);
    if (!(await db.query(`select 1 from grupper limit 1`)).rows.length) await demoGruppe(db);
    if (!(await db.query(`select 1 from lektier limit 1`)).rows.length) {
      await db.exec(`insert into lektier (gruppe_id, koncepter, besked, moede)
        select id, '{delelighed,store-systemer}', 'Lav de grønne opgaver først, og send mindst ét bevis ind.', '2' from grupper where navn = 'Gruppe 1' limit 1`);
    }
    if (!(await db.query(`select 1 from r2_opened o join r2_problems p on p.id = o.problem_id where p.concept like 'rtest-%' limit 1`)).rows.length) await demoRtest(db);
    localStorage.setItem(R2_KEY, r2Hash);
  }

  // Runde 2-videoerne: vite.config.ts serverer ../media/runde2 som ./r2-media/ (kun i dev:mock). Filerne lægges ind i
  // storage.objects (bucket 'r2_media'), så adgangen styres af den rigtige RLS-policy fra schema.sql.
  try {
    const list: string[] = await (await fetch('./r2-media/index.json')).json();
    await db.query(`delete from storage.objects where bucket_id = 'r2_media' and not (name = any($1))`, [list]);
    for (const name of list) {
      await db.query(`insert into storage.objects (bucket_id, name, metadata) values ('r2_media', $1, '{"mimetype": "video/mp4"}')
                      on conflict (bucket_id, name) do nothing`, [name]);
    }
  } catch { /* ingen videoer renderet endnu */ }

  (window as unknown as { mockDb: PGlite }).mockDb = db; // til fejlsøgning i konsollen
  const passwords: Record<string, string> = JSON.parse(localStorage.getItem(PW_KEY) ?? '{}');
  let user: User | null = JSON.parse(localStorage.getItem(KEY) ?? 'null');
  if (user) user.hasPassword = user.email in passwords;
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
  async function signIn(email: string) {
    const e = email.trim().toLowerCase();
    await db.query(`insert into auth.users (email) values ($1) on conflict (email) do nothing`, [e]);
    await db.query(`update auth.users set last_sign_in_at = now() where email = $1`, [e]);
    const id = (await db.query<{ id: string }>(`select id from auth.users where email = $1`, [e])).rows[0].id;
    setUser({ id, email: e, hasPassword: e in passwords });
  }
  const kFiler = new Map<string, string>(); // Koncepter-videoerne som blob-links
  const sletKFiler = async (stier: string[]) => {
    await q(`delete from storage.objects where bucket_id = 'koncept_video' and name = any($1)`, [stier]);
    await db.query(`delete from mock_blobs where name = any($1)`, [stier.map((x) => `koncept_video/${x}`)]);
  };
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
      await signIn(email);
    },
    async signInWithPassword(email, password) {
      if (!password || passwords[email.trim().toLowerCase()] !== password) throw new Error('Invalid login credentials');
      await signIn(email);
    },
    async setPassword(password) {
      if (!user) throw new Error('Ikke logget ind');
      if (password.length < 6) throw new Error('Password should be at least 6 characters.');
      passwords[user.email] = password;
      localStorage.setItem(PW_KEY, JSON.stringify(passwords));
      setUser({ ...user, hasPassword: true });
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
    myStaff: () => one(`select my_staff() as r`),
    adminStaff: () => one(`select admin_staff() as r`),
    async adminSetStaff(email, role, topics, notify) { await q(`select admin_set_staff($1, $2, $3, $4)`, [email, role, topics, notify]); },
    async adminRemoveStaff(email) { await q(`select admin_remove_staff($1)`, [email]); },
    isAlpha: () => one(`select is_alpha() as r`),
    adminAlpha: () => one(`select admin_alpha() as r`),
    async adminSetAlpha(email, on) { await q(`select admin_set_alpha($1, $2)`, [email, on]); },
    async staffSetNotify(notify) { await q(`select staff_set_notify($1)`, [notify]); },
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
    r2Problems: () => q(`select * from r2_problems order by topic, nr`),
    // Tiderne som tekst, som fra Supabase (PGlite giver Date-objekter).
    r2Mine: async () => JSON.parse(JSON.stringify(await q(`select * from r2_submissions order by created_at`))),
    async r2Submit(problem, images, note, tex) {
      const paths: string[] = [];
      try {
        for (const img of images) {
          const path = `${user!.id}/${crypto.randomUUID()}.jpg`;
          await q(`insert into storage.objects (bucket_id, name, owner_id, metadata) values ('runde2', $1, auth.uid()::text, $2)`,
            [path, JSON.stringify({ size: img.size, mimetype: img.type })]);
          await db.query(`insert into mock_blobs (name, data) values ($1, $2)`, [path, await dataUrl(img)]);
          paths.push(path);
        }
        await q(`select r2_submit($1, $2, $3, $4)`, [problem, paths, note, tex ?? null]);
      } catch (e) {
        await removeFiles(paths);
        throw e;
      }
    },
    async r2Withdraw(id) { await removeFiles(await one<string[]>(`select r2_withdraw($1) as r`, [id])); },
    async r2Seen(problem) { await q(`select r2_seen($1)`, [problem]); },
    async imageUrls(paths) {
      const visible = (await q<{ name: string }>(`select name from storage.objects where bucket_id = 'runde2' and name = any($1)`, [paths])).map((r) => r.name);
      const rows = (await db.query<{ name: string; data: string }>(`select name, data from mock_blobs where name = any($1)`, [visible])).rows;
      return Object.fromEntries(rows.map((r) => [r.name, r.data]));
    },
    r2Hint: (problem) => one(`select r2_hint($1) as r`, [problem]),
    async r2Video(problem, kind) {
      const name = `${r2Slug(problem)}/${kind}.mp4`;
      const ok = (await q<{ name: string }>(`select name from storage.objects where bucket_id = 'r2_media' and name = $1`, [name])).length;
      return ok ? `./r2-media/${name}` : null;
    },
    async kVideo(path) {
      const ok = await one<boolean>(`select r2_media_allowed($1) and exists (select 1 from storage.objects where bucket_id = 'r2_media' and name = $1) as r`, [path]);
      return ok ? `./r2-media/${path}` : null;
    },
    kVideoer: async () => (await q<{ r: KVideo }>(`select to_json(v) as r from k_videoer v`)).map((x) => x.r),
    async kVideoFil(sti) {
      const hit = kFiler.get(sti);
      if (hit) return hit;
      if (!(await q(`select 1 from storage.objects where bucket_id = 'koncept_video' and name = $1`, [sti])).length) return null;
      const d = (await db.query<{ data: string }>(`select data from mock_blobs where name = $1`, [`koncept_video/${sti}`])).rows[0]?.data;
      if (!d) return null;
      const url = URL.createObjectURL(await (await fetch(d)).blob());
      kFiler.set(sti, url);
      return url;
    },
    kVideoKommentarer: (video) => one(`select kvideo_kommentarer($1) as r`, [video]),
    async kVideoKommenter(video, tekst, anonym) { await q(`select kvideo_kommenter($1, $2, $3)`, [video, tekst, anonym]); },
    async kVideoKommentarSlet(id) { await q(`select kvideo_kommentar_slet($1)`, [id]); },
    async kVideoVisning(video, dele) { await q(`select kvideo_visning($1, $2)`, [video, dele]); },
    adminKVideoVisninger: () => one(`select admin_kvideo_visninger() as r`),
    async adminKVideoUpload(sti, fil) {
      await q(`insert into storage.objects (bucket_id, name, owner_id, metadata) values ('koncept_video', $1, auth.uid()::text, $2)`,
        [sti, JSON.stringify({ size: fil.size, mimetype: fil.type })]);
      await db.query(`insert into mock_blobs (name, data) values ($1, $2)`, [`koncept_video/${sti}`, await dataUrl(fil)]);
    },
    adminKVideoGem: (id, v) => one(`select admin_kvideo_gem($1, $2::jsonb) as r`, [id, JSON.stringify(v)]),
    adminKVideoSletFiler: sletKFiler,
    async adminKVideoSlet(id) { await sletKFiler(await one<string[]>(`select admin_kvideo_slet($1) as r`, [id])); },
    mitMaal: () => one(`select mit_maal() as r`),
    adminKoncepter: () => one(`select admin_koncepter() as r`),
    kStatus: () => one(`select koncept_status() as r`),
    async kOpen(problem) { await q(`select r2_open($1)`, [problem]); },
    kCheck: (problem, svar, vaerdier) => one(`select r2_check($1, $2, $3::jsonb) as r`, [problem, svar, vaerdier === undefined ? null : JSON.stringify(vaerdier)]),
    kLoesning: (problem) => one(`select r2_loesning($1) as r`, [problem]),
    adminR2: () => one(`select admin_r2() as r`),
    adminR2Storage: () => one(`select admin_r2_storage() as r`),
    async adminR2Feedback(id, verdict, feedback) { await q(`select admin_r2_feedback($1, $2, $3)`, [id, verdict, feedback]); },
    async adminR2Delete(id) { await removeFiles(await one<string[]>(`select admin_r2_delete($1) as r`, [id])); },
    // Mocken har ingen worker: den sætter i kø og "transskriberer" selv efter et par sekunder (eksempeltekst).
    async adminR2Latex(id, images) {
      const queue = await one<LatexQueue>(`select admin_r2_request_latex($1, $2) as r`, [id, images.map((p) => `https://mock/${p}`)]);
      setTimeout(async () => {
        const pages = images.length;
        const latex = images.map((_, i) => `% --- side ${i + 1} ---\n` + (i === 0
          ? `\\textbf{Løsning.} Antag at $a,b>0$. Så gælder\n\\[\n\\begin{aligned}\n(a-b)^2 &\\ge 0 \\\\\na^2+b^2 &\\ge 2ab,\n\\end{aligned}\n\\]\nså følger det at $\\frac{a}{b}+\\frac{b}{a}\\ge 2$.`
          : `Lighed gælder netop når $a=b$. \\textbf{[ulæseligt]} Dermed er påstanden vist. $\\square$`)).join('\n\n');
        const meta: LatexMeta = { model: 'mock (Claude Code)', pages, input_tokens: 3300 * pages, output_tokens: 700 * pages, cost_usd: 0 };
        await q(`select admin_r2_save_latex($1, $2, $3)`, [id, latex, meta]);
        await db.query(`delete from r2_latex_queue where submission_id = $1`, [id]); // som workeren (uden RLS)
      }, 2500);
      return queue;
    },
    async adminR2SaveLatex(id, latex) { await q(`select admin_r2_save_latex($1, $2, null)`, [id, latex]); },
    adminR2AiUsage: () => one(`select admin_r2_ai_usage() as r`),
    applyInfo: () => one(`select apply_info() as r`),
    async apply(f) {
      const r = await one<ApplyResult>(`select apply($1, $2, $3, $4, $5, $6) as r`, [f.name, f.email, f.school, f.grade, f.parent_email, f.goal]);
      if (r.mail) fakeMail();
      return r;
    },
    adminApply: () => one(`select admin_applications() as r`),
    mineTider: () => one(`select mine_tider() as r`),
    gemTider: (dage, b) => one(`select gem_tider($1::jsonb, $2) as r`, [JSON.stringify(dage), b]),
    minGruppe: () => one(`select min_gruppe() as r`),
    adminTider: () => one(`select admin_tider() as r`),
    adminGrupper: async () => ((await one<Gruppe[]>(`select admin_grupper() as r`)) ?? [])
      .map((g) => ({ ...g, id: Number(g.id), medlemmer: g.medlemmer.map(Number) })),
    adminGruppeNy: async (navn) => Number(await one(`select admin_gruppe_ny($1) as r`, [navn])),
    async adminGruppeGem(g) { await q(`select admin_gruppe_gem($1, $2, $3::jsonb, $4)`, [g.id, g.navn, JSON.stringify(g.moeder), g.note ?? '']); },
    async adminGruppeSlet(id) { await q(`select admin_gruppe_slet($1)`, [id]); },
    adminLektier: async () => ((await one<Lektie[]>(`select admin_lektier() as r`)) ?? []).map((l) => ({ ...l, gruppe_id: Number(l.gruppe_id) })),
    async adminLektieGem(l, ny) { await q(`select admin_lektie_gem($1, $2::text[], $3, $4, $5)`, [l.gruppe_id, l.koncepter, l.besked, l.moede, ny]); },
    async adminLektieFjern(g) { await q(`select admin_lektie_fjern($1)`, [g]); },
    adminNotifikationer: () => one(`select admin_notifikationer() as r`),
    async adminBeskedSend(b, til) { await q(`select admin_besked_send($1, $2, $3, $4::bigint[])`, [b.titel, b.tekst, b.link, til]); },
    async adminBeskedSlet(id) { await q(`select admin_besked_slet($1)`, [id]); },
    notifikationer: () => one(`select mine_notifikationer() as r`),
    async notifSet(f) { await q(`select notif_set($1)`, [f]); },
    adminRtest: () => one(`select admin_rtest() as r`),
    // Mails i udbakken "sendes" efter tre sekunder (Apps Script findes ikke i testtilstand).
    async adminUdbakkeSend(slags, mails, kopi) {
      const n = Number(await one(`select admin_udbakke_send($1, $2::jsonb, $3) as r`, [slags, JSON.stringify(mails), kopi]));
      setTimeout(() => void db.query(`update mail_udbakke set sendt_at = now() where sendt_at is null`), 3000);
      return n;
    },
    adminUdbakke: async (slags) => ((await one<UdbakkeStatus[]>(`select admin_udbakke($1) as r`, [slags])) ?? [])
      .map((u) => ({ ...u, id: Number(u.id), application_id: u.application_id === null ? null : Number(u.application_id) })),
    async adminGruppeFlyt(a, g) { await q(`select admin_gruppe_flyt($1, $2)`, [a, g]); },
    async adminApplySettings(st) {
      await q(`select admin_apply_settings($1, $2, $3, $4)`, [st.open, st.deadline, st.intro, st.auto_accept]);
    },
    async adminSendAcceptance(ids) {
      const n = await one<number>(`select admin_send_acceptance($1) as r`, [ids]);
      if (n) fakeMail();
      return n;
    },
    async adminApplicationDelete(id) { await q(`select admin_application_delete($1)`, [id]); },
  };

  // Som Apps Script (mail/optagelsesmail.gs): henter køen med mail_token og melder "sendt" tilbage, efter 2 sekunder.
  // Der sendes selvfølgelig ingen mail; se dem i konsollen.
  function fakeMail() {
    setTimeout(async () => {
      const token = (await db.query<{ t: string }>(`select mail_token as t from apply_settings`)).rows[0].t;
      const queue = (await db.query<{ r: { id: number; email: string; parent_email: string }[] }>(`select mail_queue($1) as r`, [token])).rows[0].r;
      for (const m of queue) {
        console.info(`[mock] Optagelsesmail til ${m.email} (cc ${m.parent_email})`);
        await db.query(`select mail_done($1, $2, null)`, [token, m.id]);
      }
    }, 2000);
  }

  // Som Storage-API'et: sletningen går gennem RLS (som den indloggede bruger).
  async function removeFiles(paths: string[] | undefined) {
    if (!paths?.length) return;
    const gone = (await q<{ name: string }>(`delete from storage.objects where bucket_id = 'runde2' and name = any($1) returning name`, [paths])).map((r) => r.name);
    await db.query(`delete from mock_blobs where name = any($1)`, [gone]);
  }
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

// Fem opdigtede ansøgninger til Runde 2-træningen; to har fået optagelsesmailen. Fristen er om en uge.
async function demoApplications(db: PGlite) {
  const rows: [string, string, string, boolean, string][] = [
    ['Asger Holm', 'Aarhus Katedralskole', '2. g', true, 'Løse opgave 4-5'], ['Freja Lund', 'Odense Katedralskole', '1. g', true, 'Løse opgave 3'],
    ['Malthe Berg', 'Nørre Gymnasium', '3. g', false, 'Løse opgave 3'], ['Ida Krogh', 'Viborg Katedralskole', '9. klasse', false, 'Løse opgave 1-2'],
    ['Viktor Dahl', 'Rysensteen Gymnasium', '2. g', false, 'Løse opgave 1-2'],
    ['Sofie Bach', 'Aalborg Katedralskole', '1. g', false, 'Løse opgave 3'], ['Noah Riis', 'Herlufsholm', '2. g', false, 'Løse opgave 4-5'],
    ['Emma Vinther', 'Roskilde Katedralskole', '9. klasse', false, 'Løse opgave 1-2'], ['Oscar Kjær', 'Ribe Katedralskole', '3. g', false, 'Løse opgave 4-5'],
  ];
  for (const [i, [name, school, grade, sent, goal]] of rows.entries()) {
    const first = name.split(' ')[0].toLowerCase();
    const t = new Date(Date.now() - (5 - i) * 9 * 3600e3).toISOString();
    await db.query(`insert into applications (name, email, school, grade, parent_email, goal, created_at, mail_requested_at, mail_sent_at)
                    values ($1, $2, $3, $4, $5, $6, $7, $8, $8)`,
      [name, `${first}@example.dk`, school, grade, `forælder.${first}@example.dk`, goal, t, sent ? t : null]);
  }
}

// Fire af demo-ansøgerne har markeret tider i juleferien (Viktor har ikke svaret endnu).
// En demogruppe (Asger, Freja, Malthe) med to af de tre mødetider valgt, så Mine tider kan vise "Din gruppe".
async function demoGruppe(db: PGlite) {
  const id = (await db.query<{ id: number }>(`insert into grupper (navn, moeder) values ('Gruppe 1', $1::jsonb) returning id`,
    [JSON.stringify({ 1: '2026-12-21T19:00', 2: '2026-12-27T10:00' })])).rows[0].id;
  await db.query(`insert into gruppe_medlemmer (application_id, gruppe_id)
    select a.id, $1 from applications a where split_part(a.email, '@', 1) in ('asger', 'freja', 'malthe')`, [id]);
}

// Regneteknik-testen (Admin → Regneteknik-test): fire demoelever har afleveret, Ida også 2. forsøg og to øvesæt.
async function demoRtest(db: PGlite) {
  const saet: [string, string, number][] = [['asger', 'rtest-test', 0.9], ['freja', 'rtest-test', 0.7], ['malthe', 'rtest-test', 0.8],
    ['ida', 'rtest-test', 0.5], ['ida', 'rtest-test-2', 0.75], ['ida', 'rtest-oeve-1', 0.6], ['ida', 'rtest-oeve-2', 0.6]];
  for (const [navn, concept, p] of saet) {
    await db.query(`insert into auth.users (email) values ($1) on conflict (email) do nothing`, [`${navn}@example.dk`]);
    await db.query(`
      with u as (select id from auth.users where email = $1), ps as (select id, nr from r2_problems where concept = $2),
      svar as (insert into r2_attempts (user_id, problem_id, svar, rigtig)
               select u.id, ps.id, case when r < $3 then 'rigtigt' else 'forkert' end, r < $3
                 from u, ps, lateral (select ((ps.nr * 7919 + length($1) * 104729) % 100) / 100.0 as r) x
                where (ps.nr * 31 + length($1)) % 9 <> 0 returning 1)
      insert into r2_opened (user_id, problem_id) select u.id, ps.id from u, ps, (select count(*) from svar) c on conflict do nothing`,
      [`${navn}@example.dk`, concept, p]);
  }
}

async function demoTider(db: PGlite) {
  const h = (t: number) => t * 60;
  const svar: Record<string, object> = {
    asger: { '2026-12-24': { hele: true }, '2026-12-25': { hele: true }, '2026-12-22': { tider: [{ fra: h(9), til: h(15), note: 'Arbejde' }] },
      '2026-12-29': { tider: [{ fra: h(17), til: h(22) }] }, '2026-12-31': { hele: true } },
    freja: { '2026-12-24': { hele: true }, '2026-12-26': { hele: true }, '2026-12-27': { hele: true }, '2026-12-28': { hele: true },
      '2026-12-22': { tider: [{ fra: h(8), til: h(12) }] }, '2026-12-30': { tider: [{ fra: h(13), til: h(18), note: 'Håndbold' }] } },
    malthe: { '2026-12-24': { hele: true }, '2026-12-23': { tider: [{ fra: h(14), til: h(22), note: 'Lillejuleaften hos mormor' }] },
      '2026-12-30': { tider: [{ fra: h(8), til: h(11) }] }, '2027-01-01': { hele: true } },
    ida: { '2026-12-21': { tider: [{ fra: h(8), til: h(16) }] }, '2026-12-24': { hele: true }, '2026-12-25': { hele: true },
      '2026-12-31': { tider: [{ fra: h(15), til: h(22) }] }, '2027-01-01': { hele: true } },
    sofie: { '2026-12-20': { hele: true }, '2026-12-21': { tider: [{ fra: h(17), til: h(22), note: 'Juleafslutning' }] },
      '2026-12-26': { hele: true }, '2027-01-02': { tider: [{ fra: h(8), til: h(13) }] } },
    noah: { '2026-12-21': { tider: [{ fra: h(12), til: h(22) }] }, '2026-12-22': { tider: [{ fra: h(8), til: h(18), note: 'Arbejde' }] },
      '2026-12-27': { tider: [{ fra: h(8), til: h(14) }] }, '2027-01-01': { hele: true } },
    emma: { '2026-12-20': { tider: [{ fra: h(8), til: h(18) }] }, '2026-12-26': { tider: [{ fra: h(16), til: h(22) }] }, '2027-01-02': { hele: true } },
    oscar: { '2026-12-22': { hele: true }, '2026-12-27': { tider: [{ fra: h(10), til: h(16), note: 'Fodbold' }] } },
  };
  for (const [navn, dage] of Object.entries(svar)) {
    await db.query(`insert into auth.users (email) values ($1) on conflict (email) do nothing`, [`${navn}@example.dk`]);
    await db.query(`insert into tider (user_id, dage, updated_at) select id, $2::jsonb, now() - interval '3 hours'
                    from auth.users where email = $1 on conflict do nothing`, [`${navn}@example.dk`, JSON.stringify(dage)]);
  }
}

function dataUrl(b: Blob): Promise<string> {
  return new Promise((res, rej) => {
    const r = new FileReader();
    r.onload = () => res(r.result as string);
    r.onerror = () => rej(r.error);
    r.readAsDataURL(b);
  });
}

// En "håndskrevet" side på ternet papir, så admin-visningen har noget at vise i mocken.
function demoPage(lines: string[], seedN: number): string {
  const c = document.createElement('canvas');
  c.width = 900; c.height = 1200;
  const g = c.getContext('2d')!;
  g.fillStyle = '#fbfaf5'; g.fillRect(0, 0, c.width, c.height);
  g.strokeStyle = '#d6e2f0'; g.lineWidth = 1;
  for (let x = 0; x < c.width; x += 30) { g.beginPath(); g.moveTo(x, 0); g.lineTo(x, c.height); g.stroke(); }
  for (let y = 0; y < c.height; y += 30) { g.beginPath(); g.moveTo(0, y); g.lineTo(c.width, y); g.stroke(); }
  g.fillStyle = '#1d3a8a'; g.font = 'italic 30px "Comic Sans MS", "Segoe Print", cursive';
  lines.forEach((l, i) => { g.save(); g.translate(60, 110 + i * 75); g.rotate(((seedN * (i + 3)) % 7 - 3) / 400); g.fillText(l, 0, 0); g.restore(); });
  return c.toDataURL('image/jpeg', 0.8);
}

// En demo-assistent (log ind som assistent@example.dk), der retter algebra og kombinatorik.
async function demoAssistant(db: PGlite) {
  const id = (await db.query<{ id: string }>(
    `insert into auth.users (email, last_sign_in_at) values ('assistent@example.dk', now())
     on conflict (email) do update set email = excluded.email returning id`)).rows[0].id;
  await db.query(`insert into profiles (user_id, display_name) values ($1, 'Assistent Søren') on conflict do nothing`, [id]);
  await db.query(`insert into admins (email, role, topics) values ('assistent@example.dk', 'assistent', '{algebra,kombinatorik}')
                  on conflict do nothing`);
  // En demo-Alpha-tester (log ind som alpha@example.dk via #login): ser hele siden, men intet admin.
  await db.query(`insert into alpha (email) values ('alpha@example.dk') on conflict do nothing`);
}

// Tre demoelever har indsendt løsninger til de første opgaver; én af dem har fået feedback.
async function demoR2(db: PGlite) {
  const people = (await db.query<{ user_id: string }>(
    `select pr.user_id from profiles pr join auth.users au on au.id = pr.user_id where au.email like '%@example.dk' order by au.created_at limit 3`)).rows;
  const probs = (await db.query<{ id: string; source: string }>(`select id, source from r2_problems where nr = 1 and concept is null order by topic`)).rows;
  let k = 0;
  for (const [i, p] of people.entries()) {
    for (const pr of probs.slice(0, 2 + i)) {
      k++;
      const pages = 1 + (k % 2);
      const names: string[] = [];
      for (let s = 0; s < pages; s++) {
        const name = `${p.user_id}/${crypto.randomUUID()}.jpg`;
        const data = demoPage([`${pr.source}`, s ? 'Side 2: afslutning' : 'Løsning:', 'Antag at ...', 'Så følger det at ...', s ? 'Dermed er påstanden vist.  \u25a1' : '(fortsættes)'], k + s);
        await db.query(`insert into storage.objects (bucket_id, name, owner_id, metadata) values ('runde2', $1, $2, $3)`,
          [name, p.user_id, JSON.stringify({ size: Math.round(data.length * 0.75) })]);
        await db.query(`insert into mock_blobs (name, data) values ($1, $2)`, [name, data]);
        names.push(name);
      }
      const when = new Date(Date.now() - (30 - k) * 3600e3).toISOString();
      const reviewed = k === 1;
      await db.query(`insert into r2_submissions (user_id, problem_id, images, note, created_at, verdict, feedback, reviewed_by, reviewed_at)
                      values ($1, $2, $3, $4, $5, $6, $7, $8, $9)`,
        [p.user_id, pr.id, names, k % 3 === 0 ? 'Jeg er ikke sikker på sidste skridt.' : null, when,
         reviewed ? 'delvis' : null, reviewed ? 'Fin idé! Men du mangler at vise tilfældet $n$ lige.' : null,
         reviewed ? 'Mentor' : null, reviewed ? new Date(Date.now() - 3600e3).toISOString() : null]);
    }
  }
}
