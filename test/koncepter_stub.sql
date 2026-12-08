-- Små koncept-opgaver til test/koncepter.test.mjs og `npm run dev:mock`, så længe supabase/seed_koncepter.sql ikke findes.
begin;
insert into r2_problems (id, topic, nr, source, text, opens_at, concept, numeric, niveau) values
  ('r2/k-broeker/1', 'algebra', 1, 'Brøker', $q$<p>Hvad er \(\tfrac12+\tfrac14\)?</p>$q$, now() - interval '1 day', 'broeker', true, '1-2'),
  ('r2/k-broeker/2', 'algebra', 2, 'Brøker', $q$<p>Vis at \(\tfrac1{n}-\tfrac1{n+1}=\tfrac1{n(n+1)}\).</p>$q$, now() - interval '1 day', 'broeker', false, '3')
  on conflict (id) do update set text = excluded.text, concept = excluded.concept, numeric = excluded.numeric, niveau = excluded.niveau;
insert into r2_problems (id, topic, nr, source, text, opens_at, concept, numeric, niveau, svartype, form) values
  ('r2/k-potenser/1', 'algebra', 1, 'Potenser', $q$<p>Reducér \(a^2\cdot a^4\cdot a^7\).</p>$q$, now() - interval '1 day', 'potenser', true, '1-2', 'udtryk', 'reduceret:2'),
  ('r2/k-andengradsligninger/1', 'algebra', 1, 'Andengradsligninger', $q$<p>Løs \(x^2+x-6=0\).</p>$q$, now() - interval '1 day', 'andengradsligninger', true, '1-2', 'loesninger', 'x'),
  ('r2/k-ligningssystemer/1', 'algebra', 1, 'Ligningssystemer', $q$<p>Løs \(x+y=3,\ xy=2\).</p>$q$, now() - interval '1 day', 'ligningssystemer', true, '3', 'loesninger', 'x,y')
  on conflict (id) do update set text = excluded.text, concept = excluded.concept, numeric = excluded.numeric, niveau = excluded.niveau,
    svartype = excluded.svartype, form = excluded.form;
insert into r2_keys (problem_id, idea, tal, loesning) values
  ('r2/k-broeker/1', 'Skriv \(\tfrac12\) som fjerdedele.', '3/4', '<p>\(\tfrac24+\tfrac14=\tfrac34\).</p>'),
  ('r2/k-broeker/2', 'Fællesnævner.', null, '<p>Sæt på fælles brøkstreg.</p>')
  on conflict (problem_id) do update set idea = excluded.idea, tal = excluded.tal, loesning = excluded.loesning;
-- Facit i testpunkterne (web/src/koncepter/punkter.json): a^13 i hvert punkt.
insert into r2_keys (problem_id, idea, vaerdier, loesning) values
  ('r2/k-potenser/1', 'Læg eksponenterne sammen.', (select jsonb_agg(power(v, 13)) from unnest(array[3.508, 3.3813, 3.0904, 2.5504, 2.9753]::numeric[]) v), '<p>\(a^{2+4+7}=a^{13}\).</p>'),
  ('r2/k-andengradsligninger/1', 'Faktorisér.', '[[-3], [2]]', '<p>\((x+3)(x-2)=0\).</p>'),
  ('r2/k-ligningssystemer/1', 'Substitution.', '[[1, 2], [2, 1]]', '<p>\(x(3-x)=2\).</p>')
  on conflict (problem_id) do update set idea = excluded.idea, vaerdier = excluded.vaerdier, loesning = excluded.loesning;
commit;
