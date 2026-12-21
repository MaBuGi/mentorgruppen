// Tester Runde 2-delen af supabase/schema.sql (opgaver, billed-upload i Storage, indsendelser og feedback) i PGlite.
// Kør fra GM/platform/traeningsgym/test:  node runde2.test.mjs
// Bruger test/runde2_stub.sql; findes supabase/seed_runde2.sql, tjekkes den til sidst også.
import { PGlite } from '@electric-sql/pglite';
import { existsSync, readFileSync } from 'node:fs';
import assert from 'node:assert/strict';

const read = (p) => readFileSync(new URL(p, import.meta.url), 'utf8');
const db = new PGlite();
await db.exec(read('./auth_shim.sql'));
await db.exec(read('../supabase/schema.sql'));
await db.exec(read('./auth_shim.sql')); // kan køres igen
await db.exec(read('../supabase/schema.sql'));
await db.exec(read('./runde2_stub.sql'));
await db.exec(read('./runde2_stub.sql'));

let passed = 0;
const ok = (name) => { passed++; console.log('  ✓', name); };

const users = {};
const mail = (name) => (name === 'admin' ? 'mathiasbuhlgilje@gmail.com' : `${name}@example.dk`);
for (const name of ['eva', 'otto', 'admin', 'noname']) {
  users[name] = (await db.query(`insert into auth.users (email) values ($1) returning id`, [mail(name)])).rows[0].id;
}
for (const u of ['eva', 'otto', 'admin']) {
  await db.query(`insert into profiles (user_id, display_name) values ($1, $2)`, [users[u], `Navn ${u}`]);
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
let n = 0;
const uuid = () => `00000000-0000-4000-8000-${String(++n).padStart(12, '0')}`;
const upload = async (u, folder = users[u]) => {
  const name = `${folder}/${uuid()}.jpg`;
  await as(u, `insert into storage.objects (bucket_id, name, owner_id, metadata) values ('runde2', $1, auth.uid()::text, '{"size": 250000}')`, [name]);
  return name;
};
const submit = (u, pid, imgs, note = null) => one(u, `select r2_submit($1, $2, $3) as r`, [pid, imgs, note]);

console.log('opgaver og adgang');
const b = (await db.query(`select * from storage.buckets where id = 'runde2'`)).rows[0];
assert.equal(b.public, false);
assert.ok(b.file_size_limit <= 3 * 1024 * 1024);
ok('bucket runde2 er privat med grænse på filstørrelsen');
const probs = await as('eva', `select id from r2_problems order by topic, nr`);
assert.deepEqual(probs.map((p) => p.id).sort(), ['stub/r2-a', 'stub/r2-g', 'stub/r2-k', 'stub/r2-t']);
ok('kun åbne opgaver kan ses');
await fails('eva', `select * from r2_keys`, [], /permission denied/);
await fails(null, `select * from r2_problems`, [], /permission denied/);
await fails('eva', `insert into r2_submissions (user_id, problem_id, images) values (auth.uid(), 'stub/r2-a', '{x}')`, [], /permission denied/);
await fails('eva', `update r2_submissions set verdict = 'loest'`, [], /permission denied/);
await fails('eva', `select admin_r2()`, [], /Kun for administratorer/);
await fails('eva', `select admin_r2_feedback(1, 'loest', 'fint')`, [], /Kun for administratorer/);
ok('svar/idéer, direkte skrivning og admin-funktioner er lukket for elever');

console.log('upload');
const e1 = await upload('eva');
const e2 = await upload('eva');
await fails('eva', `insert into storage.objects (bucket_id, name) values ('runde2', $1)`, [`${users.otto}/${uuid()}.jpg`], /row-level security/);
await fails('eva', `insert into storage.objects (bucket_id, name) values ('runde2', $1)`, [`${uuid()}.jpg`], /row-level security/);
await fails(null, `insert into storage.objects (bucket_id, name) values ('runde2', $1)`, [`${users.eva}/${uuid()}.jpg`], /permission denied|row-level/);
ok('man kan kun uploade i sin egen mappe');
const o1 = await upload('otto');
assert.equal((await as('eva', `select name from storage.objects`)).length, 2);
assert.equal((await as('otto', `select name from storage.objects`)).length, 1);
assert.equal((await as('admin', `select name from storage.objects`)).length, 3);
ok('elever ser kun egne billeder, admin ser alle');
await db.query(`insert into storage.objects (bucket_id, name) select 'runde2', $1 || '/' || gen_random_uuid() || '.jpg' from generate_series(1, 98)`, [users.otto]);
await upload('otto'); // nr. 100
await fails('otto', `insert into storage.objects (bucket_id, name) values ('runde2', $1)`, [`${users.otto}/${uuid()}.jpg`], /row-level security/);
ok('højst 100 billeder pr. elev');
await db.query(`delete from storage.objects where name like $1 and name <> $2`, [`${users.otto}/%`, o1]);

console.log('indsendelse');
await fails('eva', `select r2_submit('stub/r2-later', $1, null)`, [[e1]], /Ukendt opgave/);
await fails('eva', `select r2_submit('stub/r2-a', $1, null)`, [[]], /1–6 billeder/);
await fails('eva', `select r2_submit('stub/r2-a', $1, null)`, [[e1, e1]], /to gange/);
await fails('eva', `select r2_submit('stub/r2-a', $1, null)`, [[o1]], /Ugyldigt billede/);
await fails('eva', `select r2_submit('stub/r2-a', $1, null)`, [['../x.jpg']], /Ugyldigt billede/);
await fails('noname', `select r2_submit('stub/r2-a', $1, null)`, [[e1]], /Vælg et navn/);
ok('ugyldige indsendelser afvises');
const s1 = (await submit('eva', 'stub/r2-a', [e1, e2], '  Se side 2  ')).id;
const mine = await as('eva', `select * from r2_submissions`);
assert.equal(mine.length, 1);
assert.equal(mine[0].note, 'Se side 2');
assert.deepEqual(mine[0].images, [e1, e2]);
assert.equal((await as('otto', `select * from r2_submissions`)).length, 0);
ok('løsning indsendt; kun ejeren kan se den');
const e3 = await upload('eva');
await fails('eva', `select r2_submit('stub/r2-a', $1, null)`, [[e3]], /venter på feedback/);
await fails('otto', `select r2_submit('stub/r2-k', $1, null)`, [[e1]], /Ugyldigt billede/);
ok('højst én ventende løsning pr. opgave; andres billeder kan ikke bruges');

console.log('træk tilbage');
const s2 = (await submit('eva', 'stub/r2-k', [e3])).id;
assert.deepEqual(await one('eva', `select r2_withdraw($1) as r`, [s2]), [e3]);
await as('eva', `delete from storage.objects where name = $1`, [e3]);
assert.equal((await as('eva', `select * from storage.objects where name = $1`, [e3])).length, 0);
await fails('otto', `select r2_withdraw($1)`, [s1], /kan ikke trækkes tilbage/);
ok('eleven kan trække en ventende løsning tilbage og slette billederne, men ikke andres');

console.log('feedback');
const all = await one('admin', `select admin_r2() as r`);
assert.equal(all.submissions.length, 1);
assert.equal(all.submissions[0].email, 'eva@example.dk');
assert.equal(all.problems.find((p) => p.id === 'stub/r2-a').idea, '\\((a-b)^2\\ge0\\).');
ok('admin ser indsendelser med navn, e-mail og idé');
assert.deepEqual(await one('admin', `select admin_r2_storage() as r`), { files: 3, bytes: 750000 });
assert.equal((await one('eva', `select admin_r2_storage() as r`)).files, 0);
ok('admin kan se pladsforbruget');
await fails('admin', `select admin_r2_feedback($1, 'super', 'x')`, [s1], /Vælg en vurdering/);
const fb = await one('admin', `select admin_r2_feedback($1, 'delvis', $2) as r`, [s1, 'Godt! Men husk tilfældet \\(a<0\\).']);
assert.equal(fb.reviewed_by, 'Navn admin');
let row = (await as('eva', `select * from r2_submissions where id = $1`, [s1]))[0];
assert.equal(row.verdict, 'delvis');
assert.equal(row.seen_at, null);
await as('eva', `select r2_seen('stub/r2-a')`);
row = (await as('eva', `select * from r2_submissions where id = $1`, [s1]))[0];
assert.ok(row.seen_at);
await as('admin', `select admin_r2_feedback($1, 'loest', 'Rettet: fint.')`, [s1]);
row = (await as('eva', `select * from r2_submissions where id = $1`, [s1]))[0];
assert.equal(row.verdict, 'loest');
assert.equal(row.seen_at, null);
ok('feedback gemmes, eleven markerer den som set, og rettet feedback er ny igen');
await fails('eva', `select r2_withdraw($1)`, [s1], /kan ikke trækkes tilbage/);
await as('eva', `delete from storage.objects where name = $1`, [e1]);
assert.equal((await as('eva', `select * from storage.objects where name = $1`, [e1])).length, 1);
ok('løsninger og billeder med feedback kan ikke slettes af eleven');
const e4 = await upload('eva');
await submit('eva', 'stub/r2-a', [e4]);
ok('ny løsning kan indsendes, når der er givet feedback');
assert.deepEqual(await one('admin', `select admin_r2_delete($1) as r`, [s1]), [e1, e2]);
await as('admin', `delete from storage.objects where name = any($1)`, [[e1, e2]]);
assert.equal((await as('eva', `select * from r2_submissions`)).length, 1);
assert.equal((await as('eva', `select * from storage.objects`)).length, 1);
ok('admin kan slette en indsendelse og dens billeder');

console.log('LaTeX skrevet af eleven');
const tex = (u, pid, t, imgs = []) => one(u, `select r2_submit($1, $2, null, $3) as r`, [pid, imgs, t]);
await fails('otto', `select r2_submit('stub/r2-t', '{}', null, E' \n ')`, [], /skriv løsningen i LaTeX/);
await fails('otto', `select r2_submit('stub/r2-t', '{}', null)`, [], /Indsend 1–6 billeder/);
await fails('otto', `select r2_submit('stub/r2-t', '{}', null, $1)`, ['x'.repeat(50001)], /for lang/);
const { id: t1 } = await tex('otto', 'stub/r2-t', 'Lad $a=1$.\n');
assert.deepEqual((await as('otto', `select tex, images, latex from r2_submissions where id = $1`, [t1]))[0], { tex: 'Lad $a=1$.', images: [], latex: null });
assert.equal((await as('eva', `select * from r2_submissions where id = $1`, [t1])).length, 0);
await fails('otto', `select r2_submit('stub/r2-t', '{}', null, 'igen')`, [], /venter på feedback/);
assert.equal((await one('admin', `select admin_r2() as r`)).submissions.find((s) => s.id === t1).tex, 'Lad $a=1$.');
const besked = (await db.query(`select r2_notification($1) as r`, [t1])).rows[0].r;
assert.ok(JSON.stringify(besked).includes('skrevet i LaTeX') || besked.messages.length === 0);
assert.deepEqual(await one('otto', `select r2_withdraw($1) as r`, [t1]), []);
const { id: t2 } = await tex('otto', 'stub/r2-t', 'Se figuren.', [await upload('otto')]);
await as('admin', `select admin_r2_feedback($1, 'delvis', 'Næsten')`, [t2]);
await tex('otto', 'stub/r2-t', 'Ny version.');
ok('LaTeX kan indsendes uden eller med billeder, ses af mentoren, trækkes tilbage og sendes igen efter feedback');

const seedFile = new URL('../supabase/seed_runde2.sql', import.meta.url);
if (existsSync(seedFile)) {
  console.log('seed_runde2.sql');
  const seed = readFileSync(seedFile, 'utf8');
  await db.exec(seed);
  await db.exec(seed);
  const cnt = (await db.query(`select topic, count(*)::int n from r2_problems where id like 'r2/%' group by topic order by topic`)).rows;
  assert.deepEqual(cnt.map((r) => r.topic), ['algebra', 'geometri', 'kombinatorik', 'talteori']);
  assert.ok(cnt.every((r) => r.n >= 3));
  assert.equal((await as('eva', `select * from r2_submissions`)).length, 1);
  ok(`den rigtige seed kan køres to gange (${cnt.map((r) => `${r.topic} ${r.n}`).join(', ')}); løsninger bevares`);
}

console.log(`\n${passed} tests bestået`);
