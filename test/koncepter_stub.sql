-- Små koncept-opgaver til test/koncepter.test.mjs og `npm run dev:mock`, så længe supabase/seed_koncepter.sql ikke findes.
begin;
insert into r2_problems (id, topic, nr, source, text, opens_at, concept, numeric, niveau) values
  ('r2/k-broeker/1', 'algebra', 1, 'Brøker', $q$<p>Hvad er \(\tfrac12+\tfrac14\)?</p>$q$, now() - interval '1 day', 'broeker', true, '1-2'),
  ('r2/k-broeker/2', 'algebra', 2, 'Brøker', $q$<p>Vis at \(\tfrac1{n}-\tfrac1{n+1}=\tfrac1{n(n+1)}\).</p>$q$, now() - interval '1 day', 'broeker', false, '3')
  on conflict (id) do update set text = excluded.text, concept = excluded.concept, numeric = excluded.numeric, niveau = excluded.niveau;
insert into r2_keys (problem_id, idea, tal, loesning) values
  ('r2/k-broeker/1', 'Skriv \(\tfrac12\) som fjerdedele.', '3/4', '<p>\(\tfrac24+\tfrac14=\tfrac34\).</p>'),
  ('r2/k-broeker/2', 'Fællesnævner.', null, '<p>Sæt på fælles brøkstreg.</p>')
  on conflict (problem_id) do update set idea = excluded.idea, tal = excluded.tal, loesning = excluded.loesning;
commit;
