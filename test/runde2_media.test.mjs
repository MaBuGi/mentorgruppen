// Tester Runde 2-hint (r2_hint, r2_hints, hint_at i admin_r2) og læsereglerne for videoerne i bucket 'r2_media'.
// Kør fra GM/platform/traeningsgym/test:  node runde2_media.test.mjs
import { PGlite } from '@electric-sql/pglite';
import { readFileSync } from 'node:fs';
import assert from 'node:assert/strict';

const read = (p) => readFileSync(new URL(p, import.meta.url), 'utf8');
const db = new PGlite();
await db.exec(read('./auth_shim.sql'));
await db.exec(read('../supabase/schema.sql'));
await db.exec(read('../supabase/schema.sql')); // kan køres igen
await db.exec(read('./runde2_stub.sql'));

let passed = 0;
const ok = (name) => { passed++; console.log('  ✓', name); };

const users = {};
const mail = (name) => (name === 'admin' ? 'mathiasbuhlgilje@gmail.com' : `${name}@example.dk`);
for (const name of ['eva', 'otto', 'admin']) {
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

console.log('hint');
assert.equal(await one('eva', `select r2_hint('stub/r2-a') as r`), '\\((a-b)^2\\ge0\\).');
await one('eva', `select r2_hint('stub/r2-a') as r`); // to gange: stadig én række, første tidspunkt bevares
const mine = await as('eva', `select * from r2_hints`);
assert.equal(mine.length, 1);
assert.equal(mine[0].problem_id, 'stub/r2-a');
assert.equal((await as('otto', `select * from r2_hints`)).length, 0);
ok('r2_hint giver idéen og logger første brug; eleven ser kun sine egne hint');
await db.query(`insert into r2_keys (problem_id, answer, idea) values ('stub/r2-later', null, 'Hemmeligt hint')`);
await fails('eva', `select r2_hint('stub/r2-later')`, [], /Ukendt opgave/);
await fails('eva', `select r2_hint('findes/ikke')`, [], /Ukendt opgave/);
await fails('eva', `select r2_hint('stub/r2-k')`, [], /intet hint/);
await fails(null, `select r2_hint('stub/r2-a')`, [], /permission denied/);
assert.equal((await as('eva', `select * from r2_hints`)).length, 1);
ok('intet hint for lukkede opgaver, ukendte opgaver, opgaver uden idé eller uden login');
await fails('eva', `insert into r2_hints (user_id, problem_id) values (auth.uid(), 'stub/r2-k')`, [], /permission denied/);
await fails('eva', `delete from r2_hints`, [], /permission denied/);
ok('eleven kan ikke selv skrive i eller slette fra r2_hints');

// hint_at ved indsendelser i admin_r2
const img = `${users.eva}/00000000-0000-4000-8000-000000000001.jpg`;
await as('eva', `insert into storage.objects (bucket_id, name, owner_id) values ('runde2', $1, auth.uid()::text)`, [img]);
const sid = (await one('eva', `select r2_submit('stub/r2-a', $1, null) as r`, [[img]])).id;
const img2 = `${users.otto}/00000000-0000-4000-8000-000000000002.jpg`;
await as('otto', `insert into storage.objects (bucket_id, name, owner_id) values ('runde2', $1, auth.uid()::text)`, [img2]);
await one('otto', `select r2_submit('stub/r2-a', $1, null) as r`, [[img2]]);
const adm = await one('admin', `select admin_r2() as r`);
const byUser = Object.fromEntries(adm.submissions.map((s) => [s.user_id, s]));
assert.ok(byUser[users.eva].hint_at);
assert.equal(byUser[users.otto].hint_at, null);
ok('admin_r2 viser hint_at ved løsninger, hvor eleven har brugt hint');

console.log('videoer');
const bucket = (await db.query(`select * from storage.buckets where id = 'r2_media'`)).rows[0];
assert.equal(bucket.public, false);
assert.deepEqual(bucket.allowed_mime_types, ['video/mp4']);
ok('bucket r2_media er privat og tager kun mp4');
assert.equal(await one('eva', `select r2_media_problem('2023-24_runde2-1/opgave.mp4') as r`), 'r2/2023-24/runde2-1');
ok('slug -> opgave-id: 2023-24_runde2-1 -> r2/2023-24/runde2-1');
// To opgaver med rigtige r2/-id'er (én åben, én der åbner senere), så stierne ser ud som i produktion.
await db.exec(`insert into r2_problems (id, topic, nr, source, text, opens_at) values
  ('r2/2099-00/runde2-1', 'algebra', 5, 'Test', 'x', now() - interval '1 day'),
  ('r2/2099-00/finale-2', 'algebra', 6, 'Test (senere)', 'x', now() + interval '3 days')`);
const files = ['2099-00_runde2-1/opgave.mp4', '2099-00_runde2-1/loesning.mp4', '2099-00_finale-2/opgave.mp4', '2099-00_finale-2/loesning.mp4'];
for (const f of files) await db.query(`insert into storage.objects (bucket_id, name) values ('r2_media', $1)`, [f]);
const visible = async (u) => (await as(u, `select name from storage.objects where bucket_id = 'r2_media' order by name`)).map((r) => r.name);
assert.deepEqual(await visible('eva'), ['2099-00_runde2-1/opgave.mp4']);
assert.deepEqual(await visible(null), []);
ok('opgave-animationen kan kun læses, når opgaven er åben, og kun af indloggede');
const pid = 'r2/2099-00/runde2-1';
const img3 = `${users.eva}/00000000-0000-4000-8000-000000000003.jpg`;
await as('eva', `insert into storage.objects (bucket_id, name, owner_id) values ('runde2', $1, auth.uid()::text)`, [img3]);
const s3 = (await one('eva', `select r2_submit($1, $2, null) as r`, [pid, [img3]])).id;
assert.deepEqual(await visible('eva'), ['2099-00_runde2-1/opgave.mp4']);
ok('løsningsvideoen er lukket, mens løsningen venter på feedback');
await as('admin', `select admin_r2_feedback($1, 'ikke', 'Prøv igen')`, [s3]);
assert.deepEqual(await visible('eva'), ['2099-00_runde2-1/loesning.mp4', '2099-00_runde2-1/opgave.mp4']);
assert.deepEqual(await visible('otto'), ['2099-00_runde2-1/opgave.mp4']);
ok('efter feedback kan eleven (og kun eleven) se løsningsvideoen – også ved "ikke løst endnu"');
assert.equal((await visible('admin')).length, 4);
ok('administratorer kan se alle videoer');
await fails('eva', `insert into storage.objects (bucket_id, name) values ('r2_media', '2099-00_runde2-1/loesning2.mp4')`, [], /row-level security/);
await as('eva', `delete from storage.objects where bucket_id = 'r2_media'`);
await as('eva', `update storage.objects set name = 'x/opgave.mp4' where bucket_id = 'r2_media'`);
assert.equal((await db.query(`select count(*)::int n from storage.objects where bucket_id = 'r2_media' and name like '2099-00_%'`)).rows[0].n, 4);
ok('elever kan hverken uploade, ændre eller slette videoer');
await as('admin', `select admin_r2_delete($1)`, [s3]);
assert.deepEqual(await visible('eva'), ['2099-00_runde2-1/opgave.mp4']);
ok('slettes løsningen med feedback, lukker løsningsvideoen igen');

console.log('koncept-videoer');
assert.equal(await one('eva', `select r2_media_allowed('koncept/pascal/del1.mp4') as r`), true);
assert.equal(await one('eva', `select r2_media_allowed('koncept/pascal/../x.mp4') as r`), false);
assert.equal(await one('eva', `select r2_media_allowed('koncept/pascal/del1.png') as r`), false);
assert.equal((await db.query(`select r2_media_allowed('koncept/pascal/del1.mp4') as r`)).rows[0].r, false); // ikke logget ind
ok('koncept-videoer (koncept/<id>/<navn>.mp4) kan ses af alle indloggede, ikke af andre');

console.log(`\n${passed} tests bestået`);
