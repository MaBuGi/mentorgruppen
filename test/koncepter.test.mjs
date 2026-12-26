// Tester koncept-opgaverne: talsvar (r2_check), status, åbning og hvornår løsningen låses op (r2_loesning, video).
// Kør fra GM/platform/mentorgruppen/test:  node koncepter.test.mjs
import { PGlite } from '@electric-sql/pglite';
import { readFileSync } from 'node:fs';
import assert from 'node:assert/strict';

const read = (p) => readFileSync(new URL(p, import.meta.url), 'utf8');
const db = new PGlite();
await db.exec(read('./auth_shim.sql'));
await db.exec(read('../supabase/schema.sql'));
await db.exec(read('../supabase/schema.sql')); // kan køres igen
await db.exec(read('./runde2_stub.sql'));
await db.exec(read('./koncepter_stub.sql'));

let passed = 0;
const ok = (name) => { passed++; console.log('  ✓', name); };
const users = {};
const mail = (name) => (name === 'admin' ? 'mathiasbuhlgilje@gmail.com' : `${name}@example.dk`);
for (const name of ['eva', 'otto', 'mia', 'admin']) {
  users[name] = (await db.query(`insert into auth.users (email) values ($1) returning id`, [mail(name)])).rows[0].id;
  await db.query(`insert into profiles (user_id, display_name) values ($1, $2)`, [users[name], `Navn ${name}`]);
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
const check = (u, svar) => one(u, `select r2_check('r2/k-broeker/1', $1) as r`, [svar]);
const status = async (u, pid = 'r2/k-broeker/1') => (await one(u, `select koncept_status() as r`)).find((s) => s.problem_id === pid);

console.log('tal');
for (const [s, n] of [['3/4', 0.75], ['0,75', 0.75], [' 0.75 ', 0.75], ['−1/2', -0.5], ['12', 12], ['6/8', 0.75]]) {
  assert.equal(Number((await db.query(`select r2_num($1) as r`, [s])).rows[0].r), n, s);
}
for (const s of ['', 'abc', '1/0', '3/', '1,2,3']) assert.equal((await db.query(`select r2_num($1) as r`, [s])).rows[0].r, null, s);
ok('r2_num læser heltal, decimaler med komma/punktum og brøker');
const num = async (x) => (await db.query(`select r2_num($1)::text as r`, [x])).rows[0].r;
assert.equal(await num('5^65'), (5n ** 65n).toString());
assert.equal(await num('2^98 - 1'), (2n ** 98n - 1n).toString());
assert.equal(await num('4^20-4·3·2^18'), '1099508482048');
assert.equal(await num('12*7^5'), '201684');
assert.equal(await num('2^99999'), null); // for stor eksponent
assert.equal(await num('2^^3'), null);
assert.equal(await num('-2^2018'), (-(2n ** 2018n)).toString());
assert.equal(await num('3^2006'), (3n ** 2006n).toString());
for (const s of ['2^2501', '9^9999999', '2^99999999999', '1234567890^2000']) assert.equal(await num(s), null, s);
ok('r2_num læser også potenser og simple udtryk (5^65, 2^98-1, 4^20-4·3·2^18)');

console.log('r2_check');
assert.equal((await check('eva', '1/2')).rigtig, false);
assert.equal((await check('eva', '0,75')).rigtig, true);
assert.equal((await check('otto', ' 0.75 ')).rigtig, true);
assert.equal((await check('mia', '6/8')).rigtig, true);
await fails('eva', `select r2_check('r2/k-broeker/1', 'tre')`, [], /Skriv et tal/);
await fails('eva', `select r2_check('r2/k-broeker/2', '1')`, [], /Ukendt opgave/);
await fails('eva', `select r2_check('stub/r2-later', '1')`, [], /Ukendt opgave/);
await fails(null, `select r2_check('r2/k-broeker/1', '1')`, [], /permission denied/);
ok('rigtige og forkerte svar; ikke-tal, bevisopgaver, lukkede opgaver og anonyme afvises');

// Udtryk og løsningsmængder: browseren sender værdierne i testpunkterne (web/src/koncepter/udtryk.ts).
const U = await import('../web/src/koncepter/udtryk.ts');
const kU = async (u, pid, type, form, svar) =>
  one(u, `select r2_check($1, $2, $3::jsonb) as r`, [pid, svar, JSON.stringify(U.forbered(type, form, svar).vaerdier)]);
assert.equal((await kU('mia', 'r2/k-potenser/1', 'udtryk', null, 'a^13')).rigtig, true);
assert.equal((await kU('mia', 'r2/k-potenser/1', 'udtryk', null, 'a^(26/2)')).rigtig, true);
assert.equal((await kU('mia', 'r2/k-potenser/1', 'udtryk', null, 'a^12')).rigtig, false);
assert.equal((await kU('mia', 'r2/k-potenser/1', 'udtryk', null, 'b^13')).rigtig, false);
await fails('mia', `select r2_check('r2/k-potenser/1', 'a^13')`, [], /kunne ikke regnes ud/);
assert.equal((await kU('mia', 'r2/k-andengradsligninger/1', 'loesninger', 'x', 'x = 2 eller x = -3')).rigtig, true);
assert.equal((await kU('mia', 'r2/k-andengradsligninger/1', 'loesninger', 'x', '-3; 2')).rigtig, true);
assert.equal((await kU('mia', 'r2/k-andengradsligninger/1', 'loesninger', 'x', '2')).rigtig, false);
assert.equal((await kU('mia', 'r2/k-andengradsligninger/1', 'loesninger', 'x', '2; 2')).rigtig, false);
assert.equal((await kU('mia', 'r2/k-andengradsligninger/1', 'loesninger', 'x', 'ingen')).rigtig, false);
assert.equal((await kU('mia', 'r2/k-andengradsligninger/1', 'loesninger', 'x', 'alle')).rigtig, false);
assert.equal((await kU('mia', 'r2/k-ligningssystemer/1', 'loesninger', 'x,y', '(2, 1); (1, 2)')).rigtig, true);
assert.equal((await kU('mia', 'r2/k-ligningssystemer/1', 'loesninger', 'x,y', 'x=1, y=2')).rigtig, false);
assert.equal((await kU('mia', 'r2/k-ligningssystemer/1', 'loesninger', 'x,y', '(1, 2); (1, 2)')).rigtig, false);
assert.equal((await db.query(`select r2_vaerdier_ens('loesninger', '[]', '[]') as r`)).rows[0].r, true);
assert.equal((await db.query(`select r2_vaerdier_ens('loesninger', '"alle"', '"alle"') as r`)).rows[0].r, true);
assert.equal((await db.query(`select r2_vaerdier_ens('loesninger', '[[1]]', '"alle"') as r`)).rows[0].r, false);
assert.equal((await db.query(`select r2_vaerdier_ens('udtryk', '[1, "x"]', '[1, 2]') as r`)).rows[0].r, false);
ok('udtryk og løsningsmængder: ækvivalente former, rækkefølge, for få/for mange løsninger, ingen/alle');
await fails('eva', `select * from r2_keys`, [], /permission denied/);
assert.equal((await as('eva', `select * from r2_attempts`)).length, 2);
assert.equal((await as('otto', `select * from r2_attempts`)).length, 1);
await fails('eva', `insert into r2_attempts (user_id, problem_id, svar, rigtig) values (auth.uid(), 'r2/k-broeker/1', '1', true)`, [], /permission denied/);
ok('facit kan ikke læses; eleven ser kun egne forsøg og kan ikke selv skrive dem');
const st = await status('eva');
assert.equal(st.solved, true);
assert.equal(st.wrong, 1);
assert.equal(st.unlocked, true);
assert.equal(st.concept, 'broeker');
ok('koncept_status: løst, antal forkerte, låst op');

console.log('løsningen låses op');
// otto2: ny elev uden løsning
users.ny = (await db.query(`insert into auth.users (email) values ('ny@example.dk') returning id`)).rows[0].id;
await fails('ny', `select r2_loesning('r2/k-broeker/1')`, [], /ikke låst op/);
for (const s of ['1', '2', '3']) assert.equal((await check('ny', s)).rigtig, false);
await fails('ny', `select r2_loesning('r2/k-broeker/1')`, [], /ikke låst op/);
ok('3 forkerte uden hint låser ikke op');
await one('ny', `select r2_hint('r2/k-broeker/1') as r`);
assert.match(await one('ny', `select r2_loesning('r2/k-broeker/1') as r`), /tfrac34/);
ok('hint + 3 forkerte låser op');
users.tid = (await db.query(`insert into auth.users (email) values ('tid@example.dk') returning id`)).rows[0].id;
await as('tid', `select r2_open('r2/k-broeker/2')`);
await as('tid', `select r2_open('r2/k-broeker/2')`);
await one('tid', `select r2_hint('r2/k-broeker/2') as r`);
await fails('tid', `select r2_loesning('r2/k-broeker/2')`, [], /ikke låst op/);
await db.query(`update r2_opened set at = now() - interval '16 minutes'`);
assert.match(await one('tid', `select r2_loesning('r2/k-broeker/2') as r`), /brøkstreg/);
ok('hint + 15 minutter siden åbning låser op');
assert.match(await one('eva', `select r2_loesning('r2/k-broeker/1') as r`), /tfrac34/);
assert.match(await one('admin', `select r2_loesning('r2/k-broeker/2') as r`), /brøkstreg/);
ok('løst opgave og admin kan se løsningen');

console.log('video');
await db.query(`insert into storage.objects (bucket_id, name) values ('r2_media', 'k-broeker_1/loesning.mp4')`);
const vids = async (u) => (await as(u, `select name from storage.objects where bucket_id = 'r2_media'`)).length;
assert.equal(await vids('eva'), 1);
assert.equal(await vids('mia'), 1);
users.ingen = (await db.query(`insert into auth.users (email) values ('ingen@example.dk') returning id`)).rows[0].id;
assert.equal(await vids('ingen'), 0);
ok('løsningsvideoen følger samme regel');

console.log('indsendelse');
const img = `${users.mia}/00000000-0000-4000-8000-0000000000aa.jpg`;
await as('mia', `insert into storage.objects (bucket_id, name, owner_id) values ('runde2', $1, auth.uid()::text)`, [img]);
await one('mia', `select r2_submit('r2/k-broeker/2', $1, null) as r`, [[img]]);
assert.equal((await status('mia', 'r2/k-broeker/2')).pending, true);
const adm = await one('admin', `select admin_r2() as r`);
assert.ok(adm.submissions.some((s) => s.problem_id === 'r2/k-broeker/2'));
assert.equal(adm.problems.find((p) => p.id === 'r2/k-broeker/1').concept, 'broeker');
assert.equal(adm.problems.find((p) => p.id === 'r2/k-broeker/1').tal, '3/4');
ok('koncept-løsninger lander i admin_r2 med koncept og talsvar');

console.log('mit mål');
assert.equal(await one('eva', `select mit_maal() as r`), null);
ok('uden ansøgningstabellen er målet null');
await db.query(`insert into applications (name, email, school, grade, parent_email, goal) values
  ('Eva', 'EVA@example.dk', 'Skole', '1. g', 'f.eva@example.dk', 'Løse opgave 3'),
  ('Otto', 'otto@example.dk', 'Skole', '2. g', 'f.otto@example.dk', 'Løse opgave 4-5')`);
assert.equal(await one('eva', `select mit_maal() as r`), '3');
assert.equal(await one('otto', `select mit_maal() as r`), '4-5');
assert.equal(await one('mia', `select mit_maal() as r`), null);
await fails(null, `select mit_maal()`, [], /permission denied/);
await fails('eva', `select * from applications`, [], /permission denied/);
ok('målet hentes fra egen ansøgning (e-mail uden forskel på store/små bogstaver)');

console.log('admin_koncepter');
const ak = await one('admin', `select admin_koncepter() as r`);
assert.equal(ak.problems.filter((p) => p.id.startsWith('r2/k-broeker/')).length, 2);
const by = Object.fromEntries(ak.users.map((u) => [u.email, u]));
assert.ok(!by['mathiasbuhlgilje@gmail.com'], 'admins er ikke med (har ikke ansøgt)');
assert.deepEqual(by['eva@example.dk'].solved, ['r2/k-broeker/1']);
assert.equal(by['eva@example.dk'].goal, '3');
assert.equal(by['eva@example.dk'].tries, 2);
assert.equal(Object.values(by['eva@example.dk'].tries_koncept).reduce((s, n) => s + n, 0), 2);
assert.ok(!by['mia@example.dk'], 'elever uden ansøgning er ikke med');
assert.equal(by['otto@example.dk'].goal, '4-5');
await db.query(`insert into applications (name, email, school, grade, parent_email) values ('Mia', 'mia@example.dk', 'Skole', '1. g', 'f.mia@example.dk')`);
await db.query(`insert into applications (name, email, school, grade, parent_email, goal) values ('Uden Konto', 'Ingen.Konto@Example.dk', 'Skole', '1. g', 'f.ingen@example.dk', 'Løse opgave 3')`);
const ak2 = await one('admin', `select admin_koncepter() as r`);
assert.deepEqual(ak2.users.find((u) => u.email === 'mia@example.dk').pending, ['r2/k-broeker/2']);
assert.equal(ak2.users.length, (await db.query(`select count(*)::int as n from applications`)).rows[0].n, 'præcis én række pr. ansøgning');
const ny = ak2.users.find((u) => u.email === 'Ingen.Konto@Example.dk');
assert.deepEqual([ny.has_account, ny.name, ny.goal, ny.solved, ny.tries, ny.last_activity], [false, 'Uden Konto', '3', [], 0, null]);
assert.equal(ak2.users.find((u) => u.email === 'eva@example.dk').has_account, true);
await fails('eva', `select admin_koncepter()`, [], /Kun for administratorer/);
await fails('eva', `select maal_for('otto@example.dk')`, [], /permission denied/);
ok('admin ser ansøgernes mål, løste, ventende og forsøg; ikke-ansøgere og elever kan ikke');

console.log('admin_rtest');
await db.exec(`insert into r2_problems (id, topic, nr, source, text, opens_at, concept, numeric) values
  ('r2/k-rtest-test/1', 'algebra', 1, 'Testen', '<p>1</p>', now() - interval '1 day', 'rtest-test', true),
  ('r2/k-rtest-test/2', 'algebra', 2, 'Testen', '<p>2</p>', now() - interval '1 day', 'rtest-test', true),
  ('r2/k-rtest-test/3', 'algebra', 3, 'Testen', '<p>3</p>', now() - interval '1 day', 'rtest-test', true);
  insert into r2_keys (problem_id, idea, tal) values ('r2/k-rtest-test/1', '-', '1'), ('r2/k-rtest-test/2', '-', '2'), ('r2/k-rtest-test/3', '-', '3');`);
await one('eva', `select r2_check('r2/k-rtest-test/1', '1') as r`);
await one('eva', `select r2_check('r2/k-rtest-test/2', '5') as r`);
await as('eva', `select r2_open('r2/k-rtest-test/3')`); // blank: åbnes ved afleveringen
await one('eva', `select r2_check('r2/k-rtest-test/2', '2') as r`); // Prøv igen bagefter: tæller ikke
await as('otto', `select r2_open('r2/k-rtest-test/1')`); // ikke afleveret
const rt = await one('admin', `select admin_rtest() as r`);
assert.equal(rt.forsoeg.length, 1);
assert.deepEqual([rt.forsoeg[0].email, rt.forsoeg[0].navn, rt.forsoeg[0].saet], ['eva@example.dk', 'Navn eva', 'rtest-test']);
assert.deepEqual(rt.forsoeg[0].opg, [['rigtig', '1'], ['forkert', '5'], ['blank', null]]);
assert.ok(!rt.mangler.some((m) => m.email === 'eva@example.dk'));
assert.ok(rt.mangler.some((m) => m.email === 'otto@example.dk') && rt.mangler.some((m) => m.email === 'Ingen.Konto@Example.dk'));
for (const pid of ['1', '2', '3']) await as('admin', `select r2_open('r2/k-rtest-test/${pid}')`);
assert.equal((await one('admin', `select admin_rtest() as r`)).forsoeg.length, 1, 'mentorer er ikke med');
await fails('eva', `select admin_rtest()`, [], /Kun for mentorer/);
ok('admin_rtest: afleverede sæt med første svar pr. opgave (senere forsøg tæller ikke); mangler = ansøgere uden testen');

console.log('samme opgave flere steder');
await db.exec(`insert into r2_problems (id, topic, nr, source, text, opens_at, concept, numeric, ens) values
  ('r2/k-ens-a/1', 'algebra', 1, 'A', '<p>ens</p>', now() - interval '1 day', 'ens-a', true, 'x'),
  ('r2/k-ens-b/101', 'algebra', 1, 'B', '<p>ens</p>', now() - interval '1 day', 'ens-b', true, 'x'),
  ('r2/k-ens-b/102', 'algebra', 2, 'B', '<p>alene</p>', now() - interval '1 day', 'ens-b', true, null),
  ('r2/k-gammel/7', 'algebra', 7, 'G', '<p>ens</p>', now() - interval '1 day', 'arkiv-gammel', false, 'x');
  insert into r2_keys (problem_id, idea, tal, loesning) values ('r2/k-ens-a/1', '-', '1', 'L'), ('r2/k-ens-b/101', '-', '1', 'L'), ('r2/k-ens-b/102', '-', '1', 'L'), ('r2/k-gammel/7', '-', null, 'L');`);
await one('eva', `select r2_check('r2/k-ens-a/1', '2') as r`);
assert.equal((await status('eva', 'r2/k-ens-b/101')).solved, false, 'et forkert svar smitter ikke');
await one('eva', `select r2_check('r2/k-ens-a/1', '1') as r`);
let eb = await status('eva', 'r2/k-ens-b/101');
assert.deepEqual([eb.solved, eb.unlocked, eb.ens_fra], [true, true, 'r2/k-ens-a/1']);
assert.equal((await status('eva', 'r2/k-ens-a/1')).ens_fra, null);
assert.equal((await status('eva', 'r2/k-ens-b/102')).solved, false);
assert.equal((await status('otto', 'r2/k-ens-b/101')).solved, false, 'kun for eleven selv');
assert.equal(await one('eva', `select r2_loesning('r2/k-ens-b/101') as r`), 'L');
await fails('eva', `select r2_loest_andetsteds('${users.eva}', 'r2/k-ens-b/101')`, [], /permission denied/);
await db.query(`insert into r2_submissions (user_id, problem_id, images, verdict, reviewed_at) values ($1, 'r2/k-gammel/7', '{a.jpg}', 'loest', now())`, [users.otto]);
assert.equal((await status('otto', 'r2/k-ens-b/101')).ens_fra, 'r2/k-gammel/7', 'en godkendt indsendelse på en arkiveret opgave tæller');
const ak3 = await one('admin', `select admin_koncepter() as r`);
assert.ok(ak3.users.find((u) => u.email === 'eva@example.dk').solved.includes('r2/k-ens-b/101'));
assert.ok(!ak3.problems.some((p) => p.concept.startsWith('arkiv-')) && !ak3.users.some((u) => u.solved.includes('r2/k-gammel/7')));
ok('løst ét sted = løst alle steder (rigtigt svar eller godkendt indsendelse); arkiverede opgaver tælles ikke i planerne');

console.log('overblik');
await db.query(`insert into r2_hints (user_id, problem_id) values ($1, 'r2/k-ens-b/102') on conflict do nothing`, [users.eva]);
const send = async (v, naar) => (await db.query(`insert into r2_submissions (user_id, problem_id, images, verdict, reviewed_at, created_at)
  values ($1, 'r2/k-ens-b/102', '{a.jpg}', $2, case when $2::text is null then null else now() end, now() + $3::interval) returning id`, [users.eva, v, naar])).rows[0].id;
await send('delvis', '1 minute');
const evaO = async () => (await one('admin', `select admin_koncepter() as r`)).users.find((u) => u.email === 'eva@example.dk');
let eo = await evaO();
const s102 = (u) => u.subs.filter((s) => s.problem_id === 'r2/k-ens-b/102');
assert.equal(s102(eo).length, 1);
assert.ok(s102(eo)[0].verdict === 'delvis' && s102(eo)[0].reviewed_at);
assert.ok(eo.hint_ids.includes('r2/k-ens-b/102') && eo.tried.includes('r2/k-ens-a/1') && !eo.tried.includes('r2/k-ens-b/102'));
assert.ok(!eo.solved.includes('r2/k-ens-b/102'));
const nyeste = await send(null, '2 minutes'); // en ny løsning efter feedback: venter igen
eo = await evaO();
assert.deepEqual(s102(eo), [{ id: nyeste, problem_id: 'r2/k-ens-b/102', verdict: null, reviewed_at: null }]);
const oa = await one('admin', `select admin_koncepter() as r`);
assert.deepEqual(['r2/k-ens-a/1', 'r2/k-ens-b/101', 'r2/k-ens-b/102'].map((id) => oa.problems.find((p) => p.id === id).ens), ['x', 'x', null]);
const uk = oa.users.find((u) => u.email === 'Ingen.Konto@Example.dk');
assert.ok(uk.application_id > 0);
assert.deepEqual([uk.hint_ids, uk.tried, uk.subs], [[], [], []]);
ok('hint, forkerte svar og nyeste løsning pr. opgave; samme opgave har samme ens');

console.log(`\n${passed} tests bestået`);
