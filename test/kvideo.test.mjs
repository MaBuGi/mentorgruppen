// Tester Koncepter-videoerne og kommentarerne i supabase/schema.sql i PGlite.
// Kør:  node kvideo.test.mjs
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
const mail = (n) => (n === 'admin' ? 'mathiasbuhlgilje@gmail.com' : `${n}@example.dk`);
for (const n of ['eva', 'ib', 'admin']) users[n] = (await db.query(`insert into auth.users (email) values ($1) returning id`, [mail(n)])).rows[0].id;
async function as(user, sql, params = []) {
  return db.transaction(async (tx) => {
    const claims = user ? { sub: users[user], email: mail(user), role: 'authenticated' } : {};
    await tx.query(`select set_config('request.jwt.claims', $1, true)`, [JSON.stringify(claims)]);
    await tx.exec(`set local role ${user ? 'authenticated' : 'anon'}`);
    return (await tx.query(sql, params)).rows;
  });
}
const one = async (u, sql, params = []) => (await as(u, sql, params))[0].r;
await as('eva', `insert into profiles (user_id, display_name) values (auth.uid(), 'Eva')`);
const op = (await db.query(`select id, concept from r2_problems where concept is not null order by nr limit 1`)).rows[0];

const video = (x = {}) => JSON.stringify({ koncept: op.concept, titel: 'Test', fil: 'a.mp4', miniature: 'a.jpg', varighed: 12.5, opgaver: [op.id], ...x });
const gem = (u, id, x) => one(u, `select admin_kvideo_gem($1, $2::jsonb) as r`, [id, video(x)]);
const fil = (u, navn) => as(u, `insert into storage.objects (bucket_id, name) values ('koncept_video', $1)`, [navn]);

await assert.rejects(() => gem('eva', null), /Kun for mentorer/);
await assert.rejects(() => gem(null, null), /permission denied/);
await assert.rejects(() => as('eva', `insert into k_videoer (koncept, titel, fil, varighed) values ('x', 'x', 'x', 1)`), /permission denied/);
await assert.rejects(() => fil('eva', 'b.mp4'), /row-level security/);
ok('elever kan ikke oprette videoer eller lægge filer op');

const id = await gem('admin', null);
await fil('admin', 'a.mp4'); await fil('admin', 'a.jpg'); await fil('admin', 'loes.mp4');
const ser = (u) => as(u, `select id from k_videoer`);
const filer = (u) => as(u, `select name from storage.objects where bucket_id = 'koncept_video' order by name`);
assert.equal((await ser('eva')).length, 0);
assert.equal((await filer('eva')).length, 0);
assert.equal((await ser('admin')).length, 1);
await assert.rejects(() => as(null, `select id from k_videoer`), /permission denied/);
ok('nye videoer er skjult for elever, filen også');

await assert.rejects(() => one('eva', `select kvideo_kommenter($1, 'hej', false) as r`, [id]), /findes ikke/);
await gem('admin', id, { synlig: true });
assert.equal((await ser('eva')).length, 1);
assert.deepEqual((await filer('eva')).map((x) => x.name), ['a.jpg', 'a.mp4']);
ok('synlig: eleven ser videoen og kun dens filer');
await assert.rejects(() => gem('admin', id, { opgaver: ['findes-ikke'] }), /hører ikke til konceptet/);
await assert.rejects(() => gem('admin', id, { loeser: ['findes-ikke'] }), /hører ikke til konceptet/);
ok('opgaverne skal høre til konceptet');
await gem('admin', id, { synlig: true, loeser: [op.id] });
assert.deepEqual((await as('eva', `select loeser from k_videoer`))[0].loeser, [op.id]);
await gem('admin', id, { synlig: true }); // en ældre udgave af siden sender ikke feltet
assert.deepEqual((await as('eva', `select loeser from k_videoer`))[0].loeser, []);
ok('loeser: opgaverne, videoen er løsningen på');

