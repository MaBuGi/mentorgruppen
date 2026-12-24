// Tester lektier og notifikationer i supabase/schema.sql i PGlite.
// Kør:  node lektier.test.mjs
import { PGlite } from '@electric-sql/pglite';
import { readFileSync } from 'node:fs';
import assert from 'node:assert/strict';

const read = (p) => readFileSync(new URL(p, import.meta.url), 'utf8');
const db = new PGlite();
await db.exec(read('./auth_shim.sql'));
await db.exec(read('../supabase/schema.sql'));
await db.exec(read('../supabase/schema.sql')); // kan køres igen
await db.exec(read('./koncepter_stub.sql'));

let passed = 0;
const ok = (name) => { passed++; console.log('  ✓', name); };
const users = {};
const mail = (name) => `${name}@example.dk`;
for (const name of ['eva', 'ole', 'ida', 'admin']) {
  users[name] = (await db.query(`insert into auth.users (email) values ($1) returning id`, [mail(name)])).rows[0].id;
}
await db.query(`insert into admins (email) values ($1)`, [mail('admin')]);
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
const vent = () => new Promise((r) => setTimeout(r, 5));

const app = {};
for (const [n, navn] of [['eva', 'Eva Jensen'], ['ole', 'Ole Hansen']]) {
  app[n] = (await db.query(`insert into applications (name, email, school, grade, parent_email) values ($1, $2, 'Skolen', '1. g', 'f@example.dk') returning id`,
    [navn, mail(n).toUpperCase()])).rows[0].id;
}
const g = [];
for (const navn of ['Gruppe 1', 'Gruppe 2']) g.push(Number(await one('admin', `select admin_gruppe_ny($1) as r`, [navn])));
await as('admin', `select admin_gruppe_flyt($1, $2)`, [app.eva, g[0]]);
await as('admin', `select admin_gruppe_flyt($1, $2)`, [app.ole, g[1]]);
await as('admin', `select admin_gruppe_gem($1, 'Gruppe 1', $2::jsonb, 'hemmelig note')`, [g[0], JSON.stringify({ 2: '2026-12-27T10:00', trods2: [app.eva] })]);

const GEM = `select admin_lektie_gem($1, $2::text[], $3, $4, $5)`;
const gem = (gr, k, b = null, m = null, ny = true) => as('admin', GEM, [gr, k, b, m, ny]);
const mine = (u) => one(u, `select mine_notifikationer() as r`);

await fails('eva', `select admin_lektier()`, [], /Kun for mentorer/);
await fails('eva', GEM, [g[0], ['delelighed'], null, null, true], /Kun for mentorer/);
await fails('eva', `select admin_lektie_fjern($1)`, [g[0]], /Kun for mentorer/);
await fails('eva', `select * from lektier`, [], /permission denied/);
await fails('eva', `select * from notif_laest`, [], /permission denied/);
await fails(null, `select mine_notifikationer()`, [], /permission denied/);
await fails(null, `select notif_set(false)`, [], /permission denied/);
ok('kun mentorer retter lektier; tabellerne kan ikke læses direkte');

await fails('admin', GEM, [g[0], [], '  ', null, true], /mindst ét koncept/);
await fails('admin', GEM, [g[0], ['<b>'], null, null, true], /Ugyldigt koncept/);
await fails('admin', GEM, [g[0], [null], null, null, true], /Ugyldigt koncept/);
await fails('admin', GEM, [g[0], ['delelighed'], null, '4', true], /Ugyldigt møde/);
await fails('admin', GEM, [9999, ['delelighed'], null, null, true], /findes ikke/);
await fails('admin', GEM, [g[0], [], 'x'.repeat(1001), null, true], /for lang/);
ok('ugyldige lektier afvises');

await gem(g[0], ['delelighed', 'modstrid'], '  Lav de grønne ', '2');
let m = await mine('eva');
assert.equal(m.lektier.length, 1);
const { id, oprettet, ...l } = m.lektier[0];
assert.deepEqual(l, { koncepter: ['delelighed', 'modstrid'], besked: 'Lav de grønne', aktiv: true, moede_tid: '2026-12-27T10:00' });
assert.equal(m.aabnet_at, null);
assert.ok(!JSON.stringify(m).includes('hemmelig'));
assert.deepEqual((await mine('ole')).lektier, []);
assert.deepEqual((await mine('ida')).lektier, []); // ikke i en gruppe
ok('eleven ser kun sin egen gruppes lektier, med mødetiden');

