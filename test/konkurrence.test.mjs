// Tester Konkurrence-delen af supabase/schema.sql (hold, fælles forsøg, scoreboard med frys) i PGlite.
// Kør fra GM/platform/traeningsgym/test:  node konkurrence.test.mjs
// Bruger test/konkurrence_stub.sql; findes supabase/seed_konkurrence.sql, tjekkes den til sidst også.
import { PGlite } from '@electric-sql/pglite';
import { existsSync, readFileSync } from 'node:fs';
import assert from 'node:assert/strict';

const read = (p) => readFileSync(new URL(p, import.meta.url), 'utf8');
const db = new PGlite();
await db.exec(read('./auth_shim.sql'));
await db.exec(read('../supabase/schema.sql'));
await db.exec(read('../supabase/schema.sql')); // kan køres igen
await db.exec(read('./konkurrence_stub.sql'));
await db.exec(read('./konkurrence_stub.sql'));

let passed = 0;
const ok = (name) => { passed++; console.log('  ✓', name); };

const users = {};
const mail = (name) => (name === 'admin' ? 'mathiasbuhlgilje@gmail.com' : `${name}@example.dk`);
for (const name of ['a1', 'a2', 'a3', 'b1', 'c1', 'd1', 'e1', 'admin', 'noname']) {
  users[name] = (await db.query(`insert into auth.users (email) values ($1) returning id`, [mail(name)])).rows[0].id;
}
async function as(user, sql, params = []) {
  return db.transaction(async (tx) => {
    const claims = user ? { sub: users[user], email: mail(user), role: 'authenticated' } : {};
    await tx.query(`select set_config('request.jwt.claims', $1, true)`, [JSON.stringify(claims)]);
    await tx.exec(`set local role ${user ? 'authenticated' : 'anon'}`);
    return (await tx.query(sql, params)).rows;
  });
}
const one = async (u, sql, params = []) => (await as(u, sql, params))[0].r;
const fails = (u, sql, params, pattern) => assert.rejects(() => as(u, sql, params), pattern);
const submit = (u, pid, letter) => one(u, `select contest_submit($1, $2) as r`, [pid, letter]);
const board = (u) => one(u, `select team_scoreboard(1) as r`);
const setTimes = (opens, closes) => db.exec(`update contests set opens_at = now() + interval '${opens}', closes_at = now() + interval '${closes}' where id = 1`);

const answer = Object.fromEntries((await db.query(`select problem_id, letter from contest_answers`)).rows.map((r) => [r.problem_id, r.letter]));
const wrong = (pid, i = 0) => 'ABCDE'.split('').filter((l) => l !== answer[pid])[i];
const [P1, P2, P3, P4] = ['stub/1', 'stub/2', 'stub/3', 'stub/4'];

for (const u of Object.keys(users).filter((u) => u !== 'noname')) {
  await as(u, `insert into profiles (user_id, display_name) values (auth.uid(), $1)`, [`Navn ${u}`]);
}

console.log('seed og adgang');
let c = (await db.query(`select * from contests`)).rows[0];
assert.equal(c.freeze_minutes, 10);
assert.equal(c.revealed, false);
assert.equal((await db.query(`select count(*)::int n from contest_problems`)).rows[0].n, 4);
ok('stub-seed kan køres to gange; freeze_minutes = 10, revealed = false');
await fails('a1', `select * from contest_answers`, [], /permission denied/);
await fails('a1', `select * from team_attempts`, [], /permission denied/);
await fails('a1', `select * from team_members`, [], /permission denied/);
await fails('a1', `select * from teams`, [], /permission denied/);
await fails(null, `select * from contest_problems`, [], /permission denied/);
await fails(null, `select contest_submit('x', 'A')`, [], /permission denied/);
await fails('a1', `insert into team_attempts (team_id, problem_id, letter, correct, points) values (1, $1, 'A', true, 30)`, [P1], /permission denied/);
ok('svar, hold og forsøg kan ikke læses eller skrives direkte');

console.log('før start');
await setTimes('2 hours', '3 hours');
assert.equal((await as('a1', `select * from contest_problems`)).length, 0);
assert.equal((await as('a1', `select * from contests`)).length, 1);
ok('opgaverne er skjult før opens_at, konkurrencen kan ses');
await fails('noname', `select create_team(1, 'Hold')`, [], /Vælg et navn/);
await fails('a1', `select create_team(1, ' x ')`, [], /2–30 tegn/);
const A = (await one('a1', `select create_team(1, '  Pi-raterne  ') as r`)).id;
assert.equal((await one('a1', `select my_team(1) as r`)).name, 'Pi-raterne');
await fails('b1', `select create_team(1, 'pi-RATERNE')`, [], /allerede et hold med det navn/);
ok('hold kan oprettes før start; navne er unikke uden hensyn til store/små bogstaver');
await one('a2', `select join_team($1) as r`, [A]);
await one('a3', `select join_team($1) as r`, [A]);
const B = (await one('b1', `select create_team(1, 'Vinkeljægerne') as r`)).id;
const C = (await one('c1', `select create_team(1, 'Primtallene') as r`)).id;
const D = (await one('d1', `select create_team(1, 'Euler') as r`)).id;
const teams = await one('e1', `select contest_teams(1) as r`);
assert.deepEqual(teams.map((t) => [t.name, t.members.length, t.mine]),
  [['Euler', 1, false], ['Pi-raterne', 3, false], ['Primtallene', 1, false], ['Vinkeljægerne', 1, false]]);
