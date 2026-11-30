// Tester ansøgningen til Runde 2-træningen i supabase/schema.sql (formular, admin og mailkøen til Apps Script) i PGlite.
// Kør fra GM_TC/traeningsgym/test:  node ansoegning.test.mjs
import { PGlite } from '@electric-sql/pglite';
import { readFileSync } from 'node:fs';
import assert from 'node:assert/strict';

const read = (p) => readFileSync(new URL(p, import.meta.url), 'utf8');
const db = new PGlite();
await db.exec(read('./auth_shim.sql'));
await db.exec(read('../supabase/schema.sql'));
await db.exec(read('../supabase/schema.sql')); // kan køres igen

let passed = 0;
const ok = (name) => { passed++; console.log('  ✓', name); };

const users = {};
const mail = (name) => (name === 'admin' ? 'mathiasbuhlgilje@gmail.com' : `${name}@example.dk`);
for (const name of ['eva', 'admin']) {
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
const apply = (u, name, email, school = 'Aarhus Katedralskole', grade = '2. g', parent = 'mor@example.dk', goal = 'Løse opgave 3') =>
  one(u, `select apply($1, $2, $3, $4, $5, $6) as r`, [name, email, school, grade, parent, goal]);
const token = (await db.query(`select mail_token from apply_settings`)).rows[0].mail_token;

console.log('formularen');
assert.equal(token.length, 64);
let info = await one(null, `select apply_info() as r`);
assert.deepEqual(info, { open: true, deadline: '2026-12-07T22:59:00+00:00', intro: null, count: 0 });
ok('apply_info virker uden login');
await fails(null, `select * from applications`, [], /permission denied/);
await fails(null, `select * from apply_settings`, [], /permission denied/);
await fails('eva', `select * from apply_settings`, [], /permission denied/);
await fails('eva', `insert into applications (name, email, school, grade, parent_email) values ('x', 'x@y.dk', 'xx', '2. g', 'p@y.dk')`, [], /permission denied/);
ok('tabellerne kan ikke læses eller skrives direkte (heller ikke mail_token)');

assert.deepEqual(await apply(null, '  Anna   Hansen ', 'Anna@Example.dk '), { status: 'new', mail: false });
assert.deepEqual(await apply('eva', 'Eva Jensen', 'eva@example.dk', 'Odense Katedralskole', '1. g', 'far@example.dk'), { status: 'new', mail: false });
const anna = (await db.query(`select * from applications where email = 'anna@example.dk'`)).rows[0];
assert.equal(anna.name, 'Anna Hansen');
assert.equal(anna.mail_requested_at, null);
assert.equal(anna.goal, 'Løse opgave 3');
ok('ansøgning uden og med login; navn og e-mail renses');

assert.deepEqual(await apply(null, 'Falsk Anna', 'ANNA@example.dk', 'Andet sted', '3. g', 'hacker@example.dk'), { status: 'exists', mail: false });
assert.equal((await db.query(`select parent_email from applications where email = 'anna@example.dk'`)).rows[0].parent_email, 'mor@example.dk');
ok('samme e-mail igen: "exists", og den gamle ansøgning ændres ikke');

await fails(null, `select apply($1, $2, $3, $4, $5, $6)`, ['A', 'x@y.dk', 'Skole', '2. g', 'p@y.dk', 'Løse opgave 1-2'], /fulde navn/);
await fails(null, `select apply($1, $2, $3, $4, $5, $6)`, ['Ole', 'ikke-en-mail', 'Skole', '2. g', 'p@y.dk', 'Løse opgave 1-2'], /Din e-mail/);
await fails(null, `select apply($1, $2, $3, $4, $5, $6)`, ['Ole', 'ole@y.dk', '', '2. g', 'p@y.dk', 'Løse opgave 1-2'], /skole/);
await fails(null, `select apply($1, $2, $3, $4, $5, $6)`, ['Ole', 'ole@y.dk', 'Skole', '4. g', 'p@y.dk', 'Løse opgave 1-2'], /klassetrin/);
await fails(null, `select apply($1, $2, $3, $4, $5, $6)`, ['Ole', 'ole@y.dk', 'Skole', '2. g', '', 'Løse opgave 1-2'], /forælders e-mail/);
await fails(null, `select apply($1, $2, $3, $4, $5, $6)`, ['Ole', 'ole@y.dk', 'Skole', '2. g', 'OLE@y.dk', 'Løse opgave 1-2'], /en anden end din egen/);
await fails(null, `select apply($1, $2, $3, $4, $5, $6)`, ['Ole', 'ole@y.dk', 'Skole', '2. g', 'p@y.dk', 'Vinde'], /mål/);
await fails(null, `select apply($1, $2, $3, $4, $5, $6)`, ['Ole', 'ole@y.dk', 'Skole', '2. g', 'p@y.dk', null], /mål/);
ok('ugyldige felter (også målet) afvises med danske beskeder');

console.log('admin');
await fails('eva', `select admin_applications()`, [], /Kun for administratorer/);
await fails(null, `select admin_applications()`, [], /permission denied/);
await fails('eva', `select admin_send_acceptance(null)`, [], /Kun for administratorer/);
await fails('eva', `select admin_apply_settings(true, null, 'x', true)`, [], /Kun for administratorer/);
await fails('eva', `select admin_application_delete(1)`, [], /Kun for administratorer/);
ok('admin-funktionerne er kun for administratorer');

const deadline = '2026-12-14T22:59:00.000Z';
await as('admin', `select admin_apply_settings(true, $1, '  Velkommen!  ', true)`, [deadline]);
let adm = await one('admin', `select admin_applications() as r`);
assert.deepEqual(adm.settings, { open: true, deadline: '2026-12-14T22:59:00+00:00', intro: 'Velkommen!', auto_accept: true });
assert.equal(adm.applications.length, 2);
assert.ok(!('mail_token' in adm.settings));
info = await one(null, `select apply_info() as r`);
assert.equal(info.count, 2);
assert.equal(info.intro, 'Velkommen!');
ok('indstillinger gemmes og vises i formularen (uden mail_token)');

assert.deepEqual(await apply(null, 'Bo Berg', 'bo@example.dk'), { status: 'new', mail: true });
ok('med "send med det samme" sættes nye ansøgere i mailkø');

console.log('mailkøen');
await fails(null, `select mail_queue($1)`, ['forkert'], /Forkert mail_token/);
await fails(null, `select mail_queue(null)`, [], /Forkert mail_token/);
await fails(null, `select mail_done($1, 1, null)`, ['forkert'], /Forkert mail_token/);
let queue = await one(null, `select mail_queue($1) as r`, [token]);
assert.deepEqual(queue.map((x) => x.email), ['bo@example.dk']);
assert.equal(queue[0].parent_email, 'mor@example.dk');
assert.equal(queue[0].goal, 'Løse opgave 3');
ok('mail_queue kræver token og giver kun dem i kø');

assert.equal(await one('admin', `select admin_send_acceptance(null) as r`), 2);
queue = await one(null, `select mail_queue($1) as r`, [token]);
assert.equal(queue.length, 3);
const ids = Object.fromEntries(queue.map((x) => [x.email, x.id]));
await as(null, `select mail_done($1, $2, null)`, [token, ids['bo@example.dk']]);
await as(null, `select mail_done($1, $2, 'Invalid email')`, [token, ids['eva@example.dk']]);
queue = await one(null, `select mail_queue($1) as r`, [token]);
assert.deepEqual(queue.map((x) => x.email), ['anna@example.dk']);
adm = await one('admin', `select admin_applications() as r`);
const by = Object.fromEntries(adm.applications.map((a) => [a.email, a]));
assert.ok(by['bo@example.dk'].mail_sent_at);
assert.equal(by['eva@example.dk'].mail_error, 'Invalid email');
assert.equal(by['eva@example.dk'].mail_sent_at, null);
ok('sendt og fejl registreres; fejlede prøves ikke igen af sig selv');

assert.equal(await one('admin', `select admin_send_acceptance(null) as r`), 1); // kun eva (fejl); anna står stadig i kø
assert.equal(await one('admin', `select admin_send_acceptance($1) as r`, [[ids['bo@example.dk']]]), 1);
queue = await one(null, `select mail_queue($1) as r`, [token]);
assert.deepEqual(queue.map((x) => x.email).sort(), ['anna@example.dk', 'bo@example.dk', 'eva@example.dk']);
ok('"send til alle" tager kun dem uden mail (og fejlede); "send igen" til én virker også efter sendt');

await as('admin', `select admin_application_delete($1)`, [ids['bo@example.dk']]);
assert.equal((await one(null, `select apply_info() as r`)).count, 2);
ok('slet en ansøgning');

await as('admin', `select admin_apply_settings(false, null, null, false)`);
await fails(null, `select apply($1, $2, $3, $4, $5, $6)`, ['Ny Elev', 'ny@example.dk', 'Skole', '2. g', 'p@example.dk', 'Løse opgave 1-2'], /lukket/);
ok('lukket formular afviser ansøgninger');

console.log(`\n${passed} tests bestået`);