await as('admin', `select admin_gruppe_gem($1, 'Gruppe 1', $2::jsonb, null)`, [g[0], JSON.stringify({ 2: '2026-12-26T12:00' })]);
assert.equal((await mine('eva')).lektier[0].moede_tid, '2026-12-26T12:00');
await gem(g[0], ['delelighed'], null, '3', false);
m = await mine('eva');
assert.equal(m.lektier.length, 1);
assert.deepEqual([m.lektier[0].id, m.lektier[0].oprettet, m.lektier[0].koncepter, m.lektier[0].moede_tid], [id, oprettet, ['delelighed'], null]);
await gem(g[1], ['uligheder'], null, null, false); // intet at rette: bliver til nye lektier
assert.equal((await mine('ole')).lektier.length, 1);
ok('flyttet møde slår igennem; rettelse uden besked beholder notifikationens tidspunkt');

await as('eva', `select notif_set(false)`);
await vent();
await gem(g[0], ['faktorisering']);
m = await mine('eva');
assert.deepEqual(m.lektier.map((x) => [x.koncepter[0], x.aktiv]), [['faktorisering', true], ['delelighed', false]]);
assert.ok(m.lektier[0].oprettet > m.aabnet_at && m.lektier[1].oprettet < m.aabnet_at);
assert.equal((await one('admin', `select admin_lektier() as r`)).length, 2);
await as('admin', `select admin_lektie_fjern($1)`, [g[0]]);
assert.deepEqual((await mine('eva')).lektier.map((x) => x.aktiv), [false]);
assert.deepEqual((await one('admin', `select admin_lektier() as r`)).map((x) => Number(x.gruppe_id)), [g[1]]);
ok('nye lektier afløser de gamle og er ulæste; fjern');

// En enkelt elev uden gruppe og ansøgning (lektier_elev)
await db.query(`insert into lektier_elev (email, koncepter) values ($1, '{faktorisering,modulaer}')`, [mail('ida')]);
m = await mine('ida');
assert.deepEqual(m.lektier.map(({ id: i, oprettet: _, ...x }) => [i < 0, x]), [[true, { koncepter: ['faktorisering', 'modulaer'], besked: null, aktiv: true, moede_tid: null }]]);
assert.equal((await mine('ole')).lektier.length, 1);
await fails('ida', `select * from lektier_elev`, [], /permission denied/);
ok('en elev uden gruppe ser sine egne, og ingen andre gør');

// Påmindelse om Regneteknik-testen
await db.query(`insert into r2_problems (id, topic, nr, source, text, concept) select 'rtest-x' || i, topic, 900 + i, source, text, 'rtest-test' from r2_problems, generate_series(1, 2) i where id = (select min(id) from r2_problems)`);
assert.equal((await mine('eva')).test, null);
await db.query(`insert into test_beskeder (application_id, moede) values ($1, '2')`, [app.eva]);
assert.equal((await mine('eva')).test.moede_tid, '2026-12-26T12:00');
assert.equal((await mine('ole')).test, null);
await fails('eva', `select * from test_beskeder`, [], /permission denied/);
await db.query(`insert into r2_opened (user_id, problem_id) values ($1, 'rtest-x1')`, [users.eva]);
assert.ok((await mine('eva')).test); // kun begyndt
await db.query(`insert into r2_opened (user_id, problem_id) values ($1, 'rtest-x2')`, [users.eva]);
assert.equal((await mine('eva')).test, null);
ok('påmindelsen om testen ses kun af eleven selv, til testen er afleveret');

// Feedback: én samlet notifikation
const ps = (await db.query(`select id from r2_problems where concept is not null order by id limit 3`)).rows.map((x) => x.id);
assert.equal(ps.length, 3);
const giv = async (u, p) => {
  const s = (await db.query(`insert into r2_submissions (user_id, problem_id, images) values ($1, $2, '{}') returning id`, [users[u], p])).rows[0].id;
  await as('admin', `select admin_r2_feedback($1, 'delvis', 'Godt')`, [s]);
  await vent();
};
// Som badge'en i Notifikationer.tsx
const ulaest = (n) => n.feedback.ny > 0 && (!n.aabnet_at || n.feedback.fra > n.aabnet_at);
await vent();
assert.deepEqual((await mine('eva')).feedback, { ny: 0, fra: null, seneste: null });
await giv('eva', ps[0]);
await giv('eva', ps[0]);
await giv('eva', ps[1]);
m = await mine('eva');
assert.equal(m.feedback.ny, 2); // to opgaver, tre gange feedback
assert.ok(ulaest(m));
await as('eva', `select notif_set(false)`);
await vent();
await giv('eva', ps[2]);
m = await mine('eva');
assert.equal(m.feedback.ny, 3);
assert.ok(!ulaest(m)); // samme bunke: ingen ny notifikation
await as('eva', `select notif_set(true)`);
await vent();
m = await mine('eva');
assert.equal(m.feedback.ny, 0);
assert.ok(m.feedback.seneste && m.aabnet_at); // aabnet_at er bevaret
await giv('eva', ps[0]);
m = await mine('eva');
assert.equal(m.feedback.ny, 1);
assert.ok(ulaest(m)); // ny bunke
await as('eva', `select r2_seen($1)`, [ps[0]]);
assert.equal((await mine('eva')).feedback.ny, 0); // set ved selve opgaven
assert.equal((await mine('ole')).feedback.ny, 0);
ok('feedback samles til én notifikation, indtil eleven har set den');