assert.ok(!JSON.stringify(teams).includes('example.dk'));
ok('alle kan se holdene og medlemmernes navne (ingen e-mails)');
await fails('a1', `select contest_submit($1, 'A')`, [P1], /Ukendt opgave/);
ok('kan ikke svare før start');

console.log('under konkurrencen');
await setTimes('-1 minute', '59 minutes');
assert.equal((await as('a1', `select * from contest_problems`)).length, 4);
ok('opgaverne kan ses efter opens_at');
await fails('e1', `select contest_submit($1, 'A')`, [P1], /Vælg et hold/);
ok('kan ikke svare uden hold');
let r = await submit('a1', P1, wrong(P1, 0));
assert.deepEqual(r, { correct: false, points: 0, wrong_left: 2 });
await fails('a2', `select contest_submit($1, $2)`, [P1, wrong(P1, 0)], /Holdet har allerede prøvet/);
r = await submit('a2', P1, answer[P1].toLowerCase());
assert.deepEqual(r, { correct: true, points: 15, wrong_left: 2 });
await fails('a3', `select contest_submit($1, $2)`, [P1, answer[P1]], /allerede løst/);
let mt = await one('a3', `select my_team(1) as r`);
assert.deepEqual(mt.attempts.map((a) => [a.letter, a.correct, a.points, a.by]),
  [[wrong(P1, 0), false, 0, 'Navn a1'], [answer[P1], true, 15, 'Navn a2']]);
assert.deepEqual(mt.members.map((m) => [m.name, m.me]), [['Navn a1', false], ['Navn a2', false], ['Navn a3', true]]);
ok('et svar fra ét medlem gælder for hele holdet (fælles forsøg, alle ser hvem der svarede)');
for (let i = 0; i < 3; i++) r = await submit('a3', P2, wrong(P2, i));
assert.deepEqual(r, { correct: false, points: 0, wrong_left: 0 });
await fails('a1', `select contest_submit($1, $2)`, [P2, answer[P2]], /ikke flere forsøg/);
ok('holdet er låst efter 3 forkerte, uanset hvem der svarede');
r = await submit('b1', P1, answer[P1]);
assert.deepEqual(r, { correct: true, points: 30, wrong_left: 3 });
await submit('b1', P2, answer[P2]);              // B: 60
await submit('c1', P3, answer[P3]);              // C: 30
await submit('d1', P4, wrong(P4, 0));
await submit('d1', P4, wrong(P4, 1));
await submit('d1', P4, answer[P4]);              // D: 5
await submit('a1', P3, answer[P3]);              // A: 15 + 30 = 45
assert.equal((await one('b1', `select my_team(1) as r`)).attempts.length, 2);
ok('holdene ser kun deres egne forsøg');

let sb = await board('e1');
assert.equal(sb.participants, 4);
assert.equal(sb.frozen, false);
assert.deepEqual(sb.rows.map((x) => [x.name, x.points, x.rank, x.me]),
  [['Vinkeljægerne', 60, 1, false], ['Pi-raterne', 45, 2, false], ['Primtallene', 30, 3, false]]);
sb = await board('d1');
assert.deepEqual(sb.rows.map((x) => [x.name, x.pos, x.me]),
  [['Vinkeljægerne', 1, false], ['Pi-raterne', 2, false], ['Primtallene', 3, false], ['Euler', 4, true]]);
assert.equal(sb.rows[1].members, 3);
assert.deepEqual(sb.rows[1].series.map((s) => s.p), [15, 45]);
assert.ok(!JSON.stringify(sb).includes('example.dk'));
ok('alle ser top 3 hold (+ eget hold) med kumuleret graf');

console.log('skift hold');
await one('a3', `select join_team($1) as r`, [C]);
assert.equal((await one('a3', `select my_team(1) as r`)).name, 'Primtallene');
sb = await board('a3');
assert.equal(sb.rows.find((x) => x.name === 'Pi-raterne').points, 45);
assert.equal(sb.rows.find((x) => x.name === 'Primtallene').points, 30);
assert.equal((await one('a3', `select my_team(1) as r`)).attempts.length, 1);
ok('ved skift bliver pointene på det gamle hold');
const tmp = (await one('e1', `select create_team(1, 'Midlertidigt') as r`)).id;
await one('e1', `select join_team($1) as r`, [D]);
assert.equal((await db.query(`select count(*)::int n from teams where id = $1`, [tmp])).rows[0].n, 0);
ok('et tomt hold uden forsøg slettes, når man forlader det');

