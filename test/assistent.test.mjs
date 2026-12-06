// Tester rollerne admin/assistent, mail-notifikationen ved nye Runde 2-løsninger og LaTeX-cachen i PGlite.
// Kør fra GM/platform/traeningsgym/test:  node assistent.test.mjs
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
for (const name of ['eva', 'otto', 'admin', 'ida', 'bo']) {
  users[name] = (await db.query(`insert into auth.users (email) values ($1) returning id`, [mail(name)])).rows[0].id;
  await db.query(`insert into profiles (user_id, display_name) values ($1, $2)`, [users[name], `Navn ${name}`]);
}
async function as(user, sql, params = []) {
  return db.transaction(async (tx) => {
    await tx.query(`select set_config('request.jwt.claims', $1, true)`,
      [JSON.stringify({ sub: users[user], email: mail(user), role: 'authenticated' })]);
    await tx.exec(`set local role authenticated`);
    return (await tx.query(sql, params)).rows;
  });
}
const one = async (u, sql, params = []) => (await as(u, sql, params))[0].r;
const fails = (u, sql, params, pattern) => assert.rejects(() => as(u, sql, params), pattern);
let n = 0;
const upload = async (u) => {
  const name = `${users[u]}/00000000-0000-4000-8000-${String(++n).padStart(12, '0')}.jpg`;
  await as(u, `insert into storage.objects (bucket_id, name, owner_id) values ('runde2', $1, auth.uid()::text)`, [name]);
  return name;
};
const submit = async (u, pid) => (await one(u, `select r2_submit($1, $2, null) as r`, [pid, [await upload(u)]])).id;

console.log('roller');
assert.deepEqual(await one('admin', `select my_staff() as r`), { role: 'admin', topics: null, notify: false });
assert.equal(await one('eva', `select my_staff() as r`), null);
await fails('eva', `select admin_set_staff('x@y.dk', 'assistent', null, null)`, [], /Kun for administratorer/);
await as('admin', `select admin_set_staff('  IDA@example.dk ', 'assistent', '{algebra,talteori}', null)`);
await as('admin', `select admin_set_staff('bo@example.dk', 'assistent', null, null)`);
assert.deepEqual(await one('ida', `select my_staff() as r`), { role: 'assistent', topics: ['algebra', 'talteori'], notify: true });
assert.equal(await one('ida', `select is_admin() as r`), true);
assert.equal(await one('ida', `select is_owner() as r`), false);
ok('admin kan gøre en bruger til assistent; assistenten har admin-adgang, men er ikke admin');
await fails('ida', `select admin_set_staff('x@y.dk', 'admin', null, null)`, [], /Kun for administratorer/);
await fails('ida', `select admin_remove_staff('bo@example.dk')`, [], /Kun for administratorer/);
await fails('ida', `select admin_staff()`, [], /Kun for administratorer/);
await fails('eva', `select * from admins`, [], /permission denied/);
ok('assistenter kan ikke ændre holdet');
await fails('admin', `select admin_set_staff('nej', 'assistent', null, null)`, [], /Ugyldig e-mail/);
await fails('admin', `select admin_set_staff('a@b.dk', 'gud', null, null)`, [], /Ukendt rolle/);
await fails('admin', `select admin_set_staff('a@b.dk', 'assistent', '{biologi}', null)`, [], /Ukendt emne/);
await fails('admin', `select admin_set_staff('a@b.dk', 'assistent', '{}', null)`, [], /Ukendt emne/);
await fails('admin', `select admin_remove_staff($1)`, [mail('admin')], /dig selv/);
await fails('admin', `select admin_set_staff($1, 'assistent', null, null)`, [mail('admin')], /egen admin-rolle/);
ok('ugyldige roller, emner og e-mails afvises; man kan ikke fjerne sig selv eller sin egen admin-rolle');
const staff = await one('admin', `select admin_staff() as r`);
const ida = staff.find((s) => s.email === 'ida@example.dk');
assert.equal(ida.name, 'Navn ida');
assert.equal(ida.notify, true);
assert.ok(staff.find((s) => s.email === mail('admin')).me);
ok('admin ser holdet med navne');