// Beskeder (Admin → Notifikationer)
const SEND = `select admin_besked_send($1, $2, $3, $4::bigint[]) as r`;
await fails('eva', SEND, ['Hej', null, null, [app.eva]], /Kun for mentorer/);
await fails('eva', `select admin_notifikationer()`, [], /Kun for mentorer/);
await fails('eva', `select admin_besked_slet(1)`, [], /Kun for mentorer/);
await fails(null, `select admin_notifikationer()`, [], /permission denied/);
await fails('eva', `select * from beskeder`, [], /permission denied/);
await fails('eva', `select * from besked_modtagere`, [], /permission denied/);
await fails('admin', SEND, ['  ', null, null, [app.eva]], /overskrift/);
await fails('admin', SEND, ['Hej', null, null, []], /mindst én modtager/);
await fails('admin', SEND, ['Hej', null, null, null], /mindst én modtager/);
await fails('admin', SEND, ['Hej', null, 'javascript:alert(1)', [app.eva]], /Ugyldigt link/);
await fails('admin', SEND, ['Hej', null, null, [app.eva, 9999]], /findes ikke/);
await fails('admin', SEND, ['x'.repeat(121), null, null, [app.eva]], /for lang/);
ok('kun mentorer sender og ser oversigten; ugyldige beskeder afvises');

const uden = (await db.query(`insert into applications (name, email, school, grade, parent_email) values ('Uden Konto', 'uden@example.dk', 'Skolen', '1. g', 'f@example.dk') returning id`)).rows[0].id;
await vent();
const b1 = Number(await one('admin', SEND, [' Husk mødet ', ' ', 'koncept/delelighed', [app.eva, app.eva, uden]]));
const b2 = Number(await one('admin', SEND, ['Kun til Ole', 'Hej Ole', null, [app.ole]]));
m = await mine('eva');
assert.deepEqual(m.beskeder.map(({ oprettet: _, ...x }) => x), [{ id: b1, titel: 'Husk mødet', tekst: null, link: 'koncept/delelighed' }]);
assert.ok(m.beskeder[0].oprettet > m.aabnet_at);
assert.ok(!JSON.stringify(m).includes(mail('admin'))); // afsenderen vises ikke for elever
assert.deepEqual((await mine('ole')).beskeder.map((x) => x.id), [b2]);
assert.deepEqual((await mine('ida')).beskeder, []);
ok('kun modtagerne får beskeden');

const oversigt = () => one('admin', `select admin_notifikationer() as r`);
const find = async (type, nid) => (await oversigt()).find((x) => x.type === type && Number(x.id) === nid);
let r = await find('besked', b1);
assert.deepEqual(r.modtagere.map((x) => [x.navn, x.gruppe, x.konto, x.set]), [['Eva Jensen', 'Gruppe 1', true, false], ['Uden Konto', null, false, false]]);
assert.equal(r.afsender, mail('admin'));
await vent();
await as('eva', `select notif_set(true)`); // kun Min side: klokken er ikke åbnet
assert.equal((await find('besked', b1)).modtagere[0].set, false);
await as('eva', `select notif_set(false)`);
assert.deepEqual((await find('besked', b1)).modtagere.map((x) => x.set), [true, false]);
assert.deepEqual((await find('besked', b2)).modtagere.map((x) => x.set), [false]);
await as('admin', `select admin_gruppe_flyt($1, $2)`, [app.eva, g[1]]);
assert.equal((await mine('eva')).beskeder.length, 1); // modtagerne ligger fast
await as('admin', `select admin_gruppe_flyt($1, $2)`, [app.eva, g[0]]);
const tider = (await oversigt()).map((x) => x.oprettet);
assert.deepEqual(tider, [...tider].sort().reverse());
assert.ok((await oversigt()).some((x) => x.type === 'loes' && x.gruppe === 'Gruppe 2' && x.modtagere[0].navn === 'Ole Hansen'));
assert.ok(!(await oversigt()).some((x) => x.type === 'test')); // Eva har afleveret
await db.query(`delete from r2_opened where problem_id = 'rtest-x2'`);
const t1 = (await oversigt()).find((x) => x.type === 'test');
assert.deepEqual([t1.gruppe, t1.moede_tid, t1.modtagere.length], ['Gruppe 1', '2026-12-26T12:00', 1]);
ok('oversigten viser alle slags, og hvem der har set dem');

await as('admin', `select admin_besked_slet($1)`, [b1]);
assert.deepEqual((await mine('eva')).beskeder, []);
assert.equal(await find('besked', b1), undefined);
ok('en besked kan trækkes tilbage');

console.log(`\n${passed} tests bestået`);
