// Tester udbakken (personlige mails, fx mødetider) i supabase/schema.sql i PGlite.
// Kør:  node udbakke.test.mjs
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
const mail = (n) => (n === 'admin' ? 'mathiasbuhlgilje@gmail.com' : `${n}@example.dk`);
for (const n of ['eva', 'admin']) users[n] = (await db.query(`insert into auth.users (email) values ($1) returning id`, [mail(n)])).rows[0].id;
async function as(user, sql, params = []) {
  return db.transaction(async (tx) => {
    const claims = user ? { sub: users[user], email: mail(user), role: 'authenticated' } : {};
    await tx.query(`select set_config('request.jwt.claims', $1, true)`, [JSON.stringify(claims)]);
    await tx.exec(`set local role ${user ? 'authenticated' : 'anon'}`);
    return (await tx.query(sql, params)).rows;
  });
}
const one = async (u, sql, params = []) => (await as(u, sql, params))[0].r;
const token = (await db.query(`select mail_token from apply_settings`)).rows[0].mail_token;
await one(null, `select apply($1, $2, $3, $4, $5, $6) as r`, ['Eva Jensen', 'eva@example.dk', 'Odense Katedralskole', '1. g', 'far@example.dk', 'Løse opgave 3']);
const eva = (await db.query(`select id from applications`)).rows[0].id;
const m = (id, emne = 'Din gruppe') => ({ application_id: id, emne, html: '<p>hej</p>', tekst: 'hej' });
const send = (u, mails, kopi = true) => one(u, `select admin_udbakke_send('moedetider', $1::jsonb, $2) as r`, [JSON.stringify(mails), kopi]);

await assert.rejects(() => send('eva', [m(eva)]), /Kun for administratorer/);
await assert.rejects(() => as(null, `select admin_udbakke('moedetider')`), /permission denied/);
ok('kun admins kan lægge mails i udbakken og se status');

assert.equal(await send('admin', [m(eva), m(null)]), 2);
let koe = await one(null, `select udbakke_koe($1) as r`, [token]);
assert.equal(koe.length, 2);
const [e, t] = [koe.find((x) => x.til === 'eva@example.dk'), koe.find((x) => x.til === mail('admin'))];
assert.equal(e.cc, 'far@example.dk');
assert.equal(t.cc, null);
assert.equal(t.emne, '[TEST] Din gruppe');
ok('modtager og kopi kommer fra ansøgningen; testmail går til admin selv uden kopi');

assert.equal(await send('admin', [m(eva, 'Ny')], false), 1);
koe = await one(null, `select udbakke_koe($1) as r`, [token]);
assert.equal(koe.filter((x) => x.til === 'eva@example.dk').length, 1);
assert.equal(koe.find((x) => x.til === 'eva@example.dk').emne, 'Ny');
assert.equal(koe.find((x) => x.til === 'eva@example.dk').cc, null);
ok('en ny usendt mail til samme elev erstatter den gamle');

await assert.rejects(() => one(null, `select udbakke_koe('forkert') as r`), /Forkert mail_token/);
for (const x of koe) await one(null, `select udbakke_sendt($1, $2, $3) as r`, [token, x.id, x.til.startsWith('eva') ? null : 'kvote']);
assert.deepEqual(await one(null, `select udbakke_koe($1) as r`, [token]), []);
const st = await one('admin', `select admin_udbakke('moedetider') as r`);
assert.equal(st.length, 2);
assert.ok(st.find((x) => x.application_id === eva).sendt_at);
assert.equal(st.find((x) => x.application_id === null).fejl, 'kvote');
ok('kvittering: sendt/fejl, og status viser den nyeste pr. elev');

await assert.rejects(() => as('admin', `select * from mail_udbakke`), /permission denied/);
ok('tabellen kan ikke læses direkte');
console.log(`\n${passed} tests bestået`);
