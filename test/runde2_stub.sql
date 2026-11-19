-- Små testopgaver til test/runde2.test.mjs og `npm run dev:mock`, så længe supabase/seed_runde2.sql ikke findes.
begin;
insert into r2_problems (id, topic, nr, source, text, opens_at) values
  ('stub/r2-a', 'algebra', 1, 'Testopgave A', $q$<p>Vis at \(a^2+b^2\ge 2ab\) for alle reelle \(a,b\).</p>$q$, now() - interval '1 day'),
  ('stub/r2-k', 'kombinatorik', 1, 'Testopgave K', $q$<p>Vis at der blandt 5 heltal altid er to, hvis differens er delelig med 4.</p>$q$, now() - interval '1 day'),
  ('stub/r2-t', 'talteori', 1, 'Testopgave T', $q$<p>Vis at \(n^3-n\) er deleligt med 6 for alle heltal \(n\).</p>$q$, now() - interval '1 day'),
  ('stub/r2-g', 'geometri', 1, 'Testopgave G', $q$<p>Vis at vinkelsummen i en firkant er \(360^\circ\).</p>$q$, now() - interval '1 day'),
  ('stub/r2-later', 'geometri', 2, 'Testopgave (åbner senere)', $q$<p>Hemmelig.</p>$q$, now() + interval '7 days')
  on conflict (id) do update set topic = excluded.topic, nr = excluded.nr, source = excluded.source, text = excluded.text;
insert into r2_keys (problem_id, answer, idea) values
  ('stub/r2-a', null, $q$\((a-b)^2\ge0\).$q$)
  on conflict (problem_id) do update set answer = excluded.answer, idea = excluded.idea;
commit;