console.log('administratorer');
const AD = (await one('admin', `select create_team(1, 'Lærerne') as r`)).id;
await submit('admin', P1, answer[P1]);
await submit('admin', P2, answer[P2]);
await submit('admin', P3, answer[P3]);
sb = await board('admin');
assert.equal(sb.participants, 4);
assert.ok(!sb.rows.some((x) => x.name === 'Lærerne'));
ok('hold kun af administratorer er ikke med på scoreboardet');
await fails('a1', `select admin_contest(1)`, [], /Kun for administratorer/);
await fails('a1', `select reveal_contest(1, true)`, [], /Kun for administratorer/);
const ad = await one('admin', `select admin_contest(1) as r`);
assert.equal(ad.problems.length, 4);
assert.equal(ad.problems[0].answer, answer[P1]);
const pi = ad.teams.find((t) => t.name === 'Pi-raterne');
assert.equal(pi.points, 45);
assert.deepEqual(pi.cells[P1], { letters: wrong(P1, 0) + answer[P1], points: 15, solved: true });
assert.deepEqual(pi.members.map((m) => m.email), ['a1@example.dk', 'a2@example.dk']);
assert.ok(ad.unassigned.length === 0);
assert.ok(ad.teams.some((t) => t.id === AD));
ok('admin ser alle hold × opgaver med svar og e-mails');

console.log('frys og slut');
await setTimes('-55 minutes', '5 minutes');
sb = await board('a1');
assert.equal(sb.frozen, true);
assert.equal(sb.hidden, true);
assert.deepEqual(sb.rows, []);
sb = await board('admin');
assert.equal(sb.frozen, true);
assert.equal(sb.hidden, false);
assert.equal(sb.rows.length, 3);
ok('de sidste 10 minutter er scoreboardet skjult for elever, men ikke for admin');
r = await submit('c1', P1, answer[P1]);
assert.equal(r.points, 30);
ok('der kan stadig svares i de sidste 10 minutter');
await setTimes('-61 minutes', '-1 minute');
await fails('c1', `select contest_submit($1, $2)`, [P2, answer[P2]], /Konkurrencen er slut/);
await fails('e1', `select create_team(1, 'For sent')`, [], /Konkurrencen er slut/);
await fails('e1', `select join_team($1)`, [A], /Konkurrencen er slut/);
assert.equal((await as('a1', `select * from contest_problems`)).length, 4);
ok('efter closes_at kan der ikke svares eller skiftes hold, men opgaverne kan stadig ses');
assert.deepEqual((await board('a1')).rows, []);
await one('admin', `select reveal_contest(1, true) as r`);
sb = await board('a1');
assert.equal(sb.frozen, false);
assert.equal(sb.hidden, false);
assert.deepEqual(sb.rows.map((x) => [x.name, x.points]), [['Vinkeljægerne', 60], ['Primtallene', 60], ['Pi-raterne', 45]]);
ok('efter reveal_contest(true) kan alle se resultatet');
await one('admin', `select reveal_contest(1, false) as r`);
assert.deepEqual((await board('a1')).rows, []);
await db.exec(read('./konkurrence_stub.sql'));
c = (await db.query(`select * from contests`)).rows[0];
assert.equal(c.revealed, false);
await one('admin', `select reveal_contest(1, true) as r`);
await db.exec(read('./konkurrence_stub.sql'));
assert.equal((await db.query(`select revealed from contests`)).rows[0].revealed, true);
ok('kan skjules igen, og en ny seed overskriver ikke revealed');

const real = new URL('../supabase/seed_konkurrence.sql', import.meta.url);
if (existsSync(real)) {
  console.log('seed_konkurrence.sql');
  const db2 = new PGlite();
  await db2.exec(read('./auth_shim.sql'));
  await db2.exec(read('../supabase/schema.sql'));
  await db2.exec(read('./konkurrence_stub.sql'));
  await db2.exec(readFileSync(real, 'utf8'));
  await db2.exec(readFileSync(real, 'utf8'));
  const n = (await db2.query(`select count(*)::int n, min(nr) lo, max(nr) hi from contest_problems`)).rows[0];
  const a = (await db2.query(`select count(*)::int n from contest_answers`)).rows[0].n;
  assert.equal(n.lo, 1);
  assert.equal(n.hi, n.n);
  assert.equal(a, n.n);
  ok(`den rigtige seed: ${n.n} opgaver nr. 1–${n.hi} med svar, erstatter stub-opgaverne, kan køres igen`);
}

console.log(`\n${passed} tests bestået`);