console.log('assistenten retter');
const s1 = await submit('eva', 'stub/r2-a');
const all = await one('ida', `select admin_r2() as r`);
assert.equal(all.submissions.length, 1);
await as('ida', `select admin_r2_feedback($1, 'loest', 'Flot')`, [s1]);
assert.equal((await as('eva', `select reviewed_by from r2_submissions where id = $1`, [s1]))[0].reviewed_by, 'Navn ida');
ok('assistenten ser løsninger og giver feedback under eget navn');

console.log('notifikation');
await submit('eva', 'stub/r2-k');             // kombinatorik
const s3 = await submit('otto', 'stub/r2-a'); // algebra
await submit('otto', 'stub/r2-t');            // talteori
let note = (await db.query(`select r2_notification($1) as r`, [s3])).rows[0].r;
assert.deepEqual(note.messages.map((m) => m.to), ['bo@example.dk', 'ida@example.dk']);
const toIda = note.messages.find((m) => m.to === 'ida@example.dk');
assert.match(toIda.subject, /Algebra 1 fra Navn otto/);
assert.match(toIda.text, /Du har nu 2 løsninger at rette: Algebra 1, Talteori 1\./);
assert.match(toIda.text, new RegExp(`#admin/r2/${s3}\\b`));
assert.match(note.messages.find((m) => m.to === 'bo@example.dk').text, /Du har nu 3 løsninger at rette/);
ok('mail til assistenter, hvis emnet passer, med antal og liste over ventende opgaver');
await as('admin', `select staff_set_notify(true)`);
await as('bo', `select staff_set_notify(false)`);
note = (await db.query(`select r2_notification($1) as r`, [s3])).rows[0].r;
assert.deepEqual(note.messages.map((m) => m.to), ['ida@example.dk', mail('admin')].sort());
await fails('eva', `select staff_set_notify(true)`, [], /Kun for administratorer og assistenter/);
await fails('eva', `select r2_notification(1)`, [], /permission denied/);
ok('mails kan slås til/fra pr. person; elever kan hverken det eller læse notifikationer');
const before = await submit('eva', 'stub/r2-g'); // uden pg_net og Vault: indsendelsen virker, der sendes intet
await db.exec(`
  create schema net;
  create table net.calls (url text, body jsonb, headers jsonb);
  create function net.http_post(url text, body jsonb, headers jsonb) returns bigint language sql
    as $$ insert into net.calls values (url, body, headers); select 1::bigint $$;
  create schema vault;
  create table vault.decrypted_secrets (name text, decrypted_secret text);
  insert into vault.decrypted_secrets values ('r2_notify_url', 'https://x.supabase.co/functions/v1/notify'), ('r2_notify_secret', 'hemmelig');`);
const s5 = (await one('otto', `select r2_withdraw($1) as r`, [s3]), await submit('otto', 'stub/r2-a'));
const calls = (await db.query(`select * from net.calls`)).rows;
assert.equal(calls.length, 1);
assert.equal(calls[0].url, 'https://x.supabase.co/functions/v1/notify');
assert.equal(calls[0].headers['x-notify-secret'], 'hemmelig');
assert.equal(calls[0].body.submission, s5);
assert.ok(before < s5);
await db.exec(`drop function net.http_post(text, jsonb, jsonb); create function net.http_post(url text, body jsonb, headers jsonb)
  returns bigint language plpgsql as $$ begin raise exception 'nede'; end $$;`);