const skriv = (u, t, a) => as(u, `select kvideo_kommenter($1, $2, $3)`, [id, t, a]);
const liste = (u) => one(u, `select kvideo_kommentarer($1) as r`, [id]);
await skriv('eva', 'Med navn', false);
await skriv('eva', 'Uden navn', true);
await assert.rejects(() => skriv('eva', '   ', true), /1–2000/);
await assert.rejects(() => skriv(null, 'x', true), /permission denied/);
assert.deepEqual((await liste('ib')).map((c) => [c.tekst, c.navn, c.min]), [['Med navn', 'Eva', false]]);
assert.deepEqual((await liste('eva')).map((c) => [c.tekst, c.min]), [['Med navn', true]]);
const m = await liste('admin');
assert.equal(m.length, 2);
assert.equal(m.find((c) => c.anonym).navn, null);
ok('kommentarer med navn ses af alle, anonyme kun af mentorer og uden navn');

const raa = (await db.query(`select *, oprettet = date_trunc('day', oprettet) as kun_dato from k_video_kommentarer where tekst = 'Uden navn'`)).rows[0];
assert.equal(raa.user_id, null);
assert.equal(raa.kun_dato, true);
assert.ok(!JSON.stringify(raa).includes(users.eva));
await assert.rejects(() => as('admin', `select * from k_video_kommentarer`), /permission denied/);
ok('databasen gemmer ikke, hvem der skrev en anonym kommentar');

const evas = m.find((c) => !c.anonym).id, anon = m.find((c) => c.anonym).id;
await assert.rejects(() => as('ib', `select kvideo_kommentar_slet($1)`, [evas]), /kan ikke slettes/);
await assert.rejects(() => as('eva', `select kvideo_kommentar_slet($1)`, [anon]), /kan ikke slettes/);
await as('eva', `select kvideo_kommentar_slet($1)`, [evas]);
await as('admin', `select kvideo_kommentar_slet($1)`, [anon]);
assert.equal((await liste('admin')).length, 0);
ok('eleven sletter kun sine egne; mentorer alle');

for (let i = 0; i < 50; i++) await skriv('ib', `a${i}`, true);
await assert.rejects(() => skriv('eva', 'x', true), /i morgen/);
ok('grænse for anonyme kommentarer pr. video pr. dag');

const visning = (u, dele, v = id) => as(u, `select kvideo_visning($1, $2)`, [v, dele]);
const visninger = () => one('admin', `select admin_kvideo_visninger() as r`);
await assert.rejects(() => visning(null, 0), /permission denied/);
await assert.rejects(() => visning('eva', 1024), /check constraint/);
await assert.rejects(() => as('eva', `select admin_kvideo_visninger()`), /Kun for mentorer/);
await assert.rejects(() => as('eva', `select * from k_video_visninger`), /permission denied/);
assert.deepEqual(await visninger(), []);
await visning('eva', 0); await visning('ib', 0b0001111111); await visning('admin', 1023);
assert.deepEqual(await visninger(), [{ video_id: id, startet: 2, faerdig: 0 }]);
await visning('eva', 0b0000011111); await visning('eva', 0b1110000000); // set over to gange: 8 dele i alt
await visning('eva', 0); // starter den igen
assert.deepEqual(await visninger(), [{ video_id: id, startet: 2, faerdig: 1 }]);
ok('visninger: hver elev tæller én gang, delene lægges sammen, og mentorer tæller ikke med');
const skjult = await gem('admin', null, { fil: 'skjult.mp4' });
await visning('eva', 1023, skjult); await visning('eva', 1023, 999999);
assert.equal((await visninger()).length, 1);
await one('admin', `select admin_kvideo_slet($1) as r`, [skjult]);
ok('visninger af skjulte videoer gemmes ikke');

await assert.rejects(() => one('eva', `select admin_kvideo_slet($1) as r`, [id]), /Kun for mentorer/);
assert.deepEqual(await one('admin', `select admin_kvideo_slet($1) as r`, [id]), ['a.mp4', 'a.jpg']);
assert.equal((await db.query(`select count(*)::int n from k_video_kommentarer`)).rows[0].n, 0);
assert.equal((await db.query(`select count(*)::int n from k_video_visninger`)).rows[0].n, 0);
ok('sletning tager kommentarerne og visningerne med og returnerer filerne');
console.log(`\n${passed} tests bestået`);
