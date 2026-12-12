// Tester kalender_feed() (Google Kalender-synkroniseringen) i supabase/schema.sql i PGlite.
// Kør:  node kalender.test.mjs
import { PGlite } from '@electric-sql/pglite';
import { readFileSync } from 'node:fs';
import assert from 'node:assert/strict';

const read = (p) => readFileSync(new URL(p, import.meta.url), 'utf8');
const db = new PGlite();
await db.exec(read('./auth_shim.sql'));
await db.exec(read('../supabase/schema.sql'));

const som = async (rolle, sql) => db.transaction(async (tx) => { await tx.exec(`set local role ${rolle}`); return (await tx.query(sql)).rows; });
const g = (await db.query(`insert into grupper (navn, moeder) values ('Gruppe 1', '{"1": "2026-12-21T19:00", "3": "2027-01-02T23:00", "trods1": [1]}') returning id`)).rows[0].id;
await db.query(`insert into grupper (navn, moeder) values ('Gruppe 2', '{}')`);
await db.query(`insert into applications (name, email, school, grade, parent_email, goal) values ('Eva Jensen', 'eva@example.dk', 'Odense Katedralskole', '1. g', 'f@example.dk', 'Løse opgave 3')`);
await db.query(`insert into gruppe_medlemmer (application_id, gruppe_id) select id, $1 from applications`, [g]);

const feed = (await som('service_role', `select kalender_feed() as r`))[0].r;
assert.deepEqual(feed, [
  { id: `mg-${g}-1`, gruppe: 'Gruppe 1', nr: 1, start: '2026-12-21T19:00:00+01:00', slut: '2026-12-21T20:30:00+01:00', elever: 1 },
  { id: `mg-${g}-3`, gruppe: 'Gruppe 1', nr: 3, start: '2027-01-02T23:00:00+01:00', slut: '2027-01-03T00:30:00+01:00', elever: 1 },
]);
console.log('  ✓ kalender_feed: alle valgte møder, uden trods-lister, slut 1,5 time efter (også over midnat)');
for (const r of ['anon', 'authenticated']) await assert.rejects(() => som(r, `select kalender_feed()`), /permission denied/);
console.log('  ✓ kun service_role (Edge Function) kan hente feedet');
console.log('\n2 tests bestået');