await submit('eva', 'stub/r2-t');
ok('triggeren sender notifikationen med pg_net; en fejl i pg_net stopper aldrig en indsendelse');
await fails('ida', `select staff_unsubscribe('ida@example.dk')`, [], /permission denied/);
const unsub = await db.transaction(async (tx) => {
  await tx.exec(`set local role service_role`);
  return (await tx.query(`select staff_unsubscribe('  IDA@example.dk') as r`)).rows[0].r;
});
assert.equal(unsub, true);
assert.equal((await one('ida', `select my_staff() as r`)).notify, false);
assert.deepEqual((await db.query(`select r2_notification($1) as r`, [s5])).rows[0].r.messages.map((m) => m.to), [mail('admin')]);
await as('ida', `select staff_set_notify(true)`);
assert.equal((await one('ida', `select my_staff() as r`)).notify, true);
ok('assistenten kan afmelde mails med linket i mailen (kun via Edge Function) og tilmelde sig igen');
await as('admin', `select admin_remove_staff('bo@example.dk')`);
assert.equal(await one('bo', `select is_admin() as r`), false);
ok('admin kan fjerne en assistent');

console.log('LaTeX');
await fails('eva', `select admin_r2_latex_job($1)`, [s5], /Kun for administratorer/);
await fails('eva', `select admin_r2_save_latex($1, 'x', null)`, [s5], /Kun for administratorer/);
const job = await one('ida', `select admin_r2_latex_job($1) as r`, [s5]);
assert.equal(job.images.length, 1);
assert.equal(job.latex, null);
assert.ok(job.problem.length > 0);
await as('ida', `select admin_r2_save_latex($1, $2, $3)`, [s5, 'Lad $a=1$.', { model: 'm', input_tokens: 1700, output_tokens: 900, cost_usd: 0.025 }]);
const again = await one('admin', `select admin_r2_latex_job($1) as r`, [s5]);
assert.equal(again.latex, 'Lad $a=1$.');
assert.equal(again.latex_meta.output_tokens, 900);
await as('ida', `select admin_r2_save_latex($1, $2, null)`, [s5, 'Lad $a=2$.']); // rettet i hånden: meta bevares
const row = (await one('admin', `select admin_r2() as r`)).submissions.find((s) => s.id === s5);
assert.equal(row.latex, 'Lad $a=2$.');
assert.equal(row.latex_meta.output_tokens, 900);
assert.deepEqual(await one('admin', `select admin_r2_ai_usage() as r`), { conversions: 1, input_tokens: 1700, output_tokens: 900, cost_usd: 0.025 });
await fails('ida', `select admin_r2_latex_job(999999)`, [], /findes ikke/);
ok('LaTeX gemmes én gang pr. løsning og kan rettes; forbruget summeres; elever har ikke adgang');

