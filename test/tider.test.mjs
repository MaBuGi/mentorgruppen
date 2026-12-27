// Tester "Mine tider i juleferien" i supabase/schema.sql (mine_tider, gem_tider, admin_tider) i PGlite.
// Kør:  node tider.test.mjs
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
for (const name of ['eva', 'ole', 'admin']) {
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
const gem = (u, dage, b = null) => one(u, `select gem_tider($1::jsonb, $2) as r`, [JSON.stringify(dage), b]);

await one(null, `select apply($1, $2, $3, $4, $5, $6) as r`, ['Eva Jensen', 'EVA@example.dk', 'Odense Katedralskole', '1. g', 'far@example.dk', 'Løse opgave 3']);
await one(null, `select apply($1, $2, $3, $4, $5, $6) as r`, ['Anna Hansen', 'anna@example.dk', 'Aarhus Katedralskole', '2. g', 'mor@example.dk', 'Løse opgave 4-5']);

let mine = await one('eva', `select mine_tider() as r`);
assert.deepEqual(mine, { dage: {}, bemaerkning: null, updated_at: null, maa: true });
assert.equal((await one('ole', `select mine_tider() as r`)).maa, false);
await fails(null, `select mine_tider()`, [], /permission denied|Log ind/);
await fails('ole', `select gem_tider('{}'::jsonb, null)`, [], /Kun for elever/);
await fails('eva', `select * from tider`, [], /permission denied/);
ok('kun ansøgere må markere; tabellen kan ikke læses direkte');

await gem('eva', {
  '2026-12-24': { hele: true, tider: [{ fra: 0, til: 60 }] },
  '2026-12-27': { tider: [{ fra: 600, til: 780, note: '  Julefrokost  ' }, { fra: 1080, til: 1320 }] },
  '2026-12-28': { tider: [] },
}, '  Jeg kan bedst om aftenen ');
mine = await one('eva', `select mine_tider() as r`);
assert.deepEqual(mine.dage, {
  '2026-12-24': { hele: true },
  '2026-12-27': { tider: [{ fra: 600, til: 780, note: 'Julefrokost' }, { fra: 1080, til: 1320, note: null }] },
});
assert.equal(mine.bemaerkning, 'Jeg kan bedst om aftenen');
assert.ok(mine.updated_at);
ok('gem og hent: hele dage, tidsrum med note, tomme dage fjernes');

await fails('eva', `select gem_tider($1::jsonb, null)`, [JSON.stringify({ '2026-12-19': { hele: true } })], /kan ikke markeres/);
await fails('eva', `select gem_tider($1::jsonb, null)`, [JSON.stringify({ '2027-01-09': { hele: true } })], /kan ikke markeres/);
await fails('eva', `select gem_tider($1::jsonb, null)`, [JSON.stringify({ '2026-12-22': { tider: [{ fra: 700, til: 600 }] } })], /Ugyldigt tidsrum/);
await fails('eva', `select gem_tider($1::jsonb, null)`, [JSON.stringify({ '2026-12-22': { tider: [{ fra: 601, til: 700 }] } })], /Ugyldigt tidsrum/);
await fails('eva', `select gem_tider($1::jsonb, null)`, [JSON.stringify([1])], /Ugyldige tider/);
const foer = mine.dage;
await gem('eva', { ...foer, '2027-01-03': { hele: true }, '2027-01-08': { tider: [{ fra: 960, til: 1200 }] } }, 'Jeg kan bedst om aftenen');
assert.deepEqual((await one('eva', `select mine_tider() as r`)).dage, { ...foer, '2027-01-03': { hele: true }, '2027-01-08': { tider: [{ fra: 960, til: 1200, note: null }] } });
await gem('eva', foer, 'Jeg kan bedst om aftenen');
ok('3.–8. januar (sent 3. møde) kan markeres, og de gamle dage bevares');
ok('afviser datoer uden for juleferien og skæve tidsrum');

await fails('eva', `select admin_tider()`, [], /Kun for administratorer/);
await db.query(`insert into admins (email) values ($1) on conflict do nothing`, [mail('admin')]);
const alle = await one('admin', `select admin_tider() as r`);
assert.equal(alle.length, 2);
assert.equal(alle[0].name, 'Anna Hansen'); // mål 4-5 først
assert.equal(alle[0].updated_at, null);
assert.equal(alle[1].name, 'Eva Jensen');
assert.deepEqual(alle[1].dage['2026-12-24'], { hele: true });
ok('admin_tider: alle ansøgere, også dem der ikke har svaret');

// Grupper
const [anna, eva] = [alle[0].id, alle[1].id];
await fails('eva', `select admin_grupper()`, [], /Kun for mentorer/);
await fails('eva', `select * from grupper`, [], /permission denied/);
assert.deepEqual(await one('admin', `select admin_grupper() as r`), []);
const g1 = Number(await one('admin', `select admin_gruppe_ny('Gruppe 1') as r`));
const g2 = Number(await one('admin', `select admin_gruppe_ny('  ') as r`));
await as('admin', `select admin_gruppe_flyt($1, $2)`, [anna, g1]);
await as('admin', `select admin_gruppe_flyt($1, $2)`, [eva, g1]);
await as('admin', `select admin_gruppe_flyt($1, $2)`, [eva, g2]); // flyt
await as('admin', `select admin_gruppe_gem($1, 'Pascal', $2::jsonb, ' hej ')`, [g1, JSON.stringify({ 1: '2026-12-21T19:00' })]);
await fails('admin', `select admin_gruppe_gem($1, 'x', $2::jsonb, null)`, [g1, JSON.stringify({ 4: '2026-12-21T19:00' })], /Ugyldig mødetid/);
await fails('admin', `select admin_gruppe_gem($1, 'x', $2::jsonb, null)`, [g1, JSON.stringify({ 1: '21/12 kl 19' })], /Ugyldig mødetid/);
await fails('admin', `select admin_gruppe_gem($1, 'x', $2::jsonb, null)`, [g1, JSON.stringify({ trods1: ['x'] })], /Ugyldig mødetid/);
await as('admin', `select admin_gruppe_gem($1, 'Pascal', $2::jsonb, ' hej ')`, [g1, JSON.stringify({ 1: '2026-12-21T19:00', trods1: [eva] })]);
let gr = await one('admin', `select admin_grupper() as r`);
assert.deepEqual(gr.map((g) => [g.navn, g.medlemmer.map(Number), g.moeder, g.note]),
  [['Pascal', [anna], { 1: '2026-12-21T19:00', trods1: [eva] }, 'hej'], ['Gruppe', [eva], {}, null]]);
await as('admin', `select admin_gruppe_flyt($1, $2)`, [eva, g1]);
assert.deepEqual(await one('eva', `select min_gruppe() as r`), { ansoegt: true, gruppe: { navn: 'Pascal', moeder: { 1: '2026-12-21T19:00' },
  medlemmer: [{ navn: 'Anna H.', mig: false }, { navn: 'Eva J.', mig: true }] } }); // ingen note, ingen e-mails
assert.deepEqual(await one('ole', `select min_gruppe() as r`), { ansoegt: false, gruppe: null });
await fails(null, `select min_gruppe()`, [], /permission denied|Log ind/);
await as('admin', `select admin_gruppe_flyt($1, $2)`, [eva, g2]);
ok('min_gruppe: egen gruppe med mødetider og de andres fornavn; gruppe null uden gruppe');
await as('admin', `select admin_gruppe_flyt($1, null)`, [anna]);
await as('admin', `select admin_gruppe_slet($1)`, [g2]);
gr = await one('admin', `select admin_grupper() as r`);
assert.deepEqual(gr.map((g) => [g.navn, g.medlemmer]), [['Pascal', []]]);
assert.equal((await db.query(`select count(*)::int as r from gruppe_medlemmer`)).rows[0].r, 0);
assert.deepEqual(await one('eva', `select min_gruppe() as r`), { ansoegt: true, gruppe: null });
ok('grupper: opret, flyt, mødetider, slet (medlemmerne bliver uden gruppe)');

console.log(`\n${passed} tests bestået`);
