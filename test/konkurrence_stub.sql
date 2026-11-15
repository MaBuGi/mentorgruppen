-- Lille testkonkurrence til test/konkurrence.test.mjs og `npm run dev:mock`, så længe supabase/seed_konkurrence.sql
-- ikke findes. Samme form som den rigtige seed (kan køres igen).
begin;
insert into contests (id, title, opens_at, closes_at) values (1, 'Konkurrence', timestamptz '2026-11-15 16:15 Europe/Copenhagen', timestamptz '2026-11-15 17:15 Europe/Copenhagen')
  on conflict (id) do update set title = excluded.title, opens_at = excluded.opens_at, closes_at = excluded.closes_at;
update contest_problems set nr = -nr where contest_id = 1;
insert into contest_problems (id, contest_id, nr, topic, source, text, opts, figure) values
  ('stub/1', 1, 1, 'algebra', 'Testopgave 1', $q$Hvad er \(2+2\)?$q$, $q$["\\(3\\)", "\\(4\\)", "\\(5\\)", "\\(6\\)", "\\(22\\)"]$q$::jsonb, null),
  ('stub/2', 1, 2, 'kombinatorik', 'Testopgave 2', $q$På hvor mange måder kan 3 personer stille sig på række?$q$, $q$["\\(3\\)", "\\(5\\)", "\\(6\\)", "\\(8\\)", "\\(9\\)"]$q$::jsonb, null),
  ('stub/3', 1, 3, 'talteori', 'Testopgave 3', $q$Hvad er det mindste primtal større end \(20\)?$q$, $q$["\\(21\\)", "\\(22\\)", "\\(23\\)", "\\(25\\)", "\\(29\\)"]$q$::jsonb, null),
  ('stub/4', 1, 4, 'geometri', 'Testopgave 4', $q$Hvad er vinkelsummen i en firkant?$q$, $q$["\\(180^\\circ\\)", "\\(270^\\circ\\)", "\\(360^\\circ\\)", "\\(540^\\circ\\)", "\\(720^\\circ\\)"]$q$::jsonb, null)
  on conflict (id) do update set contest_id = excluded.contest_id, nr = excluded.nr, topic = excluded.topic, source = excluded.source,
    text = excluded.text, opts = excluded.opts, figure = excluded.figure;
insert into contest_answers (problem_id, letter) values ('stub/1', 'B'), ('stub/2', 'C'), ('stub/3', 'C'), ('stub/4', 'C')
  on conflict (problem_id) do update set letter = excluded.letter;
delete from contest_problems where contest_id = 1 and nr < 0;
commit;