// LaTeX-workeren (Claude Code på en PC): kø med signerede links, workerens nøgle, gem/fejl.
async function anon(sql, params = []) {
  return db.transaction(async (tx) => {
    await tx.query(`select set_config('request.jwt.claims', '{}', true)`);
    await tx.exec(`set local role anon`);
    return (await tx.query(sql, params)).rows;
  });
}
const anonOne = async (sql, params = []) => (await anon(sql, params))[0].r;
await db.query(`insert into latex_worker (token_hash) values (encode(sha256(convert_to('hemmelig', 'UTF8')), 'hex'))`);
await fails('eva', `select admin_r2_request_latex($1, $2)`, [s5, ['https://x/1']], /Kun for administratorer/);
await fails('ida', `select admin_r2_request_latex($1, $2)`, [s5, []], /Ugyldige billedlinks/);
await fails('ida', `select admin_r2_request_latex($1, $2)`, [s5, ['javascript:alert(1)']], /Ugyldige billedlinks/);
const queued = await one('ida', `select admin_r2_request_latex($1, $2) as r`, [s5, ['https://x/1']]);
assert.equal(queued.worker_seen, null); // workeren har aldrig spurgt
await assert.rejects(() => anon(`select latex_worker_jobs('forkert')`), /Ugyldig worker-nøgle/);
for (const t of ['r2_latex_queue', 'latex_worker']) { // RLS uden politikker: ingen direkte adgang
  const rows = await anon(`select * from ${t}`).catch((e) => (/permission denied/.test(e.message) ? [] : Promise.reject(e)));
  assert.deepEqual(rows, []);
}
await assert.rejects(() => anon(`select latex_worker_check('hemmelig')`), /permission denied/);
assert.equal(await anonOne(`select latex_worker_pending('hemmelig') as r`), 1);
const jobs = await anonOne(`select latex_worker_jobs('hemmelig') as r`);
assert.deepEqual(await anonOne(`select latex_worker_jobs('hemmelig') as r`), []); // taget: en anden worker får det ikke
assert.equal(await anonOne(`select latex_worker_pending('hemmelig') as r`), 0);
assert.deepEqual(jobs.map((j) => [j.id, j.urls]), [[s5, ['https://x/1']]]);
assert.ok(jobs[0].problem.length > 0);
let q5 = (await one('admin', `select admin_r2() as r`)).submissions.find((s) => s.id === s5).latex_queue;
assert.ok(q5.worker_seen && q5.claimed_at && !q5.error);
await db.query(`update r2_latex_queue set claimed_at = now() - interval '11 minutes'`); // workeren døde undervejs
assert.equal((await anonOne(`select latex_worker_jobs('hemmelig') as r`)).length, 1); // så tages jobbet igen
await anon(`select latex_worker_fail('hemmelig', $1, 'Billedlinkene er udløbet.')`, [s5]);
assert.deepEqual(await anonOne(`select latex_worker_jobs('hemmelig') as r`), []); // fejlede job tages ikke igen
q5 = (await one('admin', `select admin_r2() as r`)).submissions.find((s) => s.id === s5).latex_queue;
assert.equal(q5.error, 'Billedlinkene er udløbet.');
await as('ida', `select admin_r2_request_latex($1, $2)`, [s5, ['https://x/2']]); // "Prøv igen" nulstiller fejlen
assert.equal((await anonOne(`select latex_worker_jobs('hemmelig') as r`)).length, 1);
await anon(`select latex_worker_save('hemmelig', $1, ' Lad $a=3$. ', $2)`, [s5, { model: 'opus (Claude Code)', input_tokens: 4000, output_tokens: 300, cost_usd: 0 }]);
const done = (await one('admin', `select admin_r2() as r`)).submissions.find((s) => s.id === s5);
assert.equal(done.latex, 'Lad $a=3$.');
assert.equal(done.latex_meta.model, 'opus (Claude Code)');
assert.ok(done.latex_meta.at);
assert.equal(done.latex_queue, null);
await assert.rejects(() => anon(`select latex_worker_save('forkert', $1, 'x', null)`, [s5]), /Ugyldig worker-nøgle/);
ok('LaTeX-workeren: kun admins sætter i kø, kun med den rigtige nøgle hentes/gemmes; fejl vises og kan prøves igen');

console.log('Alpha');
assert.equal(await one('otto', `select is_alpha() as r`), false);
await fails('otto', `select admin_set_alpha('otto@example.dk', true)`, [], /Kun for administratorer/);
await fails('ida', `select admin_set_alpha('otto@example.dk', true)`, [], /Kun for administratorer/); // assistent
await fails('ida', `select admin_alpha()`, [], /Kun for administratorer/);
await fails('admin', `select admin_set_alpha('nej', true)`, [], /Ugyldig e-mail/);
await as('admin', `select admin_set_alpha('  OTTO@example.dk ', true)`);
await as('admin', `select admin_set_alpha('otto@example.dk', true)`); // to gange er ufarligt
assert.equal(await one('otto', `select is_alpha() as r`), true);
assert.deepEqual((await one('admin', `select admin_alpha() as r`)).map((a) => [a.email, a.name]), [['otto@example.dk', 'Navn otto']]);
ok('kun admins kan gøre en elev til Alpha-tester (e-mail uden forskel på store/små bogstaver)');
assert.equal(await one('otto', `select is_admin() as r`), false);
assert.equal(await one('otto', `select my_staff() as r`), null);
await fails('otto', `select admin_r2()`, [], /Kun for administratorer/);
await fails('otto', `select * from alpha`, [], /permission denied/);
await as('admin', `select admin_set_alpha('otto@example.dk', false)`);
assert.equal(await one('otto', `select is_alpha() as r`), false);
ok('Alpha giver ingen admin-adgang og kan fjernes igen');

console.log(`\n${passed} tests bestået`);
