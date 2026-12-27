-- Mentorgruppen: tabeller, adgangsregler og funktioner.
-- Køres én gang i Supabase → SQL Editor (kan køres igen; den sletter ingen data). Kør derefter seed.sql.
--
-- Sikkerhedsmodellen:
--   * Svarene (answers) og andres forsøg forlader aldrig serveren. Deltagerne kan kun læse ugens opgaver,
--     deres egen profil og deres egne forsøg.
--   * Et forsøg kan kun indsendes gennem submit_answer(), som tjekker svaret og giver point (30/15/5).
--   * scoreboard() er kun for administratorer og viser kun visningsnavne, aldrig e-mails. admin_progress() virker kun for e-mails i admins.

create table if not exists public.weeks (
  id        int primary key,
  topic     text not null,
  title     text not null,
  opens_at  timestamptz not null
);
-- Ugerne lukker ikke længere: en åbnet uge kan løses for altid.
alter table public.weeks drop column if exists closes_at;

create table if not exists public.problems (
  id      text primary key,                 -- fx 'algebra/2005-1'
  week_id int not null references public.weeks(id) on delete cascade,
  nr      int not null,                     -- 1–30 inden for ugen
  source  text not null,                    -- fx 'Abel 2005/06, opg. 1'
  text    text not null,                    -- HTML med KaTeX-matematik i \( \)
  opts    jsonb not null,                   -- fem svarmuligheder A–E
  figure  text,                             -- filnavn i web/public/fig
  unique (week_id, nr)
);

create table if not exists public.answers (
  problem_id text primary key references public.problems(id) on delete cascade,
  letter     text not null check (letter in ('A', 'B', 'C', 'D', 'E'))
);

create table if not exists public.profiles (
  user_id      uuid primary key references auth.users(id) on delete cascade,
  display_name text not null check (char_length(btrim(display_name)) between 2 and 24),
  created_at   timestamptz not null default now()
);
create unique index if not exists profiles_name_idx on public.profiles (lower(btrim(display_name)));

create table if not exists public.attempts (
  id         bigint generated always as identity primary key,
  user_id    uuid not null references auth.users(id) on delete cascade,
  problem_id text not null references public.problems(id) on delete cascade,
  letter     text not null check (letter in ('A', 'B', 'C', 'D', 'E')),
  correct    boolean not null,
  points     int not null,
  created_at timestamptz not null default now(),
  unique (user_id, problem_id, letter)
);
create index if not exists attempts_problem_idx on public.attempts (problem_id);

create table if not exists public.admins (
  email text primary key
);
insert into public.admins (email) values ('mathiasbuhlgilje@gmail.com'), ('nc@talentcamp.dk'), ('alexanderbilleandersen@outlook.dk'), ('leonorast1@gmail.com') on conflict do nothing;

-- ------------------------------------------------------------------ adgang

alter table public.weeks    enable row level security;
alter table public.problems enable row level security;
alter table public.answers  enable row level security;
alter table public.profiles enable row level security;
alter table public.attempts enable row level security;
alter table public.admins   enable row level security;

-- Supabase giver som standard anon/authenticated fulde rettigheder på nye tabeller; vi giver kun det nødvendige.
revoke all on public.weeks, public.problems, public.answers, public.profiles, public.attempts, public.admins
  from anon, authenticated;
grant select on public.weeks, public.problems, public.attempts to authenticated;
grant select, insert, update on public.profiles to authenticated;

drop policy if exists weeks_read on public.weeks;
create policy weeks_read on public.weeks for select to authenticated using (true);

drop policy if exists problems_read on public.problems;
create policy problems_read on public.problems for select to authenticated
  using (exists (select 1 from public.weeks w where w.id = week_id and w.opens_at <= now()));

drop policy if exists profiles_own on public.profiles;
create policy profiles_own on public.profiles for all to authenticated
  using (user_id = auth.uid()) with check (user_id = auth.uid());

drop policy if exists attempts_own on public.attempts;
create policy attempts_own on public.attempts for select to authenticated using (user_id = auth.uid());

-- answers og admins har ingen policies: kun funktionerne nedenfor (security definer) kan læse dem.

-- ------------------------------------------------------------------ funktioner

create or replace function public.is_admin() returns boolean
language sql stable security definer set search_path = public as $$
  select exists (select 1 from public.admins a where lower(a.email) = lower(auth.jwt() ->> 'email'));
$$;

-- Indsend et svar. Returnerer {correct, points, wrong_left}, aldrig det rigtige bogstav.
create or replace function public.submit_answer(p_problem text, p_letter text) returns json
language plpgsql volatile security definer set search_path = public as $$
declare
  uid uuid := auth.uid();
  w public.weeks;
  n_wrong int;
  solved boolean;
  right_letter text;
  ok boolean;
  pts int;
begin
  if uid is null then
    raise exception 'Du er ikke logget ind.';
  end if;
  if not exists (select 1 from public.profiles where user_id = uid) then
    raise exception 'Vælg et navn, før du svarer.';
  end if;
  p_letter := upper(btrim(p_letter));
  if p_letter is null or p_letter not in ('A', 'B', 'C', 'D', 'E') then
    raise exception 'Ugyldigt svar.';
  end if;

  select w2.* into w from public.problems p join public.weeks w2 on w2.id = p.week_id where p.id = p_problem;
  if not found or now() < w.opens_at then
    raise exception 'Ukendt opgave.';
  end if;

  -- To hurtige klik på samme opgave må ikke begge blive talt som "første forsøg".
  perform pg_advisory_xact_lock(hashtext(uid::text || p_problem));

  select count(*) filter (where not a.correct), coalesce(bool_or(a.correct), false)
    into n_wrong, solved
    from public.attempts a where a.user_id = uid and a.problem_id = p_problem;
  if solved then
    raise exception 'Du har allerede løst opgaven.';
  end if;
  if n_wrong >= 3 then
    raise exception 'Du har ikke flere forsøg på denne opgave.';
  end if;
  if exists (select 1 from public.attempts a where a.user_id = uid and a.problem_id = p_problem and a.letter = p_letter) then
    raise exception 'Du har allerede prøvet %.', p_letter;
  end if;

  select letter into right_letter from public.answers where problem_id = p_problem;
  ok := p_letter = right_letter;
  pts := case when ok then (array[30, 15, 5])[n_wrong + 1] else 0 end;
  insert into public.attempts (user_id, problem_id, letter, correct, points) values (uid, p_problem, p_letter, ok, pts);
  return json_build_object('correct', ok, 'points', pts, 'wrong_left', 3 - n_wrong - (case when ok then 0 else 1 end));
end;
$$;

-- De rigtige svar vises aldrig for deltagerne, så den gamle funktion til det skal væk.
drop function if exists public.week_answers(int);

-- Top 3 med kumulerede point over tid til grafen. p_week null = alle uger. Kun for administratorer.
-- Administratorer tæller ikke med (de må gerne prøve opgaverne uden at ligge på listen).
create or replace function public.scoreboard(p_week int default null) returns json
language sql stable security definer set search_path = public as $$
  with players as (
    select pr.user_id, pr.display_name
    from public.profiles pr join auth.users au on au.id = pr.user_id
    where not exists (select 1 from public.admins a where lower(a.email) = lower(au.email))
  ),
  scored as (
    select a.user_id, a.points, a.created_at
    from public.attempts a join public.problems p on p.id = a.problem_id
    where a.points > 0 and (p_week is null or p.week_id = p_week)
  ),
  totals as (
    select pr.user_id, pr.display_name,
           coalesce(sum(s.points), 0)::int as points,
           max(s.created_at) as reached_at
    from players pr left join scored s on s.user_id = pr.user_id
    group by pr.user_id, pr.display_name
  ),
  ranked as (
    select t.*,
           rank() over (order by t.points desc) as rank,
           row_number() over (order by t.points desc, t.reached_at asc nulls last, t.display_name) as pos
    from totals t
  ),
  shown as (
    select * from ranked where pos <= 3 or user_id = auth.uid()
  )
  select json_build_object(
    'participants', (select count(*) from players),
    'rows', coalesce((
      select json_agg(json_build_object(
        'name', sh.display_name,
        'points', sh.points,
        'rank', sh.rank,
        'pos', sh.pos,
        'me', sh.user_id = auth.uid(),
        'series', coalesce((
          select json_agg(json_build_object('t', s.created_at, 'p', s.cum) order by s.created_at)
          from (select s2.created_at, sum(s2.points) over (order by s2.created_at, s2.points) as cum
                from scored s2 where s2.user_id = sh.user_id) s), '[]'::json)
      ) order by sh.pos)
      from shown sh), '[]'::json)
  )
  where public.is_admin();
$$;

-- Alt om alle deltagere for én uge. Kun for administratorer.
create or replace function public.admin_progress(p_week int) returns json
language plpgsql stable security definer set search_path = public as $$
begin
  if not public.is_admin() then
    raise exception 'Kun for administratorer.';
  end if;
  return json_build_object(
    'problems', coalesce((
      select json_agg(json_build_object('id', p.id, 'nr', p.nr, 'source', p.source, 'answer', a.letter) order by p.nr)
      from public.problems p left join public.answers a on a.problem_id = p.id where p.week_id = p_week), '[]'::json),
    'users', coalesce((
      select json_agg(u order by u.points desc, u.name nulls last, u.email)
      from (
        select au.email, pr.display_name as name, au.created_at as joined, au.last_sign_in_at as last_login,
               coalesce((select sum(a.points) from public.attempts a join public.problems p on p.id = a.problem_id
                         where a.user_id = au.id and p.week_id = p_week), 0)::int as points,
               coalesce((select sum(a.points) from public.attempts a where a.user_id = au.id), 0)::int as total,
               (select max(a.created_at) from public.attempts a join public.problems p on p.id = a.problem_id
                 where a.user_id = au.id and p.week_id = p_week) as last_activity,
               coalesce((
                 select json_object_agg(x.problem_id, json_build_object('letters', x.letters, 'points', x.points, 'solved', x.solved))
                 from (select a.problem_id, string_agg(a.letter, '' order by a.created_at) as letters,
                              sum(a.points)::int as points, bool_or(a.correct) as solved
                       from public.attempts a join public.problems p on p.id = a.problem_id
                       where a.user_id = au.id and p.week_id = p_week group by a.problem_id) x
               ), '{}'::json) as cells
        from auth.users au left join public.profiles pr on pr.user_id = au.id
      ) u), '[]'::json)
  );
end;
$$;

revoke all on function public.is_admin(), public.submit_answer(text, text),
  public.scoreboard(int), public.admin_progress(int) from public, anon;
grant execute on function public.is_admin(), public.submit_answer(text, text),
  public.scoreboard(int), public.admin_progress(int) to authenticated;

-- ================================================================== Konkurrence (holdkonkurrence)
-- Eleverne danner hold (alle kan oprette et hold eller skifte til et andet). Holdet deler forsøgene: et svar fra ét
-- medlem gælder for hele holdet, 3 forsøg pr. opgave pr. hold og 30/15/5 point til holdet. Point bliver på holdet,
-- også hvis et medlem skifter. Top 3 over holdene kan ses af alle, undtagen de sidste freeze_minutes minutter før
-- closes_at; derefter er scoreboardet skjult for andre end administratorer, indtil en administrator viser resultatet
-- (reveal_contest). Opgaverne kan ses fra opens_at; der kan svares fra opens_at til closes_at.
-- seed_konkurrence.sql sætter kun id, title, opens_at og closes_at; freeze_minutes og revealed har standardværdier.

create table if not exists public.contests (
  id        int primary key,
  title     text not null,
  opens_at  timestamptz not null,
  closes_at timestamptz
);
alter table public.contests add column if not exists freeze_minutes int not null default 10;
alter table public.contests add column if not exists revealed boolean not null default false;

create table if not exists public.contest_problems (
  id         text primary key,              -- fx 'algebra/2010-5' eller 'geometri/kval2019-4'
  contest_id int not null references public.contests(id) on delete cascade,
  nr         int not null,                  -- 1–30 inden for konkurrencen
  topic      text not null,                 -- algebra | kombinatorik | talteori | geometri (kun til admin)
  source     text not null,
  text       text not null,
  opts       jsonb not null,
  figure     text,
  unique (contest_id, nr)
);

create table if not exists public.contest_answers (
  problem_id text primary key references public.contest_problems(id) on delete cascade,
  letter     text not null check (letter in ('A', 'B', 'C', 'D', 'E'))
);

create table if not exists public.teams (
  id         bigint generated always as identity primary key,
  contest_id int not null references public.contests(id) on delete cascade,
  name       text not null check (char_length(btrim(name)) between 2 and 30),
  created_by uuid references auth.users(id) on delete set null,
  created_at timestamptz not null default now()
);
create unique index if not exists teams_name_idx on public.teams (contest_id, lower(btrim(name)));

create table if not exists public.team_members (
  contest_id int not null references public.contests(id) on delete cascade,
  user_id    uuid not null references auth.users(id) on delete cascade,
  team_id    bigint not null references public.teams(id) on delete cascade,
  joined_at  timestamptz not null default now(),
  primary key (contest_id, user_id)            -- ét hold pr. konkurrence
);
create index if not exists team_members_team_idx on public.team_members (team_id);

create table if not exists public.team_attempts (
  id         bigint generated always as identity primary key,
  team_id    bigint not null references public.teams(id) on delete cascade,
  problem_id text not null references public.contest_problems(id) on delete cascade,
  user_id    uuid references auth.users(id) on delete set null,   -- hvem på holdet der svarede
  letter     text not null check (letter in ('A', 'B', 'C', 'D', 'E')),
  correct    boolean not null,
  points     int not null,
  created_at timestamptz not null default now(),
  unique (team_id, problem_id, letter)
);
create index if not exists team_attempts_problem_idx on public.team_attempts (problem_id);

alter table public.contests         enable row level security;
alter table public.contest_problems enable row level security;
alter table public.contest_answers  enable row level security;
alter table public.teams            enable row level security;
alter table public.team_members     enable row level security;
alter table public.team_attempts    enable row level security;

-- Kun konkurrencer og (åbnede) opgaver kan læses direkte. Hold, medlemmer og forsøg går gennem funktionerne nedenfor.
revoke all on public.contests, public.contest_problems, public.contest_answers, public.teams, public.team_members,
  public.team_attempts from anon, authenticated;
grant select on public.contests, public.contest_problems to authenticated;

drop policy if exists contests_read on public.contests;
create policy contests_read on public.contests for select to authenticated using (true);

drop policy if exists contest_problems_read on public.contest_problems;
create policy contest_problems_read on public.contest_problems for select to authenticated
  using (exists (select 1 from public.contests c where c.id = contest_id and c.opens_at <= now()));

-- Opret et hold og gå over på det. Returnerer {id, name}.
create or replace function public.create_team(p_contest int, p_name text) returns json
language plpgsql volatile security definer set search_path = public as $$
declare
  uid uuid := auth.uid();
  c public.contests;
  old_team bigint;
  new_team bigint;
begin
  if uid is null then
    raise exception 'Du er ikke logget ind.';
  end if;
  if not exists (select 1 from public.profiles where user_id = uid) then
    raise exception 'Vælg et navn først.';
  end if;
  select * into c from public.contests where id = p_contest;
  if not found then
    raise exception 'Ukendt konkurrence.';
  end if;
  if c.closes_at is not null and now() >= c.closes_at then
    raise exception 'Konkurrencen er slut.';
  end if;
  p_name := btrim(regexp_replace(coalesce(p_name, ''), '\s+', ' ', 'g'));
  if char_length(p_name) < 2 or char_length(p_name) > 30 then
    raise exception 'Holdnavnet skal være 2–30 tegn.';
  end if;
  select team_id into old_team from public.team_members where contest_id = p_contest and user_id = uid;
  begin
    insert into public.teams (contest_id, name, created_by) values (p_contest, p_name, uid) returning id into new_team;
  exception when unique_violation then
    raise exception 'Der findes allerede et hold med det navn.';
  end;
  insert into public.team_members (contest_id, user_id, team_id) values (p_contest, uid, new_team)
    on conflict (contest_id, user_id) do update set team_id = excluded.team_id, joined_at = now();
  -- Et gammelt hold uden medlemmer og uden forsøg ryddes væk.
  delete from public.teams t where t.id = old_team
    and not exists (select 1 from public.team_members m where m.team_id = t.id)
    and not exists (select 1 from public.team_attempts a where a.team_id = t.id);
  return json_build_object('id', new_team, 'name', p_name);
end;
$$;

-- Gå over på et eksisterende hold. Holdets (og det gamle holds) point bliver, hvor de er.
create or replace function public.join_team(p_team bigint) returns json
language plpgsql volatile security definer set search_path = public as $$
declare
  uid uuid := auth.uid();
  t public.teams;
  c public.contests;
  old_team bigint;
begin
  if uid is null then
    raise exception 'Du er ikke logget ind.';
  end if;
  if not exists (select 1 from public.profiles where user_id = uid) then
    raise exception 'Vælg et navn først.';
  end if;
  select * into t from public.teams where id = p_team;
  if not found then
    raise exception 'Ukendt hold.';
  end if;
  select * into c from public.contests where id = t.contest_id;
  if c.closes_at is not null and now() >= c.closes_at then
    raise exception 'Konkurrencen er slut.';
  end if;
  select team_id into old_team from public.team_members where contest_id = t.contest_id and user_id = uid;
  if old_team is distinct from t.id then
    insert into public.team_members (contest_id, user_id, team_id) values (t.contest_id, uid, t.id)
      on conflict (contest_id, user_id) do update set team_id = excluded.team_id, joined_at = now();
    delete from public.teams t2 where t2.id = old_team
      and not exists (select 1 from public.team_members m where m.team_id = t2.id)
      and not exists (select 1 from public.team_attempts a where a.team_id = t2.id);
  end if;
  return json_build_object('id', t.id, 'name', t.name);
end;
$$;

-- Alle hold i en konkurrence med medlemmernes visningsnavne (ingen point, ingen e-mails).
create or replace function public.contest_teams(p_contest int) returns json
language sql stable security definer set search_path = public as $$
  select coalesce(json_agg(json_build_object(
    'id', t.id,
    'name', t.name,
    'members', coalesce((select json_agg(pr.display_name order by m.joined_at)
                         from public.team_members m join public.profiles pr on pr.user_id = m.user_id
                         where m.team_id = t.id), '[]'::json),
    'mine', exists (select 1 from public.team_members m where m.team_id = t.id and m.user_id = auth.uid())
  ) order by lower(t.name)), '[]'::json)
  from public.teams t
  where t.contest_id = p_contest and auth.uid() is not null;
$$;

-- Eget hold med medlemmer og holdets forsøg (hvem der svarede hvad). null, hvis man ikke er på et hold.
create or replace function public.my_team(p_contest int) returns json
language sql stable security definer set search_path = public as $$
  select json_build_object(
    'id', t.id,
    'name', t.name,
    'members', coalesce((select json_agg(json_build_object('name', pr.display_name, 'me', m.user_id = auth.uid()) order by m.joined_at)
                         from public.team_members m join public.profiles pr on pr.user_id = m.user_id
                         where m.team_id = t.id), '[]'::json),
    'attempts', coalesce((select json_agg(json_build_object('problem_id', a.problem_id, 'letter', a.letter, 'correct', a.correct,
                                  'points', a.points, 'created_at', a.created_at, 'by', pr.display_name) order by a.created_at, a.id)
                          from public.team_attempts a left join public.profiles pr on pr.user_id = a.user_id
                          where a.team_id = t.id), '[]'::json)
  )
  from public.team_members me join public.teams t on t.id = me.team_id
  where me.contest_id = p_contest and me.user_id = auth.uid();
$$;

-- Svar på en konkurrenceopgave for holdet. Returnerer {correct, points, wrong_left}, aldrig det rigtige bogstav.
create or replace function public.contest_submit(p_problem text, p_letter text) returns json
language plpgsql volatile security definer set search_path = public as $$
declare
  uid uuid := auth.uid();
  c public.contests;
  tid bigint;
  n_wrong int;
  solved boolean;
  right_letter text;
  ok boolean;
  pts int;
begin
  if uid is null then
    raise exception 'Du er ikke logget ind.';
  end if;
  p_letter := upper(btrim(p_letter));
  if p_letter is null or p_letter not in ('A', 'B', 'C', 'D', 'E') then
    raise exception 'Ugyldigt svar.';
  end if;
  select c2.* into c from public.contest_problems p join public.contests c2 on c2.id = p.contest_id where p.id = p_problem;
  if not found or now() < c.opens_at then
    raise exception 'Ukendt opgave.';
  end if;
  if c.closes_at is not null and now() >= c.closes_at then
    raise exception 'Konkurrencen er slut.';
  end if;
  select team_id into tid from public.team_members where contest_id = c.id and user_id = uid;
  if tid is null then
    raise exception 'Vælg et hold, før du svarer.';
  end if;

  -- To medlemmer, der svarer samtidig, må ikke begge få "første forsøg".
  perform pg_advisory_xact_lock(hashtext('hold' || tid::text || '/' || p_problem));

  select count(*) filter (where not a.correct), coalesce(bool_or(a.correct), false)
    into n_wrong, solved
    from public.team_attempts a where a.team_id = tid and a.problem_id = p_problem;
  if solved then
    raise exception 'Holdet har allerede løst opgaven.';
  end if;
  if n_wrong >= 3 then
    raise exception 'Holdet har ikke flere forsøg på denne opgave.';
  end if;
  if exists (select 1 from public.team_attempts a where a.team_id = tid and a.problem_id = p_problem and a.letter = p_letter) then
    raise exception 'Holdet har allerede prøvet %.', p_letter;
  end if;

  select letter into right_letter from public.contest_answers where problem_id = p_problem;
  ok := p_letter = right_letter;
  pts := case when ok then (array[30, 15, 5])[n_wrong + 1] else 0 end;
  insert into public.team_attempts (team_id, problem_id, user_id, letter, correct, points)
    values (tid, p_problem, uid, p_letter, ok, pts);
  return json_build_object('correct', ok, 'points', pts, 'wrong_left', 3 - n_wrong - (case when ok then 0 else 1 end));
end;
$$;

-- Top 3 hold (+ eget hold) med kumulerede point til grafen. For alle indloggede, men i de sidste freeze_minutes
-- minutter og efter slut kun for administratorer, indtil resultatet er vist (revealed). Hold, der kun består af
-- administratorer, tæller ikke med.
create or replace function public.team_scoreboard(p_contest int) returns json
language sql stable security definer set search_path = public as $$
  with c as (
    select c.*, (c.revealed or c.closes_at is null
                 or now() < c.closes_at - make_interval(mins => c.freeze_minutes)) as open_board
    from public.contests c where c.id = p_contest
  ),
  visible as (
    select (select open_board from c) or public.is_admin() as ok
  ),
  mine as (
    select team_id from public.team_members where contest_id = p_contest and user_id = auth.uid()
  ),
  admin_users as (
    select au.id from auth.users au join public.admins ad on lower(ad.email) = lower(au.email)
  ),
  teams_in as (
    select t.id, t.name from public.teams t
    where t.contest_id = p_contest
      and not (exists (select 1 from public.team_members m where m.team_id = t.id and m.user_id in (select id from admin_users))
               and not exists (select 1 from public.team_members m where m.team_id = t.id and m.user_id not in (select id from admin_users)))
  ),
  scored as (
    select a.id, a.team_id, a.points, a.created_at
    from public.team_attempts a join public.contest_problems p on p.id = a.problem_id
    where p.contest_id = p_contest and a.points > 0
  ),
  totals as (
    select t.id, t.name, coalesce(sum(s.points), 0)::int as points, max(s.created_at) as reached_at,
           (select count(*) from public.team_members m where m.team_id = t.id)::int as members
    from teams_in t left join scored s on s.team_id = t.id
    group by t.id, t.name
  ),
  ranked as (
    select t.*,
           rank() over (order by t.points desc) as rank,
           row_number() over (order by t.points desc, t.reached_at asc nulls last, lower(t.name)) as pos
    from totals t
  ),
  shown as (
    select * from ranked where (pos <= 3 or id in (select team_id from mine)) and (select ok from visible)
  )
  select json_build_object(
    'participants', (select count(*) from teams_in),
    'frozen', not coalesce((select open_board from c), true),
    'hidden', not (select ok from visible),
    'rows', coalesce((
      select json_agg(json_build_object(
        'name', sh.name,
        'points', sh.points,
        'rank', sh.rank,
        'pos', sh.pos,
        'members', sh.members,
        'me', sh.id in (select team_id from mine),
        'series', coalesce((
          select json_agg(json_build_object('t', s.created_at, 'p', s.cum) order by s.created_at)
          from (select s2.created_at, sum(s2.points) over (order by s2.created_at, s2.id) as cum
                from scored s2 where s2.team_id = sh.id) s), '[]'::json)
      ) order by sh.pos)
      from shown sh), '[]'::json)
  )
  where auth.uid() is not null;
$$;

-- Vis (eller skjul igen) resultatet for alle efter konkurrencen. Kun for administratorer.
create or replace function public.reveal_contest(p_contest int, p_revealed boolean) returns json
language plpgsql volatile security definer set search_path = public as $$
begin
  if not public.is_admin() then
    raise exception 'Kun for administratorer.';
  end if;
  update public.contests set revealed = coalesce(p_revealed, false) where id = p_contest;
  return json_build_object('revealed', coalesce(p_revealed, false));
end;
$$;

-- Alle hold × opgaver for én konkurrence, med svarene. Kun for administratorer.
create or replace function public.admin_contest(p_contest int) returns json
language plpgsql stable security definer set search_path = public as $$
begin
  if not public.is_admin() then
    raise exception 'Kun for administratorer.';
  end if;
  return json_build_object(
    'problems', coalesce((
      select json_agg(json_build_object('id', p.id, 'nr', p.nr, 'topic', p.topic, 'source', p.source, 'answer', a.letter) order by p.nr)
      from public.contest_problems p left join public.contest_answers a on a.problem_id = p.id
      where p.contest_id = p_contest), '[]'::json),
    'teams', coalesce((
      select json_agg(x order by x.points desc, lower(x.name))
      from (
        select t.id, t.name,
               coalesce((select json_agg(json_build_object('name', pr.display_name, 'email', au.email) order by m.joined_at)
                         from public.team_members m join auth.users au on au.id = m.user_id
                         left join public.profiles pr on pr.user_id = m.user_id
                         where m.team_id = t.id), '[]'::json) as members,
               coalesce((select sum(a.points) from public.team_attempts a where a.team_id = t.id), 0)::int as points,
               (select max(a.created_at) from public.team_attempts a where a.team_id = t.id) as last_activity,
               coalesce((
                 select json_object_agg(y.problem_id, json_build_object('letters', y.letters, 'points', y.points, 'solved', y.solved))
                 from (select a.problem_id, string_agg(a.letter, '' order by a.created_at, a.id) as letters,
                              sum(a.points)::int as points, bool_or(a.correct) as solved
                       from public.team_attempts a where a.team_id = t.id group by a.problem_id) y
               ), '{}'::json) as cells
        from public.teams t where t.contest_id = p_contest
      ) x), '[]'::json),
    'unassigned', coalesce((
      select json_agg(json_build_object('name', pr.display_name, 'email', au.email) order by lower(pr.display_name))
      from public.profiles pr join auth.users au on au.id = pr.user_id
      where not exists (select 1 from public.team_members m where m.contest_id = p_contest and m.user_id = pr.user_id)), '[]'::json)
  );
end;
$$;

revoke all on function public.create_team(int, text), public.join_team(bigint), public.contest_teams(int),
  public.my_team(int), public.contest_submit(text, text), public.team_scoreboard(int), public.reveal_contest(int, boolean),
  public.admin_contest(int) from public, anon;
grant execute on function public.create_team(int, text), public.join_team(bigint), public.contest_teams(int),
  public.my_team(int), public.contest_submit(text, text), public.team_scoreboard(int), public.reveal_contest(int, boolean),
  public.admin_contest(int) to authenticated;

-- ================================================================== Runde 2 (løsninger som billeder + feedback)
-- Åbne opgaver (Abel 2. runde og finale) i fire emner. Eleven skriver en løsning på papir, tager billeder af den
-- (1–6 sider) og indsender dem; en administrator giver en vurdering (løst / delvis / ikke løst endnu) og skriftlig
-- feedback. Eleven kan indsende igen, når der er givet feedback, og ser alle sine egne indsendelser med feedback.
--
-- Billederne ligger i den PRIVATE Storage-bucket 'runde2' (aldrig i databasen og aldrig på GitHub) under
-- '<user_id>/<uuid>.jpg'. Hjemmesiden skalerer dem ned (≤ 2000 px, JPEG) før upload, så en side fylder ≈ 0,2–0,5 MB.
-- Eleven kan kun uploade til og læse sin egen mappe; administratorer kan læse alt (via signerede links).
-- seed_runde2.sql indsætter opgaverne og (i r2_keys, kun for administratorer) svar og idé.

create table if not exists public.r2_problems (
  id       text primary key,                -- fx 'r2/2024-25/finale-3a'
  topic    text not null check (topic in ('algebra', 'kombinatorik', 'talteori', 'geometri')),
  nr       int not null,                    -- rækkefølgen inden for emnet
  source   text not null,                   -- fx 'Abel 2024/25, finale, opg. 3a'
  text     text not null,                   -- HTML med KaTeX-matematik i \( \)
  figure   text,
  opens_at timestamptz not null default now(),
  unique (topic, nr)
);

create table if not exists public.r2_keys (
  problem_id text primary key references public.r2_problems(id) on delete cascade,
  answer     text,                          -- kun for 2. runde-opgaver (HTML)
  idea       text                           -- kort idé til den, der retter (HTML)
);

create table if not exists public.r2_submissions (
  id          bigint generated always as identity primary key,
  user_id     uuid not null references auth.users(id) on delete cascade,
  problem_id  text not null references public.r2_problems(id) on delete cascade,
  images      text[] not null,              -- stier i bucket 'runde2'
  note        text check (char_length(note) <= 2000),
  created_at  timestamptz not null default now(),
  verdict     text check (verdict in ('loest', 'delvis', 'ikke')),
  feedback    text check (char_length(feedback) <= 5000),
  reviewed_by text,                         -- administratorens visningsnavn
  reviewed_at timestamptz,
  seen_at     timestamptz                   -- hvornår eleven så den seneste feedback
);
-- tex: løsningen skrevet af eleven som LaTeX på siden (så er images evt. tomt, eller figurer til teksten).
alter table public.r2_submissions add column if not exists tex text check (char_length(tex) <= 50000);
-- latex: AI-transskription af billederne (knappen "LaTeX" hos admins/assistenter), gemt så den kun koster tokens én gang.
alter table public.r2_submissions add column if not exists latex text check (char_length(latex) <= 100000);
alter table public.r2_submissions add column if not exists latex_meta jsonb; -- {model, input_tokens, output_tokens, cost_usd, at}
-- Kø til LaTeX-workeren (tools/latex_worker.mjs på en mentors PC, Claude Code på abonnementet: ingen API-nøgle).
-- urls: signerede billedlinks lavet af den admin, der trykkede (workeren har ingen adgang til bucket'en).
create table if not exists public.r2_latex_queue (
  submission_id bigint primary key references public.r2_submissions(id) on delete cascade,
  urls          text[] not null,
  requested_at  timestamptz not null default now(),
  requested_by  uuid references auth.users(id) on delete set null,
  error         text
);
alter table public.r2_latex_queue enable row level security; -- kun gennem funktionerne nedenfor
-- claimed_at: en worker er i gang (PC'en eller GitHub Actions); et job tages ikke af en anden de næste 10 minutter.
alter table public.r2_latex_queue add column if not exists claimed_at timestamptz;
-- Workerens nøgle (kun sha256-hash gemmes) og hvornår den sidst spurgte efter arbejde.
create table if not exists public.latex_worker (
  token_hash text primary key,
  last_seen  timestamptz
);
alter table public.latex_worker enable row level security;
-- Koncepter (træet på forsiden): en koncept-opgave er en Runde 2-opgave med concept sat (se afsnittet "Koncepter" nederst).
alter table public.r2_problems add column if not exists concept text;          -- fx 'broeker'; null = almindelig Runde 2-opgave
alter table public.r2_problems add column if not exists numeric boolean not null default false; -- kan besvares med et tal
alter table public.r2_problems add column if not exists niveau text check (niveau in ('1-2', '3', '4-5')); -- som GM 2. runde opg. 1–2 / 3 / 4–5
alter table public.r2_problems add column if not exists klip int not null default 0; -- antal klip i den animerede gennemgang (loesning_01.mp4 …)
-- ens: samme opgave flere steder har samme nøgle (sættes af tools/build_koncepter.py); løst ét sted = løst alle steder.
alter table public.r2_problems add column if not exists ens text;
create index if not exists r2_problems_ens on public.r2_problems (ens) where ens is not null;
alter table public.r2_problems drop constraint if exists r2_problems_topic_nr_key;
create unique index if not exists r2_problems_place on public.r2_problems (coalesce(concept, ''), topic, nr);
alter table public.r2_keys add column if not exists tal text;                   -- talsvaret, fx '3/4' (kun for administratorer)
-- Svar som udtryk eller løsningsmængde (træets Regneteknik): eleven skriver fx a^13 eller "x = −3 eller x = 2".
-- Browseren regner svaret ud i de faste testpunkter (web/src/koncepter/punkter.json) og sender tallene; facit er
-- regnet ud i de samme punkter af tools/build_koncepter.py og ligger her i vaerdier (kun for administratorer).
--   udtryk:     vaerdier = [v1, …, v5] (udtrykket i de 5 punkter)
--   loesninger: vaerdier = [[x1], [x2]] eller [[x1, y1], …] (rækkefølgen er ligegyldig), [] = ingen, "alle" = alle tal
-- r2_problems.form: 'udfoldet' | 'faktoriseret' | 'reduceret:<n>' for udtryk (tjekkes i browseren), de ubekendte
-- ('x' eller 'x,y') for loesninger.
alter table public.r2_problems add column if not exists svartype text not null default 'tal' check (svartype in ('tal', 'udtryk', 'loesninger'));
alter table public.r2_problems add column if not exists form text;
alter table public.r2_keys add column if not exists vaerdier jsonb;
alter table public.r2_keys add column if not exists loesning text;              -- løsning (HTML), vises når den er låst op
create index if not exists r2_submissions_user_idx on public.r2_submissions (user_id, problem_id);
create index if not exists r2_submissions_pending_idx on public.r2_submissions (created_at) where reviewed_at is null;

alter table public.r2_problems    enable row level security;
alter table public.r2_keys        enable row level security;
alter table public.r2_submissions enable row level security;

revoke all on public.r2_problems, public.r2_keys, public.r2_submissions from anon, authenticated;
grant select on public.r2_problems, public.r2_submissions to authenticated;

drop policy if exists r2_problems_read on public.r2_problems;
create policy r2_problems_read on public.r2_problems for select to authenticated using (opens_at <= now());

drop policy if exists r2_submissions_own on public.r2_submissions;
create policy r2_submissions_own on public.r2_submissions for select to authenticated using (user_id = auth.uid());
-- r2_keys har ingen policies. Indsendelser oprettes, trækkes tilbage og rettes kun gennem funktionerne nedenfor.

-- Storage: privat bucket med en grænse på 3 MB pr. fil og kun billedformater.
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('runde2', 'runde2', false, 3145728, array['image/jpeg', 'image/png', 'image/webp'])
on conflict (id) do update set public = false, file_size_limit = excluded.file_size_limit,
  allowed_mime_types = excluded.allowed_mime_types;

-- Upload kun i egen mappe og højst 100 filer pr. elev (så ingen kan fylde projektets 1 GB op).
drop policy if exists r2_upload on storage.objects;
create policy r2_upload on storage.objects for insert to authenticated
  with check (bucket_id = 'runde2'
    and (storage.foldername(name))[1] = auth.uid()::text
    and (select count(*) from storage.objects o
         where o.bucket_id = 'runde2' and (storage.foldername(o.name))[1] = auth.uid()::text) < 100);

drop policy if exists r2_read on storage.objects;
create policy r2_read on storage.objects for select to authenticated
  using (bucket_id = 'runde2' and ((storage.foldername(name))[1] = auth.uid()::text or public.is_admin()));

-- Eleven kan slette egne billeder, men ikke dem, der allerede har fået feedback. Administratorer kan slette alt.
drop policy if exists r2_delete on storage.objects;
create policy r2_delete on storage.objects for delete to authenticated
  using (bucket_id = 'runde2' and (public.is_admin() or (
    (storage.foldername(name))[1] = auth.uid()::text
    and not exists (select 1 from public.r2_submissions s
                    where s.user_id = auth.uid() and s.reviewed_at is not null and storage.objects.name = any(s.images)))));

-- Indsend en løsning: billeder (uploadet først) og/eller LaTeX skrevet på siden. Returnerer {id}.
drop function if exists public.r2_submit(text, text[], text); -- før p_tex; ældre sider kalder stadig med tre argumenter
create or replace function public.r2_submit(p_problem text, p_images text[], p_note text, p_tex text default null) returns json
language plpgsql volatile security definer set search_path = public as $$
declare
  uid uuid := auth.uid();
  n int := coalesce(array_length(p_images, 1), 0);
  img text;
  sid bigint;
begin
  if uid is null then
    raise exception 'Du er ikke logget ind.';
  end if;
  if not exists (select 1 from public.profiles where user_id = uid) then
    raise exception 'Vælg et navn, før du indsender.';
  end if;
  if not exists (select 1 from public.r2_problems where id = p_problem and opens_at <= now()) then
    raise exception 'Ukendt opgave.';
  end if;
  p_images := coalesce(p_images, '{}');
  p_tex := nullif(btrim(coalesce(p_tex, ''), E' \t\r\n'), '');
  if char_length(p_tex) > 50000 then
    raise exception 'LaTeX-teksten er for lang (højst 50.000 tegn).';
  end if;
  if p_tex is null and n < 1 or n > 6 then
    raise exception 'Indsend 1–6 billeder, eller skriv løsningen i LaTeX.';
  end if;
  if (select count(distinct x) from unnest(p_images) x) <> n then
    raise exception 'Det samme billede er med to gange.';
  end if;
  foreach img in array p_images loop
    if img is null or img !~ ('^' || uid::text || '/[0-9a-f-]{36}\.(jpg|png|webp)$') then
      raise exception 'Ugyldigt billede.';
    end if;
  end loop;
  p_note := nullif(btrim(coalesce(p_note, '')), '');
  if char_length(p_note) > 2000 then
    raise exception 'Kommentaren er for lang (højst 2000 tegn).';
  end if;

  perform pg_advisory_xact_lock(hashtext('r2/' || uid::text || '/' || p_problem));
  if exists (select 1 from public.r2_submissions where user_id = uid and problem_id = p_problem and reviewed_at is null) then
    raise exception 'Du har allerede en løsning, der venter på feedback. Træk den tilbage, hvis du vil sende en ny.';
  end if;
  if (select count(*) from public.r2_submissions where user_id = uid and problem_id = p_problem) >= 10 then
    raise exception 'Du har indsendt 10 løsninger til denne opgave. Spørg en mentor.';
  end if;
  if exists (select 1 from public.r2_submissions s where s.images && p_images) then
    raise exception 'Billedet er allerede brugt.';
  end if;
  insert into public.r2_submissions (user_id, problem_id, images, note, tex) values (uid, p_problem, p_images, p_note, p_tex)
    returning id into sid;
  return json_build_object('id', sid);
end;
$$;

-- Træk en løsning tilbage, før der er givet feedback. Returnerer billedstierne, som hjemmesiden så sletter i Storage.
create or replace function public.r2_withdraw(p_id bigint) returns text[]
language plpgsql volatile security definer set search_path = public as $$
declare
  imgs text[];
begin
  delete from public.r2_submissions where id = p_id and user_id = auth.uid() and reviewed_at is null
    returning images into imgs;
  if imgs is null then
    raise exception 'Løsningen kan ikke trækkes tilbage (den har måske lige fået feedback).';
  end if;
  return imgs;
end;
$$;

-- Eleven har set feedbacken på en opgave.
create or replace function public.r2_seen(p_problem text) returns void
language sql volatile security definer set search_path = public as $$
  update public.r2_submissions set seen_at = now()
  where user_id = auth.uid() and problem_id = p_problem and reviewed_at is not null and seen_at is null;
$$;

-- Alt til retning: opgaver med svar/idé og alle indsendelser med elevens navn og e-mail. Kun for administratorer.
create or replace function public.admin_r2() returns json
language plpgsql stable security definer set search_path = public as $$
begin
  if not public.is_admin() then
    raise exception 'Kun for administratorer.';
  end if;
  return json_build_object(
    'problems', coalesce((
      select json_agg(json_build_object('id', p.id, 'topic', p.topic, 'nr', p.nr, 'source', p.source, 'text', p.text,
                                        'figure', p.figure, 'answer', k.answer, 'idea', k.idea,
                                        'concept', p.concept, 'niveau', p.niveau, 'tal', k.tal) order by p.concept nulls first, p.topic, p.nr)
      from public.r2_problems p left join public.r2_keys k on k.problem_id = p.id), '[]'::json),
    'submissions', coalesce((
      select json_agg(json_build_object('id', s.id, 'problem_id', s.problem_id, 'user_id', s.user_id,
                                        'name', pr.display_name, 'email', au.email, 'images', s.images, 'note', s.note,
                                        'created_at', s.created_at, 'verdict', s.verdict, 'feedback', s.feedback,
                                        'reviewed_by', s.reviewed_by, 'reviewed_at', s.reviewed_at, 'seen_at', s.seen_at,
                                        'tex', s.tex, 'latex', s.latex, 'latex_meta', s.latex_meta,
                                        'latex_queue', (select json_build_object('requested_at', q.requested_at, 'error', q.error, 'claimed_at', q.claimed_at,
                                                                 'worker_seen', (select max(w.last_seen) from public.latex_worker w))
                                                        from public.r2_latex_queue q where q.submission_id = s.id),
                                        'hint_at', (select h.at from public.r2_hints h
                                                    where h.user_id = s.user_id and h.problem_id = s.problem_id))
                      order by s.created_at)
      from public.r2_submissions s join auth.users au on au.id = s.user_id
      left join public.profiles pr on pr.user_id = s.user_id), '[]'::json)
  );
end;
$$;

-- Plads brugt i bucket 'runde2'. security invoker: læser storage.objects gennem administratorens egen læseadgang.
create or replace function public.admin_r2_storage() returns json
language sql stable security invoker set search_path = public as $$
  select json_build_object('files', count(*), 'bytes', coalesce(sum((o.metadata ->> 'size')::bigint), 0))
  from storage.objects o where o.bucket_id = 'runde2' and public.is_admin();
$$;

-- Giv (eller ret) feedback. Eleven får den markeret som ny.
create or replace function public.admin_r2_feedback(p_id bigint, p_verdict text, p_feedback text) returns json
language plpgsql volatile security definer set search_path = public as $$
declare
  who text;
  s public.r2_submissions;
begin
  if not public.is_admin() then
    raise exception 'Kun for administratorer.';
  end if;
  if p_verdict is null or p_verdict not in ('loest', 'delvis', 'ikke') then
    raise exception 'Vælg en vurdering.';
  end if;
  p_feedback := nullif(btrim(coalesce(p_feedback, '')), '');
  if char_length(p_feedback) > 5000 then
    raise exception 'Feedbacken er for lang (højst 5000 tegn).';
  end if;
  select coalesce(pr.display_name, split_part(auth.jwt() ->> 'email', '@', 1)) into who
    from (select 1) x left join public.profiles pr on pr.user_id = auth.uid();
  update public.r2_submissions set verdict = p_verdict, feedback = p_feedback, reviewed_by = who,
    reviewed_at = now(), seen_at = null
    where id = p_id returning * into s;
  if not found then
    raise exception 'Løsningen findes ikke (længere).';
  end if;
  return json_build_object('id', s.id, 'verdict', s.verdict, 'feedback', s.feedback, 'reviewed_by', s.reviewed_by,
                           'reviewed_at', s.reviewed_at);
end;
$$;

-- Slet en indsendelse (fx et forkert billede). Returnerer billedstierne, som hjemmesiden sletter i Storage.
create or replace function public.admin_r2_delete(p_id bigint) returns text[]
language plpgsql volatile security definer set search_path = public as $$
declare
  imgs text[];
begin
  if not public.is_admin() then
    raise exception 'Kun for administratorer.';
  end if;
  delete from public.r2_submissions where id = p_id returning images into imgs;
  return coalesce(imgs, '{}');
end;
$$;

revoke all on function public.r2_submit(text, text[], text, text), public.r2_withdraw(bigint), public.r2_seen(text),
  public.admin_r2(), public.admin_r2_storage(), public.admin_r2_feedback(bigint, text, text), public.admin_r2_delete(bigint)
  from public, anon;
grant execute on function public.r2_submit(text, text[], text, text), public.r2_withdraw(bigint), public.r2_seen(text),
  public.admin_r2(), public.admin_r2_storage(), public.admin_r2_feedback(bigint, text, text), public.admin_r2_delete(bigint)
  to authenticated;

-- ================================================================== Roller: admin og assistent
-- admins-tabellen har nu en rolle. 'admin' kan alt (også styre holdet af assistenter); 'assistent' har admin-adgang
-- (ser alt og giver feedback), men kan ikke tilføje/fjerne andre. topics: de emner assistenten retter (null = alle).
-- notify: mail ved hver ny Runde 2-løsning i ens emner (null = ja for assistenter, nej for admins).

alter table public.admins add column if not exists role text not null default 'admin';
alter table public.admins add column if not exists topics text[];
alter table public.admins add column if not exists notify boolean;
alter table public.admins add column if not exists added_at timestamptz not null default now();
do $$ begin
  alter table public.admins add constraint admins_role_check check (role in ('admin', 'assistent'));
exception when duplicate_object then null;
end $$;
do $$ begin
  alter table public.admins add constraint admins_topics_check
    check (topics is null or topics <@ array['algebra', 'kombinatorik', 'talteori', 'geometri']);
exception when duplicate_object then null;
end $$;

-- Egen rolle: {role, topics, notify} eller null, hvis man hverken er admin eller assistent.
create or replace function public.my_staff() returns json
language sql stable security definer set search_path = public as $$
  select json_build_object('role', a.role, 'topics', a.topics, 'notify', coalesce(a.notify, a.role = 'assistent'))
  from public.admins a where lower(a.email) = lower(auth.jwt() ->> 'email');
$$;

create or replace function public.is_owner() returns boolean
language sql stable security definer set search_path = public as $$
  select exists (select 1 from public.admins a where lower(a.email) = lower(auth.jwt() ->> 'email') and a.role = 'admin');
$$;

-- Holdet (admins og assistenter) med visningsnavn, hvis de har logget ind. Kun for admins.
create or replace function public.admin_staff() returns json
language plpgsql stable security definer set search_path = public as $$
begin
  if not public.is_owner() then
    raise exception 'Kun for administratorer.';
  end if;
  return coalesce((
    select json_agg(json_build_object('email', lower(a.email), 'role', a.role, 'topics', a.topics,
                                      'notify', coalesce(a.notify, a.role = 'assistent'), 'name', pr.display_name,
                                      'me', lower(a.email) = lower(auth.jwt() ->> 'email'))
                    order by a.role, lower(a.email))
    from public.admins a
    left join auth.users au on lower(au.email) = lower(a.email)
    left join public.profiles pr on pr.user_id = au.id), '[]'::json);
end;
$$;

-- Tilføj eller ret en admin/assistent. Kun for admins. Der skal altid være mindst én admin.
create or replace function public.admin_set_staff(p_email text, p_role text, p_topics text[], p_notify boolean) returns void
language plpgsql volatile security definer set search_path = public as $$
begin
  if not public.is_owner() then
    raise exception 'Kun for administratorer.';
  end if;
  p_email := lower(btrim(coalesce(p_email, '')));
  if p_email !~ '^[^@\s]+@[^@\s]+\.[^@\s]+$' then
    raise exception 'Ugyldig e-mail.';
  end if;
  if p_role is null or p_role not in ('admin', 'assistent') then
    raise exception 'Ukendt rolle.';
  end if;
  if p_email = lower(auth.jwt() ->> 'email') and p_role <> 'admin' then
    raise exception 'Du kan ikke fjerne din egen admin-rolle.';
  end if;
  if p_topics is not null and (cardinality(p_topics) = 0
      or not p_topics <@ array['algebra', 'kombinatorik', 'talteori', 'geometri']) then
    raise exception 'Ukendt emne.';
  end if;
  update public.admins set role = p_role, topics = p_topics, notify = p_notify where lower(email) = p_email;
  if not found then
    insert into public.admins (email, role, topics, notify) values (p_email, p_role, p_topics, p_notify);
  end if;
  if not exists (select 1 from public.admins where role = 'admin') then
    raise exception 'Der skal være mindst én admin.';
  end if;
end;
$$;

create or replace function public.admin_remove_staff(p_email text) returns void
language plpgsql volatile security definer set search_path = public as $$
begin
  if not public.is_owner() then
    raise exception 'Kun for administratorer.';
  end if;
  if lower(btrim(p_email)) = lower(auth.jwt() ->> 'email') then
    raise exception 'Du kan ikke fjerne dig selv.';
  end if;
  delete from public.admins where lower(email) = lower(btrim(p_email));
end;
$$;

-- Slå mails om nye løsninger til/fra for én selv (admins og assistenter).
create or replace function public.staff_set_notify(p_notify boolean) returns void
language plpgsql volatile security definer set search_path = public as $$
begin
  update public.admins set notify = coalesce(p_notify, false) where lower(email) = lower(auth.jwt() ->> 'email');
  if not found then
    raise exception 'Kun for administratorer og assistenter.';
  end if;
end;
$$;

revoke all on function public.my_staff(), public.is_owner(), public.admin_staff(),
  public.admin_set_staff(text, text, text[], boolean), public.admin_remove_staff(text), public.staff_set_notify(boolean)
  from public, anon;
grant execute on function public.my_staff(), public.is_owner(), public.admin_staff(),
  public.admin_set_staff(text, text, text[], boolean), public.admin_remove_staff(text), public.staff_set_notify(boolean)
  to authenticated;

-- Afmeld mails med ét klik fra mailen (uden login). Kaldes kun af Edge Function 'notify' med service-nøglen, efter den
-- har tjekket linkets signatur. Kan slås til igen under Admin → Besvarelser.
create or replace function public.staff_unsubscribe(p_email text) returns boolean
language sql volatile security definer set search_path = public as $$
  update public.admins set notify = false where lower(email) = lower(btrim(p_email)) returning true;
$$;
revoke all on function public.staff_unsubscribe(text) from public, anon, authenticated;
grant execute on function public.staff_unsubscribe(text) to service_role;

-- ------------------------------------------------------------------ notifikation ved ny løsning
-- Ved hver ny indsendelse bygger r2_notification() én mail pr. modtager (assistenter, og admins der har slået det til,
-- hvis emnet passer) med hvor mange løsninger modtageren nu har til rettelse. Triggeren sender den med pg_net til
-- Edge Function 'notify' (supabase/functions/notify), som sender mailene over SMTP. URL og hemmelighed ligger i
-- Supabase Vault (r2_notify_url, r2_notify_secret); mangler de (eller pg_net), sker der intet, og indsendelsen
-- virker som før.

create or replace function public.r2_notification(p_id bigint) returns json
language sql stable security definer set search_path = public as $$
  with s as (
    select s.*, p.topic, p.nr, p.source, pr.display_name
    from public.r2_submissions s join public.r2_problems p on p.id = s.problem_id
    left join public.profiles pr on pr.user_id = s.user_id
    where s.id = p_id
  ),
  rcpt as (
    select lower(a.email) as email, a.topics, a.role
    from public.admins a, s
    where coalesce(a.notify, a.role = 'assistent') and (a.topics is null or s.topic = any(a.topics))
  ),
  pending as (
    select r.email, p.topic, p.nr, count(*)::int as n
    from rcpt r join public.r2_submissions x on x.reviewed_at is null
    join public.r2_problems p on p.id = x.problem_id and (r.topics is null or p.topic = any(r.topics))
    group by r.email, p.topic, p.nr
  ),
  per as (
    select r.email, r.role, coalesce(sum(pe.n), 0)::int as total,
           string_agg(initcap(pe.topic) || ' ' || pe.nr || case when pe.n > 1 then ' (' || pe.n || ')' else '' end,
                      ', ' order by pe.topic, pe.nr) as list
    from rcpt r left join pending pe on pe.email = r.email
    group by r.email, r.role
  )
  select json_build_object('submission', s.id, 'messages', coalesce((
    select json_agg(json_build_object(
      'to', per.email,
      'subject', format('Ny løsning: %s %s fra %s', initcap(s.topic), s.nr, coalesce(s.display_name, 'en elev')),
      'text', format(E'%s har indsendt en løsning til %s · opgave %s (%s), %s.\n%s\nDu har nu %s %s at rette: %s.\n\nRet den her: https://mabugi.github.io/mentorgruppen/#admin/r2/%s\n\n(Du får denne mail, fordi du er %s i Mentorgruppen. Du kan altid slå mails fra under Admin → Besvarelser eller med linket herunder.)',
        coalesce(s.display_name, 'En elev'), initcap(s.topic), s.nr, s.source,
        concat_ws(' + ', case when s.tex is not null then 'skrevet i LaTeX' end,
                  case cardinality(s.images) when 0 then null when 1 then '1 side' else cardinality(s.images) || ' sider' end),
        case when s.note is null then '' else E'\nKommentar: "' || s.note || E'"\n' end,
        per.total, case when per.total = 1 then 'løsning' else 'løsninger' end, coalesce(per.list, 'ingen'),
        s.id, per.role)
    ) order by per.email) from per), '[]'::json))
  from s;
$$;
revoke all on function public.r2_notification(bigint) from public, anon, authenticated;

do $$ begin
  create extension if not exists pg_net;
exception when others then
  raise notice 'pg_net findes ikke her; notifikationer er slået fra.';
end $$;

create or replace function public.r2_notify_trigger() returns trigger
language plpgsql security definer set search_path = public as $$
declare
  url text;
  secret text;
begin
  if to_regclass('vault.decrypted_secrets') is null or to_regnamespace('net') is null then
    return new;
  end if;
  execute $q$select (select decrypted_secret from vault.decrypted_secrets where name = 'r2_notify_url'),
                    (select decrypted_secret from vault.decrypted_secrets where name = 'r2_notify_secret')$q$
    into url, secret;
  if url is null or secret is null then
    return new;
  end if;
  execute 'select net.http_post(url := $1, body := $2, headers := $3)'
    using url, public.r2_notification(new.id)::jsonb,
          jsonb_build_object('Content-Type', 'application/json', 'x-notify-secret', secret);
  return new;
exception when others then
  raise warning 'Runde 2-notifikation fejlede: %', sqlerrm; -- en fejlet mail må aldrig stoppe en indsendelse
  return new;
end;
$$;
drop trigger if exists r2_notify on public.r2_submissions;
create trigger r2_notify after insert on public.r2_submissions for each row execute function public.r2_notify_trigger();

-- ------------------------------------------------------------------ LaTeX (AI-transskription af billederne)
-- Knappen "LaTeX" sætter løsningen i kø (admin_r2_request_latex). LaTeX-workeren (tools/latex_worker.mjs, Claude Code
-- på en mentors PC) henter køen, transskriberer billederne og gemmer resultatet i r2_submissions.latex.

-- Det Edge Function'en skal bruge: billederne, opgaveteksten og et evt. gemt resultat. Kun for admins/assistenter.
create or replace function public.admin_r2_latex_job(p_id bigint) returns json
language plpgsql stable security definer set search_path = public as $$
declare
  r json;
begin
  if not public.is_admin() then
    raise exception 'Kun for administratorer.';
  end if;
  select json_build_object('id', s.id, 'images', s.images, 'latex', s.latex, 'latex_meta', s.latex_meta,
                           'problem', p.text, 'source', p.source)
    into r
    from public.r2_submissions s join public.r2_problems p on p.id = s.problem_id where s.id = p_id;
  if r is null then
    raise exception 'Løsningen findes ikke.';
  end if;
  return r;
end;
$$;

create or replace function public.admin_r2_save_latex(p_id bigint, p_latex text, p_meta jsonb) returns void
language plpgsql volatile security definer set search_path = public as $$
begin
  if not public.is_admin() then
    raise exception 'Kun for administratorer.';
  end if;
  if char_length(p_latex) > 100000 then
    raise exception 'LaTeX-teksten er for lang.';
  end if;
  update public.r2_submissions
    set latex = nullif(btrim(p_latex), ''),
        latex_meta = case when p_meta is null then latex_meta else p_meta || jsonb_build_object('at', now()) end
    where id = p_id;
  if not found then
    raise exception 'Løsningen findes ikke.';
  end if;
end;
$$;

-- Samlet AI-forbrug (vises under Admin → Besvarelser).
create or replace function public.admin_r2_ai_usage() returns json
language plpgsql stable security definer set search_path = public as $$
begin
  if not public.is_admin() then
    raise exception 'Kun for administratorer.';
  end if;
  return (select json_build_object('conversions', count(*),
                                   'input_tokens', coalesce(sum((latex_meta ->> 'input_tokens')::bigint), 0),
                                   'output_tokens', coalesce(sum((latex_meta ->> 'output_tokens')::bigint), 0),
                                   'cost_usd', coalesce(sum((latex_meta ->> 'cost_usd')::numeric), 0))
          from public.r2_submissions where latex_meta ? 'output_tokens');
end;
$$;

revoke all on function public.admin_r2_latex_job(bigint), public.admin_r2_save_latex(bigint, text, jsonb),
  public.admin_r2_ai_usage() from public, anon;
grant execute on function public.admin_r2_latex_job(bigint), public.admin_r2_save_latex(bigint, text, jsonb),
  public.admin_r2_ai_usage() to authenticated;

-- Sæt en løsning i kø til LaTeX-workeren (også "Lav igen": den gamle LaTeX bliver stående, til den nye er klar).
create or replace function public.admin_r2_request_latex(p_id bigint, p_urls text[]) returns json
language plpgsql volatile security definer set search_path = public as $$
begin
  if not public.is_admin() then
    raise exception 'Kun for administratorer.';
  end if;
  if not exists (select 1 from public.r2_submissions where id = p_id) then
    raise exception 'Løsningen findes ikke.';
  end if;
  if coalesce(array_length(p_urls, 1), 0) not between 1 and 10
     or exists (select 1 from unnest(p_urls) u where u !~ '^https://') then
    raise exception 'Ugyldige billedlinks.';
  end if;
  insert into public.r2_latex_queue (submission_id, urls, requested_by) values (p_id, p_urls, auth.uid())
    on conflict (submission_id) do update
      set urls = excluded.urls, requested_at = now(), requested_by = excluded.requested_by, error = null, claimed_at = null;
  return json_build_object('requested_at', now(), 'error', null,
                           'worker_seen', (select max(last_seen) from public.latex_worker));
end;
$$;
revoke all on function public.admin_r2_request_latex(bigint, text[]) from public, anon;
grant execute on function public.admin_r2_request_latex(bigint, text[]) to authenticated;

-- Workerens funktioner: kaldes med den offentlige nøgle + workerens hemmelige nøgle (p_token).
create or replace function public.latex_worker_check(p_token text) returns void
language plpgsql volatile security definer set search_path = public as $$
begin
  update public.latex_worker set last_seen = now()
    where token_hash = encode(sha256(convert_to(coalesce(p_token, ''), 'UTF8')), 'hex');
  if not found then
    raise exception 'Ugyldig worker-nøgle.';
  end if;
end;
$$;
revoke all on function public.latex_worker_check(text) from public, anon, authenticated;

create or replace function public.latex_worker_jobs(p_token text) returns json
language plpgsql volatile security definer set search_path = public as $$
declare
  r json;
begin
  perform public.latex_worker_check(p_token);
  with claimed as (
    update public.r2_latex_queue set claimed_at = now()
      where error is null and (claimed_at is null or claimed_at < now() - interval '10 minutes')
      returning submission_id, urls, requested_at
  )
  select coalesce(json_agg(json_build_object('id', c.submission_id, 'urls', c.urls, 'problem', p.text, 'source', p.source)
                           order by c.requested_at), '[]'::json)
    into r
    from claimed c
    join public.r2_submissions s on s.id = c.submission_id
    join public.r2_problems p on p.id = s.problem_id;
  return r;
end;
$$;

-- Antal ventende job uden at tage dem (GitHub Actions installerer kun Claude Code, når der er noget at lave).
create or replace function public.latex_worker_pending(p_token text) returns integer
language plpgsql volatile security definer set search_path = public as $$
begin
  perform public.latex_worker_check(p_token);
  return (select count(*) from public.r2_latex_queue
          where error is null and (claimed_at is null or claimed_at < now() - interval '10 minutes'));
end;
$$;

create or replace function public.latex_worker_save(p_token text, p_id bigint, p_latex text, p_meta jsonb) returns void
language plpgsql volatile security definer set search_path = public as $$
begin
  perform public.latex_worker_check(p_token);
  if char_length(p_latex) > 100000 then
    raise exception 'LaTeX-teksten er for lang.';
  end if;
  update public.r2_submissions
    set latex = nullif(btrim(p_latex), ''), latex_meta = coalesce(p_meta, '{}'::jsonb) || jsonb_build_object('at', now())
    where id = p_id;
  delete from public.r2_latex_queue where submission_id = p_id;
end;
$$;

create or replace function public.latex_worker_fail(p_token text, p_id bigint, p_error text) returns void
language plpgsql volatile security definer set search_path = public as $$
begin
  perform public.latex_worker_check(p_token);
  update public.r2_latex_queue set error = left(coalesce(nullif(btrim(p_error), ''), 'Ukendt fejl.'), 500)
    where submission_id = p_id;
end;
$$;
revoke all on function public.latex_worker_jobs(text), public.latex_worker_pending(text),
  public.latex_worker_save(text, bigint, text, jsonb), public.latex_worker_fail(text, bigint, text) from public;
grant execute on function public.latex_worker_jobs(text), public.latex_worker_pending(text),
  public.latex_worker_save(text, bigint, text, jsonb), public.latex_worker_fail(text, bigint, text) to anon, authenticated;

-- ================================================================== Runde 2: hint og videoer
-- Hint: eleven kan se opgavens idé (r2_keys.idea) gennem r2_hint(), men kun for åbne opgaver. Første gang logges i
-- r2_hints, så mentoren kan se "brugte hint" ved løsningen (admin_r2 → hint_at).
create table if not exists public.r2_hints (
  user_id    uuid not null references auth.users(id) on delete cascade,
  problem_id text not null references public.r2_problems(id) on delete cascade,
  at         timestamptz not null default now(),
  primary key (user_id, problem_id)
);
alter table public.r2_hints enable row level security;
revoke all on public.r2_hints from anon, authenticated;
grant select on public.r2_hints to authenticated;
drop policy if exists r2_hints_own on public.r2_hints;
create policy r2_hints_own on public.r2_hints for select to authenticated using (user_id = auth.uid());

create or replace function public.r2_hint(p_problem text) returns text
language plpgsql volatile security definer set search_path = public as $$
declare
  h text;
begin
  if auth.uid() is null then
    raise exception 'Du er ikke logget ind.';
  end if;
  if not exists (select 1 from public.r2_problems where id = p_problem and opens_at <= now()) then
    raise exception 'Ukendt opgave.';
  end if;
  select idea into h from public.r2_keys where problem_id = p_problem;
  if h is null then
    raise exception 'Der er intet hint til denne opgave.';
  end if;
  insert into public.r2_hints (user_id, problem_id) values (auth.uid(), p_problem) on conflict do nothing;
  return h;
end;
$$;
revoke all on function public.r2_hint(text) from public, anon;
grant execute on function public.r2_hint(text) to authenticated;

-- Videoer: den PRIVATE bucket 'r2_media' har '<slug>/opgave.mp4' (animation af opsætningen) og '<slug>/loesning.mp4'
-- (løsningsvideo), hvor slug er opgavens id uden 'r2/' og med '_' for '/', fx 'r2/2023-24/runde2-1' -> '2023-24_runde2-1'.
-- Filerne uploades kun med service-nøglen (tools/upload_r2_media.py); der er ingen insert-policy for elever.
-- Hjemmesiden henter signerede links, og signeringen går gennem læse-policyen nedenfor:
--   opgave.mp4:   alle indloggede, når opgaven er åben;
--   loesning.mp4: kun når eleven selv har en løsning til opgaven, som har fået feedback (reviewed_at er sat);
--   administratorer og assistenter: alt.
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('r2_media', 'r2_media', false, 52428800, array['video/mp4'])
on conflict (id) do update set public = false, file_size_limit = excluded.file_size_limit,
  allowed_mime_types = excluded.allowed_mime_types;

create or replace function public.r2_media_problem(p_name text) returns text
language sql immutable as $$
  select 'r2/' || replace(split_part(p_name, '/', 1), '_', '/')
$$;
grant execute on function public.r2_media_problem(text) to authenticated;

-- Læseretten afgøres i en security definer-funktion (ingen underforespørgsler i selve policyen: r2_upload læser
-- storage.objects i sin egen policy, og så ville Postgres melde "infinite recursion").
create or replace function public.r2_media_allowed(p_name text) returns boolean
language sql stable security definer set search_path = public as $$
  select auth.uid() is not null and (
    public.is_admin()
    or (split_part(p_name, '/', 2) = 'opgave.mp4'
        and exists (select 1 from public.r2_problems p where p.id = public.r2_media_problem(p_name) and p.opens_at <= now()))
    or (split_part(p_name, '/', 2) = 'loesning.mp4'
        and exists (select 1 from public.r2_submissions s
                    where s.user_id = auth.uid() and s.problem_id = public.r2_media_problem(p_name)
                      and s.reviewed_at is not null)))
$$;
revoke all on function public.r2_media_allowed(text) from public, anon;
grant execute on function public.r2_media_allowed(text) to authenticated;

drop policy if exists r2_media_read on storage.objects;
create policy r2_media_read on storage.objects for select to authenticated
  using (bucket_id = 'r2_media' and public.r2_media_allowed(name));


-- ================================================================== Koncepter (træet)
-- Hvert koncept (fx Brøker, Vinkeljagten) har en række opgaver i r2_problems med concept sat. Eleven kan skrive et tal
-- (r2_check, ubegrænset antal forsøg; facit vises aldrig) og/eller indsende en løsning som billeder (r2_submit, som
-- Runde 2). Hint = r2_keys.idea (r2_hint). Løsningen (r2_keys.loesning + loesning.mp4) låses op af r2_unlocked():
--   opgaven er løst (rigtigt tal eller vurderingen 'loest'), eller en løsning har fået feedback, eller
--   hintet er brugt OG (mindst 3 forkerte tal ELLER mindst 15 minutter siden opgaven blev åbnet første gang).

create table if not exists public.r2_attempts (
  id         bigint generated always as identity primary key,
  user_id    uuid not null references auth.users(id) on delete cascade,
  problem_id text not null references public.r2_problems(id) on delete cascade,
  svar       text not null check (char_length(svar) <= 120),
  rigtig     boolean not null,
  at         timestamptz not null default now()
);
create index if not exists r2_attempts_user_idx on public.r2_attempts (user_id, problem_id);
create table if not exists public.r2_opened (
  user_id    uuid not null references auth.users(id) on delete cascade,
  problem_id text not null references public.r2_problems(id) on delete cascade,
  at         timestamptz not null default now(),
  primary key (user_id, problem_id)
);
alter table public.r2_attempts enable row level security;
alter table public.r2_attempts drop constraint if exists r2_attempts_svar_check;
alter table public.r2_attempts add constraint r2_attempts_svar_check check (char_length(svar) <= 120);
alter table public.r2_opened enable row level security;
revoke all on public.r2_attempts, public.r2_opened from anon, authenticated;
grant select on public.r2_attempts, public.r2_opened to authenticated;
drop policy if exists r2_attempts_own on public.r2_attempts;
create policy r2_attempts_own on public.r2_attempts for select to authenticated using (user_id = auth.uid());
drop policy if exists r2_opened_own on public.r2_opened;
create policy r2_opened_own on public.r2_opened for select to authenticated using (user_id = auth.uid());

-- Et talsvar som tal: '12', '-3', '2,5', ' 0.75 ', '3/4', '−1/2'. null, hvis det ikke er et tal.
create or replace function public.r2_num(p text) returns numeric
language plpgsql immutable as $$
declare
  s text := replace(replace(replace(replace(coalesce(p, ''), ' ', ''), chr(160), ''), ',', '.'), '−', '-');
  d numeric;
begin
  if s ~ '^[+-]?([0-9]+\.?[0-9]*|\.[0-9]+)$' then
    return round(s::numeric, 9);
  end if;
  if s ~ '^[+-]?[0-9]+/[+-]?[0-9]+$' then
    d := split_part(s, '/', 2)::numeric;
    if d = 0 then return null; end if;
    return round(split_part(s, '/', 1)::numeric / d, 9);
  end if;
  -- Store tal som potenser og simple udtryk: 5^65, 2^98-1, 4^20-12*2^18 (ingen parenteser; ^ før gange før plus/minus).
  s := replace(replace(replace(s, '·', '*'), '×', '*'), '**', '^');
  if s ~ '^[+-]?[0-9]+(\^[0-9]+)?(\*[0-9]+(\^[0-9]+)?)*([+-][0-9]+(\^[0-9]+)?(\*[0-9]+(\^[0-9]+)?)*)*$' and length(s) <= 60 then
    declare
      total numeric := 0;
      led numeric;
      fortegn int;
      m text[];
      f text;
    begin
      for m in select regexp_matches(s, '([+-]?)([0-9^*]+)', 'g') loop
        fortegn := case when m[1] = '-' then -1 else 1 end;
        led := 1;
        foreach f in array string_to_array(m[2], '*') loop
          if position('^' in f) > 0 then
            -- Loft over eksponenten og antallet af cifre, så ingen kan sætte serveren til at regne på 9^9999999.
            if length(split_part(f, '^', 2)) > 4 or split_part(f, '^', 2)::int > 2500
               or split_part(f, '^', 2)::int * length(split_part(f, '^', 1)) > 8000 then return null; end if;
            led := led * power(split_part(f, '^', 1)::numeric, split_part(f, '^', 2)::int);
          else
            led := led * f::numeric;
          end if;
        end loop;
        total := total + fortegn * led;
      end loop;
      return trunc(total); -- kun heltal her, så ingen decimaler
    end;
  end if;
  return null;
end;
$$;
grant execute on function public.r2_num(text) to authenticated;

-- Grænserne for at låse løsningen op uden at have løst opgaven.
create or replace function public.r2_unlock_tries() returns int language sql immutable as $$ select 3 $$;
create or replace function public.r2_unlock_minutes() returns int language sql immutable as $$ select 15 $$;

-- Har eleven løst samme opgave et andet sted (r2_problems.ens)? Returnerer id'et på den, der er løst, ellers null.
create or replace function public.r2_loest_andetsteds(p_user uuid, p_problem text) returns text
language sql stable security definer set search_path = public as $$
  select q.id from public.r2_problems p join public.r2_problems q on q.ens = p.ens and q.id <> p.id
   where p.id = p_problem and p.ens is not null
     and (exists (select 1 from public.r2_attempts a where a.user_id = p_user and a.problem_id = q.id and a.rigtig)
       or exists (select 1 from public.r2_submissions s where s.user_id = p_user and s.problem_id = q.id and s.verdict = 'loest'))
   order by q.concept like 'arkiv-%', q.id limit 1
$$;
revoke all on function public.r2_loest_andetsteds(uuid, text) from public, anon, authenticated;

create or replace function public.r2_unlocked(p_user uuid, p_problem text) returns boolean
language sql stable security definer set search_path = public as $$
  select exists (select 1 from public.r2_attempts a where a.user_id = p_user and a.problem_id = p_problem and a.rigtig)
      or public.r2_loest_andetsteds(p_user, p_problem) is not null
      or exists (select 1 from public.r2_submissions s where s.user_id = p_user and s.problem_id = p_problem
                 and s.reviewed_at is not null)
      or (exists (select 1 from public.r2_hints h where h.user_id = p_user and h.problem_id = p_problem)
          and ((select count(*) from public.r2_attempts a where a.user_id = p_user and a.problem_id = p_problem
                and not a.rigtig) >= public.r2_unlock_tries()
               or exists (select 1 from public.r2_opened o where o.user_id = p_user and o.problem_id = p_problem
                          and o.at <= now() - make_interval(mins => public.r2_unlock_minutes()))))
$$;
revoke all on function public.r2_unlocked(uuid, text) from public, anon, authenticated;

-- Eleven har åbnet opgaven (første gang gemmes; bruges til tidsgrænsen for løsningen).
create or replace function public.r2_open(p_problem text) returns void
language plpgsql volatile security definer set search_path = public as $$
begin
  if auth.uid() is null then
    raise exception 'Du er ikke logget ind.';
  end if;
  if not exists (select 1 from public.r2_problems where id = p_problem and opens_at <= now()) then
    raise exception 'Ukendt opgave.';
  end if;
  insert into public.r2_opened (user_id, problem_id) values (auth.uid(), p_problem) on conflict do nothing;
end;
$$;

-- Sammenligner to tal med en relativ tolerance (svar regnet ud i browseren som kommatal).
create or replace function public.r2_naer(a numeric, b numeric) returns boolean language sql immutable as $$
  select abs(a - b) <= 1e-6 * greatest(1, abs(b))
$$;

-- Er elevens værdier (p) lig facit (f)? Se kommentaren ved r2_keys.vaerdier.
create or replace function public.r2_vaerdier_ens(p_type text, p jsonb, f jsonb) returns boolean
language plpgsql immutable as $$
declare
  i int;
  j int;
  k int;
  brugt boolean[];
  fundet boolean;
begin
  if p is null or f is null then return false; end if;
  if p_type = 'udtryk' then
    if jsonb_typeof(p) <> 'array' or jsonb_array_length(p) <> jsonb_array_length(f) then return false; end if;
    for i in 0 .. jsonb_array_length(f) - 1 loop
      if jsonb_typeof(p -> i) <> 'number' or not public.r2_naer((p ->> i)::numeric, (f ->> i)::numeric) then return false; end if;
    end loop;
    return true;
  end if;
  -- loesninger: "alle", eller samme mængde af talsæt (hvert talsæt bruges én gang).
  if jsonb_typeof(f) = 'string' or jsonb_typeof(p) = 'string' then
    return jsonb_typeof(f) = 'string' and jsonb_typeof(p) = 'string' and f = p;
  end if;
  if jsonb_typeof(p) <> 'array' or jsonb_array_length(p) <> jsonb_array_length(f) then return false; end if;
  brugt := array_fill(false, array[greatest(jsonb_array_length(p), 1)]);
  for i in 0 .. jsonb_array_length(f) - 1 loop
    fundet := false;
    for j in 0 .. jsonb_array_length(p) - 1 loop
      continue when brugt[j + 1];
      continue when jsonb_typeof(p -> j) <> 'array' or jsonb_array_length(p -> j) <> jsonb_array_length(f -> i);
      fundet := true;
      for k in 0 .. jsonb_array_length(f -> i) - 1 loop
        if jsonb_typeof(p -> j -> k) <> 'number' or not public.r2_naer((p -> j ->> k)::numeric, (f -> i ->> k)::numeric) then
          fundet := false;
          exit;
        end if;
      end loop;
      if fundet then brugt[j + 1] := true; exit; end if;
    end loop;
    if not fundet then return false; end if;
  end loop;
  return true;
end;
$$;

drop function if exists public.r2_check(text, text);
create or replace function public.r2_check(p_problem text, p_svar text, p_vaerdier jsonb default null) returns json
language plpgsql volatile security definer set search_path = public as $$
declare
  uid uuid := auth.uid();
  facit text;
  fv jsonb;
  typ text;
  n numeric;
  ok boolean;
begin
  if uid is null then
    raise exception 'Du er ikke logget ind.';
  end if;
  select svartype into typ from public.r2_problems where id = p_problem and opens_at <= now() and numeric;
  if not found then
    raise exception 'Ukendt opgave.';
  end if;
  if (select count(*) from public.r2_attempts where user_id = uid and problem_id = p_problem) >= 200 then
    raise exception 'Du har prøvet rigtig mange gange. Spørg en mentor, eller indsend din løsning.';
  end if;
  select tal, vaerdier into facit, fv from public.r2_keys where problem_id = p_problem;
  if typ = 'tal' then
    n := public.r2_num(p_svar);
    if n is null then
      raise exception 'Skriv et tal, fx 12, 2,5, 3/4 eller 2^10.';
    end if;
    ok := facit is not null and public.r2_num(facit) = n;
  else
    if p_vaerdier is null then
      raise exception 'Svaret kunne ikke regnes ud. Genindlæs siden, og prøv igen.';
    end if;
    ok := public.r2_vaerdier_ens(typ, p_vaerdier, fv);
  end if;
  insert into public.r2_attempts (user_id, problem_id, svar, rigtig) values (uid, p_problem, left(trim(p_svar), 120), ok);
  insert into public.r2_opened (user_id, problem_id) values (uid, p_problem) on conflict do nothing;
  return json_build_object('rigtig', ok, 'unlocked', public.r2_unlocked(uid, p_problem));
end;
$$;

-- Løsningen (HTML), når den er låst op. Fejl før da, så den aldrig når browseren for tidligt.
create or replace function public.r2_loesning(p_problem text) returns text
language plpgsql stable security definer set search_path = public as $$
declare
  l text;
begin
  if auth.uid() is null then
    raise exception 'Du er ikke logget ind.';
  end if;
  if not exists (select 1 from public.r2_problems where id = p_problem and opens_at <= now()) then
    raise exception 'Ukendt opgave.';
  end if;
  if not (public.is_admin() or public.r2_unlocked(auth.uid(), p_problem)) then
    raise exception 'Løsningen er ikke låst op endnu.';
  end if;
  select loesning into l from public.r2_keys where problem_id = p_problem;
  return l;
end;
$$;

-- Status for alle åbne koncept-opgaver for den indloggede elev (fremdriften i træet og i fokus-tilstanden).
create or replace function public.koncept_status() returns json
language sql stable security definer set search_path = public as $$
  select coalesce(json_agg(json_build_object(
    'problem_id', p.id, 'concept', p.concept,
    'ens_fra', public.r2_loest_andetsteds(auth.uid(), p.id), -- samme opgave er løst her
    'solved', public.r2_loest_andetsteds(auth.uid(), p.id) is not null
           or exists (select 1 from public.r2_attempts a where a.user_id = auth.uid() and a.problem_id = p.id and a.rigtig)
           or exists (select 1 from public.r2_submissions s where s.user_id = auth.uid() and s.problem_id = p.id
                      and s.verdict = 'loest'),
    'pending', exists (select 1 from public.r2_submissions s where s.user_id = auth.uid() and s.problem_id = p.id
                       and s.reviewed_at is null),
    'wrong', (select count(*) from public.r2_attempts a where a.user_id = auth.uid() and a.problem_id = p.id and not a.rigtig),
    'hint', exists (select 1 from public.r2_hints h where h.user_id = auth.uid() and h.problem_id = p.id),
    'has_hint', exists (select 1 from public.r2_keys k where k.problem_id = p.id and k.idea is not null),
    'opened_at', (select o.at from public.r2_opened o where o.user_id = auth.uid() and o.problem_id = p.id),
    'unlocked', public.r2_unlocked(auth.uid(), p.id)) order by p.concept, p.nr), '[]'::json)
  from public.r2_problems p
  where p.concept is not null and p.opens_at <= now() and auth.uid() is not null
$$;

revoke all on function public.r2_open(text), public.r2_check(text, text, jsonb), public.r2_loesning(text), public.koncept_status()
  from public, anon;
grant execute on function public.r2_open(text), public.r2_check(text, text, jsonb), public.r2_loesning(text), public.koncept_status()
  to authenticated;

-- Løsningsvideoen følger samme regel som den skrevne løsning (erstatter definitionen ovenfor).
create or replace function public.r2_media_allowed(p_name text) returns boolean
language sql stable security definer set search_path = public as $$
  select auth.uid() is not null and (
    public.is_admin()
    or (split_part(p_name, '/', 2) = 'opgave.mp4'
        and exists (select 1 from public.r2_problems p where p.id = public.r2_media_problem(p_name) and p.opens_at <= now()))
    or (split_part(p_name, '/', 2) ~ '^loesning(_[0-9]{2})?\.mp4$' -- løsningsvideo eller et klip af gennemgangen
        and public.r2_unlocked(auth.uid(), public.r2_media_problem(p_name)))
    -- Koncept-videoer (træet): koncept/<koncept-id>/<navn>.mp4, fx koncept/pascal/del1.mp4, for alle indloggede.
    or (split_part(p_name, '/', 1) = 'koncept' and p_name ~ '^koncept/[a-z0-9-]+/[a-z0-9_-]+\.mp4$'))
$$;
revoke all on function public.r2_media_allowed(text) from public, anon;
grant execute on function public.r2_media_allowed(text) to authenticated;

-- ================================================================== Min træningsplan
-- Elevens mål til 2. runde ('1-2', '3' eller '4-5') fra ansøgningen (applications.goal, matchet på e-mail).
-- applications findes kun, når ansøgningsdelen af skemaet er kørt; ellers (og uden ansøgning) er målet null.
create or replace function public.mit_maal() returns text
language plpgsql stable security definer set search_path = public as $$
declare
  g text;
begin
  if auth.uid() is null or to_regclass('public.applications') is null then
    return null;
  end if;
  execute $q$select a.goal from public.applications a join auth.users u on lower(u.email) = lower(a.email)
             where u.id = auth.uid() order by a.created_at desc limit 1$q$ into g;
  return case g when 'Løse opgave 1-2' then '1-2' when 'Løse opgave 3' then '3' when 'Løse opgave 4-5' then '4-5' end;
end;
$$;
-- Målet for en given e-mail (samme regel som mit_maal); kun til brug inde i andre funktioner.
create or replace function public.maal_for(p_email text) returns text
language plpgsql stable security definer set search_path = public as $$
declare
  g text;
begin
  if to_regclass('public.applications') is null then
    return null;
  end if;
  execute $q$select goal from public.applications where lower(email) = lower($1) order by created_at desc limit 1$q$
    into g using p_email;
  return case g when 'Løse opgave 1-2' then '1-2' when 'Løse opgave 3' then '3' when 'Løse opgave 4-5' then '4-5' end;
end;
$$;
revoke all on function public.maal_for(text) from public, anon, authenticated;

-- Har denne e-mail ansøgt om 2. runde? (Samme forbehold som maal_for: tabellen oprettes længere nede.)
create or replace function public.har_ansoegt(p_email text) returns boolean
language plpgsql stable security definer set search_path = public as $$
declare f boolean;
begin
  if to_regclass('public.applications') is null then
    return false;
  end if;
  execute $q$select exists (select 1 from public.applications where lower(email) = lower($1))$q$ into f using p_email;
  return f;
end;
$$;
revoke all on function public.har_ansoegt(text) from public, anon, authenticated;

-- Admin → Overblik og Træningsplaner: alle elevers mål og fremdrift i koncept-opgaverne (kun administratorer og assistenter).
-- Elever = alle med en profil, som har ansøgt om 2. runde og ikke er på holdet (admins-tabellen).
create or replace function public.admin_koncepter() returns json
language plpgsql stable security definer set search_path = public as $$
begin
  if not public.is_admin() then
    raise exception 'Kun for administratorer.';
  end if;
  return json_build_object(
    'problems', coalesce((select json_agg(json_build_object('id', p.id, 'concept', p.concept, 'niveau', p.niveau,
                                                            'nr', p.nr, 'numeric', p.numeric, 'ens', p.ens) order by p.concept, p.nr)
                          from public.r2_problems p where p.concept is not null and p.concept not like 'arkiv-%'), '[]'::json),
    -- Præcis dem, der har ansøgt om 2. runde (én række pr. ansøgning), også dem uden konto endnu (has_account = false).
    'users', coalesce((
      select json_agg(json_build_object(
        'user_id', coalesce(u.id::text, 'ansoegning-' || ap.id), 'has_account', u.id is not null,
        'name', coalesce(pr.display_name, ap.name), 'email', coalesce(u.email, ap.email), 'goal', public.maal_for(ap.email),
        'solved', coalesce((select json_agg(distinct p.id) from public.r2_problems p where p.concept is not null and p.concept not like 'arkiv-%' and (
                    public.r2_loest_andetsteds(u.id, p.id) is not null
                    or exists (select 1 from public.r2_attempts a where a.user_id = u.id and a.problem_id = p.id and a.rigtig)
                    or exists (select 1 from public.r2_submissions s where s.user_id = u.id and s.problem_id = p.id
                               and s.verdict = 'loest'))), '[]'::json),
        'pending', coalesce((select json_agg(distinct s.problem_id) from public.r2_submissions s
                    join public.r2_problems p on p.id = s.problem_id and p.concept is not null
                    where s.user_id = u.id and s.reviewed_at is null), '[]'::json),
        'tries', (select count(*) from public.r2_attempts a join public.r2_problems p on p.id = a.problem_id
                  where a.user_id = u.id and p.concept is not null),
        -- Pr. koncept, så Træningsplaner kan holde Regneteknik udenfor.
        'tries_koncept', coalesce((select json_object_agg(t.concept, t.antal) from (
                    select p.concept, count(*) as antal from public.r2_attempts a join public.r2_problems p on p.id = a.problem_id
                     where a.user_id = u.id and p.concept is not null group by p.concept) t), '{}'::json),
        'hints', (select count(*) from public.r2_hints h join public.r2_problems p on p.id = h.problem_id
                  where h.user_id = u.id and p.concept is not null),
        -- Til Overblik: brugte hint, opgaver med et forkert svar og den nyeste indsendte løsning pr. opgave.
        'application_id', ap.id,
        'hint_ids', coalesce((select json_agg(h.problem_id) from public.r2_hints h join public.r2_problems p on p.id = h.problem_id
                    where h.user_id = u.id and p.concept is not null), '[]'::json),
        'tried', coalesce((select json_agg(distinct a.problem_id) from public.r2_attempts a join public.r2_problems p on p.id = a.problem_id
                    where a.user_id = u.id and not a.rigtig and p.concept is not null), '[]'::json),
        'subs', coalesce((select json_agg(json_build_object('id', x.id, 'problem_id', x.problem_id, 'verdict', x.verdict, 'reviewed_at', x.reviewed_at))
                    from (select distinct on (s.problem_id) s.id, s.problem_id, s.verdict, s.reviewed_at
                            from public.r2_submissions s join public.r2_problems p on p.id = s.problem_id and p.concept is not null
                           where s.user_id = u.id order by s.problem_id, s.created_at desc, s.id desc) x), '[]'::json),
        'last_activity', greatest(
          (select max(a.at) from public.r2_attempts a where a.user_id = u.id),
          (select max(o.at) from public.r2_opened o where o.user_id = u.id),
          (select max(s.created_at) from public.r2_submissions s join public.r2_problems p on p.id = s.problem_id
           where s.user_id = u.id and p.concept is not null)))
        order by lower(coalesce(pr.display_name, ap.name)))
      from public.applications ap
      left join auth.users u on lower(u.email) = lower(btrim(ap.email))
      left join public.profiles pr on pr.user_id = u.id), '[]'::json)
  );
end;
$$;
revoke all on function public.admin_koncepter() from public, anon;
grant execute on function public.admin_koncepter() to authenticated;

revoke all on function public.mit_maal() from public, anon;
grant execute on function public.mit_maal() to authenticated;

-- ------------------------------------------------------------------ ansøgning til Runde 2-træningen
-- En offentlig formular (siden #ansog, kræver ikke login): navn, e-mail, skole, klassetrin, en forælders e-mail og
-- elevens mål til 2. runde.
-- Alle bliver optaget; en admin sender den fælles optagelsesmail fra Admin → Ansøgninger (eller slår "send med det
-- samme" til). Mailen sendes ikke af Supabase, men af Google Apps Script (mail/optagelsesmail.gs), som henter køen med
-- mail_queue() og melder tilbage med mail_done(). Begge kræver mail_token, som kun står i apply_settings (ingen adgang
-- udefra) og i Apps Scripts egne indstillinger. Hent den i SQL Editor:  select mail_token from apply_settings;

create table if not exists public.apply_settings (
  id          int primary key default 1 check (id = 1),
  open        boolean not null default true,      -- formularen kan bruges
  deadline    timestamptz,                         -- den frist, der vises (formularen lukker ikke af sig selv)
  intro       text check (char_length(intro) <= 5000),
  auto_accept boolean not null default false,      -- optagelsesmailen sendes med det samme ved ansøgning
  mail_token  text not null default replace(gen_random_uuid()::text || gen_random_uuid()::text, '-', '')
);
insert into public.apply_settings (id) values (1) on conflict (id) do nothing;
-- Fristen: mandag 7. december 2026 kl. 23.59 (sættes kun, hvis der ikke allerede er valgt en i Admin).
update public.apply_settings set deadline = '2026-12-07 23:59:00+01' where id = 1 and deadline is null;

create table if not exists public.applications (
  id                bigint generated always as identity primary key,
  name              text not null check (char_length(name) between 2 and 100),
  email             text not null check (char_length(email) <= 200),
  school            text not null check (char_length(school) between 2 and 120),
  grade             text not null check (char_length(grade) <= 40),
  parent_email      text not null check (char_length(parent_email) <= 200),
  created_at        timestamptz not null default now(),
  mail_requested_at timestamptz,                   -- sat i kø til optagelsesmailen
  mail_sent_at      timestamptz,
  mail_error        text
);
-- Elevens mål til 2. runde; bruges kun til at sammensætte grupper.
alter table public.applications add column if not exists goal text check (goal in ('Løse opgave 1-2', 'Løse opgave 3', 'Løse opgave 4-5'));
create unique index if not exists applications_email_idx on public.applications (lower(email));
create index if not exists applications_queue_idx on public.applications (mail_requested_at)
  where mail_requested_at is not null and mail_sent_at is null;

alter table public.apply_settings enable row level security;
alter table public.applications   enable row level security;
revoke all on public.apply_settings, public.applications from anon, authenticated;
-- Ingen policies: alt går gennem funktionerne nedenfor.

-- Det, formularen viser: åben, frist, intro og hvor mange der har ansøgt. For alle (også uden login).
create or replace function public.apply_info() returns json
language sql stable security definer set search_path = public as $$
  select json_build_object('open', s.open, 'deadline', s.deadline, 'intro', s.intro,
                           'count', (select count(*) from public.applications))
  from public.apply_settings s where s.id = 1;
$$;

-- Ansøg. Returnerer {status: 'new' | 'exists', mail: boolean}. En e-mail kan kun ansøge én gang; en eksisterende
-- ansøgning ændres aldrig herfra (ellers kunne alle, der kender en e-mail, ændre forælderens adresse).
drop function if exists public.apply(text, text, text, text, text); -- udgaven uden mål
create or replace function public.apply(p_name text, p_email text, p_school text, p_grade text, p_parent_email text, p_goal text)
returns json
language plpgsql volatile security definer set search_path = public as $$
declare
  s public.apply_settings;
  re constant text := '^[^@\s]+@[^@\s]+\.[^@\s]+$';
begin
  select * into s from public.apply_settings where id = 1;
  if not s.open then
    raise exception 'Ansøgningen er lukket.';
  end if;
  p_name := btrim(regexp_replace(coalesce(p_name, ''), '\s+', ' ', 'g'));
  p_email := lower(btrim(coalesce(p_email, '')));
  p_school := btrim(regexp_replace(coalesce(p_school, ''), '\s+', ' ', 'g'));
  p_grade := btrim(coalesce(p_grade, ''));
  p_parent_email := lower(btrim(coalesce(p_parent_email, '')));
  if char_length(p_name) < 2 or char_length(p_name) > 100 then
    raise exception 'Skriv dit fulde navn.';
  end if;
  if p_email !~ re or char_length(p_email) > 200 then
    raise exception 'Din e-mail ser forkert ud.';
  end if;
  if char_length(p_school) < 2 or char_length(p_school) > 120 then
    raise exception 'Skriv navnet på din skole.';
  end if;
  if p_grade not in ('7. klasse', '8. klasse', '9. klasse', '10. klasse', '1. g', '2. g', '3. g', 'Andet') then
    raise exception 'Vælg dit klassetrin.';
  end if;
  if p_parent_email !~ re or char_length(p_parent_email) > 200 then
    raise exception 'Din forælders e-mail ser forkert ud.';
  end if;
  if p_parent_email = p_email then
    raise exception 'Din forælders e-mail skal være en anden end din egen.';
  end if;
  if p_goal is null or p_goal not in ('Løse opgave 1-2', 'Løse opgave 3', 'Løse opgave 4-5') then
    raise exception 'Vælg dit mål til 2. runde.';
  end if;

  perform pg_advisory_xact_lock(hashtext('apply/' || p_email));
  if exists (select 1 from public.applications where lower(email) = p_email) then
    return json_build_object('status', 'exists', 'mail', false);
  end if;
  -- Bremse mod spam: højst 60 nye ansøgninger på 10 minutter i alt.
  if (select count(*) from public.applications where created_at > now() - interval '10 minutes') >= 60 then
    raise exception 'Der kommer mange ansøgninger lige nu. Prøv igen om et par minutter.';
  end if;
  insert into public.applications (name, email, school, grade, parent_email, goal, mail_requested_at)
    values (p_name, p_email, p_school, p_grade, p_parent_email, p_goal, case when s.auto_accept then now() end);
  return json_build_object('status', 'new', 'mail', s.auto_accept);
end;
$$;

-- Alt til Admin → Ansøgninger (uden mail_token).
create or replace function public.admin_applications() returns json
language plpgsql stable security definer set search_path = public as $$
begin
  if not public.is_admin() then
    raise exception 'Kun for administratorer.';
  end if;
  return json_build_object(
    'settings', (select json_build_object('open', s.open, 'deadline', s.deadline, 'intro', s.intro, 'auto_accept', s.auto_accept)
                 from public.apply_settings s where s.id = 1),
    'applications', coalesce((
      select json_agg(json_build_object('id', a.id, 'name', a.name, 'email', a.email, 'school', a.school, 'grade', a.grade,
                                        'parent_email', a.parent_email, 'goal', a.goal, 'created_at', a.created_at,
                                        'mail_requested_at', a.mail_requested_at, 'mail_sent_at', a.mail_sent_at,
                                        'mail_error', a.mail_error) order by a.created_at)
      from public.applications a), '[]'::json));
end;
$$;

create or replace function public.admin_apply_settings(p_open boolean, p_deadline timestamptz, p_intro text, p_auto_accept boolean)
returns void
language plpgsql volatile security definer set search_path = public as $$
begin
  if not public.is_admin() then
    raise exception 'Kun for administratorer.';
  end if;
  p_intro := nullif(btrim(coalesce(p_intro, '')), '');
  if char_length(p_intro) > 5000 then
    raise exception 'Teksten er for lang (højst 5000 tegn).';
  end if;
  update public.apply_settings set open = coalesce(p_open, true), deadline = p_deadline, intro = p_intro,
    auto_accept = coalesce(p_auto_accept, false) where id = 1;
end;
$$;

-- Sæt optagelsesmailen i kø. p_ids = null: alle, der hverken har fået den eller står i kø (og dem, hvor den fejlede).
-- Med id'er: netop dem (også igen, hvis de allerede har fået den).
-- Returnerer antallet, der blev sat i kø.
create or replace function public.admin_send_acceptance(p_ids bigint[]) returns int
language plpgsql volatile security definer set search_path = public as $$
declare
  n int;
begin
  if not public.is_admin() then
    raise exception 'Kun for administratorer.';
  end if;
  update public.applications set mail_requested_at = now(), mail_sent_at = null, mail_error = null
    where (p_ids is null and mail_sent_at is null and (mail_requested_at is null or mail_error is not null)) or id = any(p_ids);
  get diagnostics n = row_count;
  return n;
end;
$$;

create or replace function public.admin_application_delete(p_id bigint) returns void
language plpgsql volatile security definer set search_path = public as $$
begin
  if not public.is_admin() then
    raise exception 'Kun for administratorer.';
  end if;
  delete from public.applications where id = p_id;
end;
$$;

-- Til Apps Script: mails i kø (højst 50 ad gangen) og kvittering for hver.
create or replace function public.mail_queue(p_token text) returns json
language plpgsql stable security definer set search_path = public as $$
begin
  if p_token is null or p_token <> (select mail_token from public.apply_settings where id = 1) then
    raise exception 'Forkert mail_token.';
  end if;
  return coalesce((
    select json_agg(json_build_object('id', a.id, 'name', a.name, 'email', a.email, 'parent_email', a.parent_email,
                                      'school', a.school, 'grade', a.grade, 'goal', a.goal) order by a.mail_requested_at, a.id)
    from (select * from public.applications where mail_requested_at is not null and mail_sent_at is null and mail_error is null
          order by mail_requested_at, id limit 50) a), '[]'::json);
end;
$$;

create or replace function public.mail_done(p_token text, p_id bigint, p_error text) returns void
language plpgsql volatile security definer set search_path = public as $$
begin
  if p_token is null or p_token <> (select mail_token from public.apply_settings where id = 1) then
    raise exception 'Forkert mail_token.';
  end if;
  update public.applications
    set mail_sent_at = case when p_error is null then now() end, mail_error = left(p_error, 500)
    where id = p_id and mail_sent_at is null;
end;
$$;

revoke all on function public.apply_info(), public.apply(text, text, text, text, text, text), public.admin_applications(),
  public.admin_apply_settings(boolean, timestamptz, text, boolean), public.admin_send_acceptance(bigint[]),
  public.admin_application_delete(bigint), public.mail_queue(text), public.mail_done(text, bigint, text)
  from public, anon, authenticated;
grant execute on function public.apply_info(), public.apply(text, text, text, text, text, text), public.mail_queue(text),
  public.mail_done(text, bigint, text) to anon, authenticated;
grant execute on function public.admin_applications(), public.admin_apply_settings(boolean, timestamptz, text, boolean),
  public.admin_send_acceptance(bigint[]), public.admin_application_delete(bigint) to authenticated;

-- ================================================================== Alpha: testere, der ser siden før den åbner
-- Mens hjemmesiden kun viser ansøgningen (ONLY_APPLY i web/src/config.ts), ser alle andre end administratorer,
-- assistenter og Alpha-testere kun ansøgningen. Alpha giver INGEN admin-adgang: Alpha-testere er almindelige elever,
-- der bare må se træet, Strategier osv. nu. Kun admins (rollen 'admin') kan tilføje og fjerne dem (Admin → Roller).
create table if not exists public.alpha (
  email    text primary key check (email = lower(email) and char_length(email) <= 200),
  added_at timestamptz not null default now()
);
alter table public.alpha enable row level security;
-- Ingen policies: alt går gennem funktionerne nedenfor.
revoke all on public.alpha from anon, authenticated;

create or replace function public.is_alpha() returns boolean
language sql stable security definer set search_path = public as $$
  select exists (select 1 from public.alpha a where a.email = lower(auth.jwt() ->> 'email'));
$$;

create or replace function public.admin_alpha() returns json
language plpgsql stable security definer set search_path = public as $$
begin
  if not public.is_owner() then
    raise exception 'Kun for administratorer.';
  end if;
  return coalesce((
    select json_agg(json_build_object('email', a.email, 'added_at', a.added_at,
                                      'name', (select pr.display_name from auth.users u join public.profiles pr on pr.user_id = u.id
                                               where lower(u.email) = a.email limit 1))
                    order by a.added_at desc)
    from public.alpha a), '[]'::json);
end;
$$;

create or replace function public.admin_set_alpha(p_email text, p_on boolean) returns void
language plpgsql volatile security definer set search_path = public as $$
begin
  if not public.is_owner() then
    raise exception 'Kun for administratorer.';
  end if;
  p_email := lower(btrim(coalesce(p_email, '')));
  if p_email !~ '^[^@\s]+@[^@\s]+\.[^@\s]+$' then
    raise exception 'Ugyldig e-mail.';
  end if;
  if p_on then
    insert into public.alpha (email) values (p_email) on conflict do nothing;
  else
    delete from public.alpha where email = p_email;
  end if;
end;
$$;

revoke all on function public.is_alpha(), public.admin_alpha(), public.admin_set_alpha(text, boolean) from public, anon;
grant execute on function public.is_alpha(), public.admin_alpha(), public.admin_set_alpha(text, boolean) to authenticated;

-- ================================================================== Tider i juleferien (Min side → Mine tider)
-- Grupperne mødes online tre gange i juleferien (20/12 2026 – 2/1 2027; 1. møde 20.–22/12, 2. møde 26.–27/12, 3. møde ~2/1, eller 3.–8/1 for grupper, der ikke
-- fik en tid inden: TIDER3 i web/src/config.ts). Eleven markerer på Min side,
-- hvornår hun/han IKKE kan: hele dage eller tidsrum (kl. 8–22, kvarterer). Alt, der ikke er markeret, regnes som ledigt.
-- Ét objekt pr. elev:  dage = {"2026-12-24": {"hele": true}, "2026-12-27": {"tider": [{"fra": 600, "til": 780, "note": "…"}]}}
-- (fra/til i minutter efter midnat). Mentorerne ser alle svar under Admin → Tider og finder fælles ledige tider.
create table if not exists public.tider (
  user_id     uuid primary key references auth.users(id) on delete cascade,
  dage        jsonb not null default '{}'::jsonb,
  bemaerkning text check (char_length(bemaerkning) <= 1000),
  updated_at  timestamptz not null default now()
);
alter table public.tider enable row level security;
revoke all on public.tider from anon, authenticated;
-- Ingen policies: alt går gennem funktionerne nedenfor.

-- Må den indloggede markere tider? Ansøgere (alle er optaget), mentorer og Alpha-testere.
create or replace function public.maa_markere_tider() returns boolean
language sql stable security definer set search_path = public as $$
  select auth.uid() is not null and (public.har_ansoegt(auth.jwt() ->> 'email') or public.is_admin() or public.is_alpha());
$$;

create or replace function public.mine_tider() returns json
language plpgsql stable security definer set search_path = public as $$
begin
  if auth.uid() is null then
    raise exception 'Log ind først.';
  end if;
  return (select json_build_object('dage', coalesce(t.dage, '{}'::jsonb), 'bemaerkning', t.bemaerkning,
                                   'updated_at', t.updated_at, 'maa', public.maa_markere_tider())
          from (select 1) x left join public.tider t on t.user_id = auth.uid());
end;
$$;

create or replace function public.gem_tider(p_dage jsonb, p_bemaerkning text) returns timestamptz
language plpgsql volatile security definer set search_path = public as $$
declare
  k text;
  v jsonb;
  t jsonb;
  ren jsonb := '{}'::jsonb;
  liste jsonb;
  fra int;
  til int;
  n int;
  nu timestamptz := now();
begin
  if not public.maa_markere_tider() then
    raise exception 'Kun for elever, der er optaget på Runde 2-træningen.';
  end if;
  if p_dage is null or jsonb_typeof(p_dage) <> 'object' then
    raise exception 'Ugyldige tider.';
  end if;
  for k, v in select * from jsonb_each(p_dage) loop
    if k !~ '^\d{4}-\d{2}-\d{2}$' or k::date < date '2026-12-20' or k::date > date '2027-01-08' then
      raise exception 'Datoen % kan ikke markeres.', k;
    end if;
    if jsonb_typeof(v) <> 'object' then
      raise exception 'Ugyldige tider den %.', k;
    end if;
    if coalesce((v ->> 'hele')::boolean, false) then
      ren := ren || jsonb_build_object(k, jsonb_build_object('hele', true));
      continue;
    end if;
    liste := '[]'::jsonb;
    n := 0;
    for t in select * from jsonb_array_elements(coalesce(v -> 'tider', '[]'::jsonb)) loop
      n := n + 1;
      if n > 12 then
        raise exception 'For mange tidsrum den %.', k;
      end if;
      fra := (t ->> 'fra')::int;
      til := (t ->> 'til')::int;
      if fra is null or til is null or fra < 0 or til > 1440 or fra >= til or fra % 15 <> 0 or til % 15 <> 0 then
        raise exception 'Ugyldigt tidsrum den %.', k;
      end if;
      liste := liste || jsonb_build_array(jsonb_build_object('fra', fra, 'til', til,
                 'note', nullif(left(btrim(coalesce(t ->> 'note', '')), 80), '')));
    end loop;
    if jsonb_array_length(liste) > 0 then
      ren := ren || jsonb_build_object(k, jsonb_build_object('tider', liste));
    end if;
  end loop;
  p_bemaerkning := nullif(btrim(coalesce(p_bemaerkning, '')), '');
  if char_length(p_bemaerkning) > 1000 then
    raise exception 'Bemærkningen er for lang (højst 1000 tegn).';
  end if;
  insert into public.tider (user_id, dage, bemaerkning, updated_at) values (auth.uid(), ren, p_bemaerkning, nu)
    on conflict (user_id) do update set dage = excluded.dage, bemaerkning = excluded.bemaerkning, updated_at = nu;
  return nu;
end;
$$;

-- Admin → Tider: alle ansøgere (navn og mål fra ansøgningen) med deres tider; updated_at = null: har ikke svaret.
create or replace function public.admin_tider() returns json
language plpgsql stable security definer set search_path = public as $$
begin
  if not public.is_admin() then
    raise exception 'Kun for administratorer.';
  end if;
  return coalesce((
    select json_agg(json_build_object('id', a.id, 'name', a.name, 'email', a.email, 'grade', a.grade, 'goal', a.goal,
                                      'dage', coalesce(t.dage, '{}'::jsonb), 'bemaerkning', t.bemaerkning,
                                      'updated_at', t.updated_at) order by a.goal desc nulls last, lower(a.name))
    from public.applications a
    left join auth.users u on lower(u.email) = lower(a.email)
    left join public.tider t on t.user_id = u.id), '[]'::json);
end;
$$;

revoke all on function public.maa_markere_tider(), public.mine_tider(), public.gem_tider(jsonb, text), public.admin_tider()
  from public, anon;
grant execute on function public.maa_markere_tider(), public.mine_tider(), public.gem_tider(jsonb, text), public.admin_tider()
  to authenticated;

-- ================================================================== Grupper (Admin → Grupper)
-- Mentorerne fordeler de optagne elever (ansøgningerne) i grupper på 3–5 og vælger gruppens tre mødetider ud fra
-- elevernes tider. En ansøgning uden række i gruppe_medlemmer er "ikke i en gruppe endnu" (også alle, der ansøger sent).
-- moeder = {"1": "2026-12-21T19:00", "2": …, "3": …} (dansk tid, starttidspunkt; mødet varer 1,5 time).
create table if not exists public.grupper (
  id         bigint generated always as identity primary key,
  navn       text not null check (char_length(navn) between 1 and 60),
  moeder     jsonb not null default '{}'::jsonb,
  note       text check (char_length(note) <= 1000),
  created_at timestamptz not null default now()
);
create table if not exists public.gruppe_medlemmer (
  application_id bigint primary key references public.applications(id) on delete cascade,
  gruppe_id      bigint not null references public.grupper(id) on delete cascade
);
alter table public.grupper enable row level security;
alter table public.gruppe_medlemmer enable row level security;
revoke all on public.grupper, public.gruppe_medlemmer from anon, authenticated;
-- Ingen policies: alt går gennem funktionerne nedenfor (kun mentorer).

create or replace function public.admin_grupper() returns json
language plpgsql stable security definer set search_path = public as $$
begin
  if not public.is_admin() then
    raise exception 'Kun for mentorer.';
  end if;
  return coalesce((
    select json_agg(json_build_object('id', g.id, 'navn', g.navn, 'moeder', g.moeder, 'note', g.note,
             'medlemmer', coalesce((select json_agg(m.application_id order by m.application_id)
                                    from public.gruppe_medlemmer m where m.gruppe_id = g.id), '[]'::json))
           order by g.id)
    from public.grupper g), '[]'::json);
end;
$$;

create or replace function public.admin_gruppe_ny(p_navn text) returns bigint
language plpgsql volatile security definer set search_path = public as $$
declare
  ny bigint;
begin
  if not public.is_admin() then
    raise exception 'Kun for mentorer.';
  end if;
  insert into public.grupper (navn) values (coalesce(nullif(btrim(p_navn), ''), 'Gruppe')) returning id into ny;
  return ny;
end;
$$;

-- Gem navn, mødetider og note. Mødetiderne skal være 'YYYY-MM-DDTHH:MM' eller mangle. "trods1".."trods3" = de elever
-- (ansøgningernes id), som mentoren har valgt mødet på trods af; kun nye konflikter får siden til at flytte mødet.
create or replace function public.admin_gruppe_gem(p_id bigint, p_navn text, p_moeder jsonb, p_note text) returns void
language plpgsql volatile security definer set search_path = public as $$
declare
  k text;
  v jsonb;
begin
  if not public.is_admin() then
    raise exception 'Kun for mentorer.';
  end if;
  if p_moeder is null or jsonb_typeof(p_moeder) <> 'object' then
    raise exception 'Ugyldige mødetider.';
  end if;
  for k, v in select * from jsonb_each(p_moeder) loop
    if k in ('trods1', 'trods2', 'trods3') then
      if jsonb_typeof(v) <> 'array' or exists (select 1 from jsonb_array_elements(v) e where jsonb_typeof(e) <> 'number') then
        raise exception 'Ugyldig mødetid: %', v;
      end if;
    elsif k not in ('1', '2', '3') or jsonb_typeof(v) <> 'string'
       or (v #>> '{}') !~ '^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}$' then
      raise exception 'Ugyldig mødetid: %', v;
    end if;
  end loop;
  update public.grupper set navn = coalesce(nullif(btrim(p_navn), ''), navn), moeder = p_moeder,
                            note = nullif(btrim(coalesce(p_note, '')), '')
   where id = p_id;
  if not found then
    raise exception 'Gruppen findes ikke.';
  end if;
end;
$$;

-- Slet en gruppe: medlemmerne bliver "ikke i en gruppe endnu".
create or replace function public.admin_gruppe_slet(p_id bigint) returns void
language plpgsql volatile security definer set search_path = public as $$
begin
  if not public.is_admin() then
    raise exception 'Kun for mentorer.';
  end if;
  delete from public.grupper where id = p_id;
end;
$$;

-- Flyt en elev (ansøgning) til en gruppe, eller ud af grupperne med p_gruppe = null.
create or replace function public.admin_gruppe_flyt(p_application bigint, p_gruppe bigint) returns void
language plpgsql volatile security definer set search_path = public as $$
begin
  if not public.is_admin() then
    raise exception 'Kun for mentorer.';
  end if;
  if p_gruppe is null then
    delete from public.gruppe_medlemmer where application_id = p_application;
  else
    insert into public.gruppe_medlemmer (application_id, gruppe_id) values (p_application, p_gruppe)
      on conflict (application_id) do update set gruppe_id = excluded.gruppe_id;
  end if;
end;
$$;

revoke all on function public.admin_grupper(), public.admin_gruppe_ny(text), public.admin_gruppe_gem(bigint, text, jsonb, text),
  public.admin_gruppe_slet(bigint), public.admin_gruppe_flyt(bigint, bigint) from public, anon;
grant execute on function public.admin_grupper(), public.admin_gruppe_ny(text), public.admin_gruppe_gem(bigint, text, jsonb, text),
  public.admin_gruppe_slet(bigint), public.admin_gruppe_flyt(bigint, bigint) to authenticated;

-- Min side: elevens egen gruppe (navn, mødetider og de andre i gruppen med fornavn + efternavnets forbogstav).
-- {"ansoegt": false} for dem, der ikke har ansøgt; "gruppe": null, hvis eleven ikke er i en gruppe endnu.
-- Mentorernes note vises ikke.
create or replace function public.min_gruppe() returns json
language plpgsql stable security definer set search_path = public as $$
declare
  g public.grupper;
begin
  if auth.uid() is null then
    raise exception 'Log ind først.';
  end if;
  select gr.* into g
    from public.applications a
    join public.gruppe_medlemmer m on m.application_id = a.id
    join public.grupper gr on gr.id = m.gruppe_id
   where lower(a.email) = lower(auth.jwt() ->> 'email');
  if not found then
    return json_build_object('ansoegt', public.har_ansoegt(auth.jwt() ->> 'email'), 'gruppe', null);
  end if;
  return json_build_object('ansoegt', true, 'gruppe', json_build_object('navn', g.navn, 'moeder', g.moeder - 'trods1' - 'trods2' - 'trods3',
    'medlemmer', coalesce((
      select json_agg(json_build_object(
               'navn', case when btrim(a.name) ~ '\s'
                            then split_part(btrim(a.name), ' ', 1) || ' ' || left(substring(btrim(a.name) from '(\S+)$'), 1) || '.'
                            else btrim(a.name) end,
               'mig', lower(a.email) = lower(auth.jwt() ->> 'email'))
             order by a.name)
        from public.gruppe_medlemmer m join public.applications a on a.id = m.application_id
       where m.gruppe_id = g.id), '[]'::json)));
end;
$$;
revoke all on function public.min_gruppe() from public, anon;
grant execute on function public.min_gruppe() to authenticated;

-- Admin → Regneteknik: de afleverede sæt i Regneteknik-testen (rtest-test, rtest-test-2 og øvesættene rtest-oeve-*).
-- Et sæt er afleveret, når alle dets opgaver er åbnet (de blanke åbnes ved afleveringen); "afleveret" = det tidspunkt.
-- opg = [udfald, svar] pr. opgave i rækkefølge: det første svar senest ved afleveringen ('rigtig'/'forkert'), ellers
-- 'blank'. Senere forsøg (Prøv igen i gennemsynet) tæller ikke. Mentorer (admins) er ikke med.
-- mangler = ansøgere, der ikke har afleveret testen.
create or replace function public.admin_rtest() returns json
language plpgsql stable security definer set search_path = public as $$
begin
  if not public.is_admin() then
    raise exception 'Kun for mentorer.';
  end if;
  return json_build_object(
    'forsoeg', coalesce((
      with saet as (
        select p.concept, count(*) as n from public.r2_problems p where p.concept like 'rtest-%' group by p.concept
      ), afl as (
        select o.user_id, p.concept, max(o.at) as at
          from public.r2_opened o
          join public.r2_problems p on p.id = o.problem_id
          join saet s on s.concept = p.concept
         group by o.user_id, p.concept, s.n
        having count(*) = s.n
      )
      select json_agg(json_build_object(
               'email', u.email, 'navn', pr.display_name, 'saet', a.concept, 'afleveret', a.at,
               'opg', (select json_agg(json_build_array(coalesce(f.u, 'blank'), f.svar) order by p.nr)
                         from public.r2_problems p
                         left join lateral (
                           select case when x.rigtig then 'rigtig' else 'forkert' end as u, x.svar
                             from public.r2_attempts x
                            where x.user_id = a.user_id and x.problem_id = p.id and x.at <= a.at
                            order by x.at, x.id limit 1) f on true
                        where p.concept = a.concept))
             order by a.at)
        from afl a
        join auth.users u on u.id = a.user_id
        left join public.profiles pr on pr.user_id = a.user_id
       where not exists (select 1 from public.admins ad where lower(ad.email) = lower(u.email))), '[]'::json),
    'mangler', coalesce((
      select json_agg(json_build_object('navn', ap.name, 'email', ap.email) order by ap.name)
        from public.applications ap
       where not exists (
         select 1 from auth.users u
           join public.r2_opened o on o.user_id = u.id
           join public.r2_problems p on p.id = o.problem_id and p.concept = 'rtest-test'
          where lower(u.email) = lower(ap.email)
          group by u.id
         having count(*) = (select count(*) from public.r2_problems q where q.concept = 'rtest-test'))), '[]'::json));
end;
$$;
revoke all on function public.admin_rtest() from public, anon;
grant execute on function public.admin_rtest() to authenticated;

-- ================================================================== Kalender (Google Kalender-synkronisering)
-- Alle valgte mødetider til Edge Function "kalender" (kun service_role): id = 'mg-<gruppe>-<møde>', start/slut med
-- dansk vintertid (+01:00), mødet varer 1,5 time. Ingen elevnavne (feedet er åbent).
create or replace function public.kalender_feed() returns json
language sql stable security definer set search_path = public as $$
  select coalesce(json_agg(json_build_object(
           'id', 'mg-' || g.id || '-' || k, 'gruppe', g.navn, 'nr', k::int,
           'start', (g.moeder ->> k) || ':00+01:00',
           'slut', to_char((g.moeder ->> k)::timestamp + interval '90 minutes', 'YYYY-MM-DD"T"HH24:MI') || ':00+01:00',
           'elever', (select count(*) from public.gruppe_medlemmer m where m.gruppe_id = g.id))
         order by g.moeder ->> k, g.id), '[]'::json)
    from public.grupper g cross join unnest(array['1', '2', '3']) k
   where g.moeder ? k;
$$;
revoke all on function public.kalender_feed() from public, anon, authenticated;
grant execute on function public.kalender_feed() to service_role;

-- ================================================================== Udbakke (personlige mails, fx mødetider)
-- Mails, som hjemmesiden har lavet færdige (HTML + tekst, én pr. elev), og som Apps Script (mail/optagelsesmail.gs,
-- processQueue hvert minut) sender fra mentorens Gmail. Admin → Grupper → "Mødetider-mail" viser en forhåndsvisning og
-- lægger mailene her. Modtagerne sættes af databasen ud fra ansøgningen (elevens e-mail, kopi til forælderen), så
-- siden kun leverer indholdet. application_id = null: en testmail til mentoren selv.
create table if not exists public.mail_udbakke (
  id             bigint generated always as identity primary key,
  slags          text not null check (slags ~ '^[a-z0-9_-]{1,40}$'),
  application_id bigint references public.applications(id) on delete cascade,
  til            text not null check (char_length(til) <= 200),
  cc             text check (char_length(cc) <= 200),
  emne           text not null check (char_length(emne) between 1 and 200),
  html           text not null check (char_length(html) <= 100000),
  tekst          text not null check (char_length(tekst) <= 20000),
  oprettet       timestamptz not null default now(),
  sendt_at       timestamptz,
  fejl           text
);
create index if not exists mail_udbakke_koe_idx on public.mail_udbakke (oprettet) where sendt_at is null and fejl is null;
alter table public.mail_udbakke enable row level security;
revoke all on public.mail_udbakke from anon, authenticated;

-- Læg mails i udbakken. p_mails = [{application_id, emne, html, tekst}] (application_id null = test til en selv).
-- Står der allerede en usendt mail af samme slags til eleven, erstattes den. Returnerer antallet.
create or replace function public.admin_udbakke_send(p_slags text, p_mails jsonb, p_kopi boolean) returns int
language plpgsql volatile security definer set search_path = public as $$
declare
  m jsonb;
  a public.applications;
  n int := 0;
begin
  if not public.is_admin() then
    raise exception 'Kun for administratorer.';
  end if;
  if p_mails is null or jsonb_typeof(p_mails) <> 'array' or jsonb_array_length(p_mails) > 200 then
    raise exception 'Ugyldige mails.';
  end if;
  for m in select * from jsonb_array_elements(p_mails) loop
    if m ->> 'application_id' is null then
      insert into public.mail_udbakke (slags, til, emne, html, tekst)
        values (p_slags, auth.jwt() ->> 'email', '[TEST] ' || (m ->> 'emne'), m ->> 'html', m ->> 'tekst');
    else
      select * into a from public.applications where id = (m ->> 'application_id')::bigint;
      if not found then
        raise exception 'Ansøgningen % findes ikke.', m ->> 'application_id';
      end if;
      delete from public.mail_udbakke where application_id = a.id and slags = p_slags and sendt_at is null;
      insert into public.mail_udbakke (slags, application_id, til, cc, emne, html, tekst)
        values (p_slags, a.id, a.email, case when p_kopi then a.parent_email end, m ->> 'emne', m ->> 'html', m ->> 'tekst');
    end if;
    n := n + 1;
  end loop;
  return n;
end;
$$;

-- Status pr. elev for en slags mail: den nyeste række pr. ansøgning (og testmails).
create or replace function public.admin_udbakke(p_slags text) returns json
language plpgsql stable security definer set search_path = public as $$
begin
  if not public.is_admin() then
    raise exception 'Kun for administratorer.';
  end if;
  return coalesce((
    select json_agg(json_build_object('id', u.id, 'application_id', u.application_id, 'til', u.til, 'cc', u.cc,
                                      'oprettet', u.oprettet, 'sendt_at', u.sendt_at, 'fejl', u.fejl) order by u.oprettet)
    from (select distinct on (coalesce(application_id, -id)) * from public.mail_udbakke where slags = p_slags
          order by coalesce(application_id, -id), oprettet desc) u), '[]'::json);
end;
$$;

-- Til Apps Script (samme mail_token som optagelsesmailen): usendte mails og kvittering.
create or replace function public.udbakke_koe(p_token text) returns json
language plpgsql stable security definer set search_path = public as $$
begin
  if p_token is null or p_token <> (select mail_token from public.apply_settings where id = 1) then
    raise exception 'Forkert mail_token.';
  end if;
  return coalesce((
    select json_agg(json_build_object('id', u.id, 'til', u.til, 'cc', u.cc, 'emne', u.emne, 'html', u.html, 'tekst', u.tekst)
                    order by u.oprettet, u.id)
    from (select * from public.mail_udbakke where sendt_at is null and fejl is null order by oprettet, id limit 30) u), '[]'::json);
end;
$$;

create or replace function public.udbakke_sendt(p_token text, p_id bigint, p_error text) returns void
language plpgsql volatile security definer set search_path = public as $$
begin
  if p_token is null or p_token <> (select mail_token from public.apply_settings where id = 1) then
    raise exception 'Forkert mail_token.';
  end if;
  update public.mail_udbakke set sendt_at = case when p_error is null then now() end, fejl = left(p_error, 500)
   where id = p_id and sendt_at is null;
end;
$$;

revoke all on function public.admin_udbakke_send(text, jsonb, boolean), public.admin_udbakke(text),
  public.udbakke_koe(text), public.udbakke_sendt(text, bigint, text) from public, anon, authenticated;
grant execute on function public.admin_udbakke_send(text, jsonb, boolean), public.admin_udbakke(text) to authenticated;
grant execute on function public.udbakke_koe(text), public.udbakke_sendt(text, bigint, text) to anon, authenticated;

-- ================================================================== Lektier og notifikationer
-- Admin → Emner til grupper: mentoren vælger, hvilke koncepter i træet en gruppe skal arbejde med til næste gang, evt. med en
-- besked. Lektierne fremhæves i gruppens træ og giver en notifikation på siden (klokken; der sendes ingen mail).
-- Højst én aktiv række pr. gruppe; de tidligere bliver stående (aktiv = false) som historik i klokken.
create table if not exists public.lektier (
  id        bigint generated always as identity primary key,
  gruppe_id bigint not null references public.grupper(id) on delete cascade,
  koncepter text[] not null default '{}',   -- koncepternes id'er (web/src/koncepter/data.ts)
  besked    text check (char_length(besked) <= 1000),
  moede     text check (moede in ('1', '2', '3')), -- hvilket af gruppens møder lektierne er til; null = "næste gang"
  aktiv     boolean not null default true,
  oprettet  timestamptz not null default now(),     -- notifikationens tidspunkt
  rettet    timestamptz
);
create unique index if not exists lektier_aktiv_idx on public.lektier (gruppe_id) where aktiv;
-- aabnet_at: klokken er sidst åbnet. feedback_at: eleven har sidst set sin feedback (Min side).
create table if not exists public.notif_laest (
  user_id     uuid primary key references auth.users(id) on delete cascade,
  aabnet_at   timestamptz,
  feedback_at timestamptz
);
-- Påmindelse om Regneteknik-testen: "Lav testen senest inden <gruppens møde>". Én pr. elev (rækkerne indsættes i SQL
-- Editor); mødetiden slås op i gruppen, og påmindelsen forsvinder, når testen er afleveret.
create table if not exists public.test_beskeder (
  application_id bigint primary key references public.applications(id) on delete cascade,
  moede          text not null check (moede in ('1', '2', '3')),
  oprettet       timestamptz not null default now()
);
-- "Løs inden" til en enkelt elev uden gruppe (fx en Alpha-tester uden ansøgning): følger e-mailen. Ingen admin-side:
-- rækkerne indsættes i SQL Editor. Vises som "Løs inden næste gang".
create table if not exists public.lektier_elev (
  id        bigint generated always as identity primary key,
  email     text not null check (email = lower(btrim(email))),
  koncepter text[] not null default '{}',
  besked    text check (char_length(besked) <= 1000),
  aktiv     boolean not null default true,
  oprettet  timestamptz not null default now()
);
create unique index if not exists lektier_elev_aktiv_idx on public.lektier_elev (email) where aktiv;
alter table public.lektier_elev enable row level security;
revoke all on public.lektier_elev from anon, authenticated;
alter table public.lektier enable row level security;
alter table public.notif_laest enable row level security;
alter table public.test_beskeder enable row level security;
revoke all on public.lektier, public.notif_laest, public.test_beskeder from anon, authenticated;
-- Ingen policies: alt går gennem funktionerne nedenfor.

create or replace function public.admin_lektier() returns json
language plpgsql stable security definer set search_path = public as $$
begin
  if not public.is_admin() then
    raise exception 'Kun for mentorer.';
  end if;
  return coalesce((
    select json_agg(json_build_object('gruppe_id', l.gruppe_id, 'koncepter', l.koncepter, 'besked', l.besked,
                                      'moede', l.moede, 'oprettet', l.oprettet, 'rettet', l.rettet) order by l.gruppe_id)
    from public.lektier l where l.aktiv), '[]'::json);
end;
$$;

-- p_giv_besked: nye lektier (eleverne får en notifikation). Ellers rettes de nuværende i stilhed.
create or replace function public.admin_lektie_gem(p_gruppe bigint, p_koncepter text[], p_besked text, p_moede text, p_giv_besked boolean) returns void
language plpgsql volatile security definer set search_path = public as $$
begin
  if not public.is_admin() then
    raise exception 'Kun for mentorer.';
  end if;
  p_koncepter := coalesce(p_koncepter, '{}');
  p_besked := nullif(btrim(coalesce(p_besked, '')), '');
  p_moede := nullif(p_moede, '');
  if cardinality(p_koncepter) = 0 and p_besked is null then
    raise exception 'Vælg mindst ét koncept, eller skriv en besked.';
  end if;
  if cardinality(p_koncepter) > 60 or exists (select 1 from unnest(p_koncepter) k where k is null or k !~ '^[a-z0-9-]{1,60}$') then
    raise exception 'Ugyldigt koncept.';
  end if;
  if char_length(p_besked) > 1000 then
    raise exception 'Beskeden er for lang (højst 1000 tegn).';
  end if;
  if p_moede is not null and p_moede not in ('1', '2', '3') then
    raise exception 'Ugyldigt møde.';
  end if;
  perform 1 from public.grupper where id = p_gruppe for update; -- to mentorer, der gemmer samtidig, venter på hinanden
  if not found then
    raise exception 'Gruppen findes ikke.';
  end if;
  if not coalesce(p_giv_besked, true) then
    update public.lektier set koncepter = p_koncepter, besked = p_besked, moede = p_moede, rettet = now()
     where gruppe_id = p_gruppe and aktiv;
    if found then
      return;
    end if;
  end if;
  update public.lektier set aktiv = false where gruppe_id = p_gruppe and aktiv;
  insert into public.lektier (gruppe_id, koncepter, besked, moede) values (p_gruppe, p_koncepter, p_besked, p_moede);
end;
$$;

-- Fjern gruppens nuværende lektier (og notifikationen om dem).
create or replace function public.admin_lektie_fjern(p_gruppe bigint) returns void
language plpgsql volatile security definer set search_path = public as $$
begin
  if not public.is_admin() then
    raise exception 'Kun for mentorer.';
  end if;
  delete from public.lektier where gruppe_id = p_gruppe and aktiv;
end;
$$;

-- Admin → Notifikationer: en besked til klokken hos udvalgte elever. Modtagerne ligger fast fra afsendelsen, også når en
-- elev senere skifter gruppe. link = siden, som beskeden åbner (adressen efter #, fx 'koncept/delelighed').
create table if not exists public.beskeder (
  id       bigint generated always as identity primary key,
  titel    text not null check (char_length(titel) between 1 and 120),
  tekst    text check (char_length(tekst) <= 1000),
  link     text check (link ~ '^[a-z0-9/-]{1,80}$'),
  afsender text,                                    -- mentorens e-mail (vises kun for mentorer)
  oprettet timestamptz not null default now()
);
create table if not exists public.besked_modtagere (
  besked_id      bigint not null references public.beskeder(id) on delete cascade,
  application_id bigint not null references public.applications(id) on delete cascade,
  primary key (besked_id, application_id)
);
create index if not exists besked_modtagere_app_idx on public.besked_modtagere (application_id);
alter table public.beskeder enable row level security;
alter table public.besked_modtagere enable row level security;
revoke all on public.beskeder, public.besked_modtagere from anon, authenticated;
-- Ingen policies: alt går gennem funktionerne nedenfor.

create or replace function public.admin_besked_send(p_titel text, p_tekst text, p_link text, p_modtagere bigint[]) returns bigint
language plpgsql volatile security definer set search_path = public as $$
declare
  ny bigint;
begin
  if not public.is_admin() then
    raise exception 'Kun for mentorer.';
  end if;
  p_titel := btrim(coalesce(p_titel, ''));
  p_tekst := nullif(btrim(coalesce(p_tekst, '')), '');
  p_link := nullif(btrim(coalesce(p_link, '')), '');
  if p_titel = '' then
    raise exception 'Skriv en overskrift.';
  end if;
  if char_length(p_titel) > 120 or char_length(p_tekst) > 1000 then
    raise exception 'Beskeden er for lang (overskrift højst 120 tegn, tekst højst 1000).';
  end if;
  if p_link !~ '^[a-z0-9/-]{1,80}$' then
    raise exception 'Ugyldigt link.';
  end if;
  if coalesce(cardinality(p_modtagere), 0) = 0 then
    raise exception 'Vælg mindst én modtager.';
  end if;
  if exists (select 1 from unnest(p_modtagere) m where not exists (select 1 from public.applications a where a.id = m)) then
    raise exception 'En af modtagerne findes ikke længere. Genindlæs siden.';
  end if;
  insert into public.beskeder (titel, tekst, link, afsender) values (p_titel, p_tekst, p_link, auth.jwt() ->> 'email') returning id into ny;
  insert into public.besked_modtagere (besked_id, application_id) select distinct ny, m from unnest(p_modtagere) m;
  return ny;
end;
$$;

-- Træk en besked tilbage: den forsvinder fra elevernes klokke og fra oversigten.
create or replace function public.admin_besked_slet(p_id bigint) returns void
language plpgsql volatile security definer set search_path = public as $$
begin
  if not public.is_admin() then
    raise exception 'Kun for mentorer.';
  end if;
  delete from public.beskeder where id = p_id;
end;
$$;

-- Oversigten: beskeder, "Løs inden" (gruppens nuværende medlemmer) og påmindelser om Regneteknik-testen (kun dem, der
-- stadig mangler den), nyeste først. set = eleven har åbnet klokken, efter notifikationen kom.
create or replace function public.admin_notifikationer() returns json
language plpgsql stable security definer set search_path = public as $$
begin
  if not public.is_admin() then
    raise exception 'Kun for mentorer.';
  end if;
  return coalesce((
    with elev as (
      select a.id, a.name, gr.id as gruppe_id, gr.navn as gruppe, gr.moeder, u.id as user_id, n.aabnet_at
        from public.applications a
        left join public.gruppe_medlemmer m on m.application_id = a.id
        left join public.grupper gr on gr.id = m.gruppe_id
        left join auth.users u on lower(u.email) = lower(a.email)
        left join public.notif_laest n on n.user_id = u.id
    ), noter as (
      select 'besked' as type, b.id, b.titel, b.tekst, b.link, null::text[] as koncepter, null::text as gruppe,
             null::text as moede_tid, true as aktiv, b.oprettet,
             coalesce((select p.display_name from auth.users u join public.profiles p on p.user_id = u.id
                        where lower(u.email) = lower(b.afsender) limit 1), b.afsender) as afsender,
             (select array_agg(bm.application_id) from public.besked_modtagere bm where bm.besked_id = b.id) as til
        from public.beskeder b
      union all
      select 'loes', l.id, null, l.besked, null, l.koncepter, gr.navn, gr.moeder ->> l.moede, l.aktiv, l.oprettet, null,
             (select array_agg(m.application_id) from public.gruppe_medlemmer m where m.gruppe_id = gr.id)
        from public.lektier l join public.grupper gr on gr.id = l.gruppe_id
      union all
      select 'test', min(t.application_id), null, null, null, null, e.gruppe, e.moeder ->> t.moede, true, t.oprettet, null,
             array_agg(t.application_id)
        from public.test_beskeder t join elev e on e.id = t.application_id
       where e.gruppe_id is not null
         and exists (select 1 from public.r2_problems p where p.concept = 'rtest-test'
                       and not exists (select 1 from public.r2_opened o where o.problem_id = p.id and o.user_id = e.user_id))
       group by e.gruppe_id, e.gruppe, e.moeder ->> t.moede, t.oprettet
    )
    select json_agg(json_build_object(
             'type', x.type, 'id', x.id, 'titel', x.titel, 'tekst', x.tekst, 'link', x.link, 'koncepter', x.koncepter,
             'gruppe', x.gruppe, 'moede_tid', x.moede_tid, 'aktiv', x.aktiv, 'oprettet', x.oprettet, 'afsender', x.afsender,
             'modtagere', coalesce((
               select json_agg(json_build_object('id', e.id, 'navn', e.name, 'gruppe', e.gruppe, 'konto', e.user_id is not null,
                                                 'set', coalesce(e.aabnet_at > x.oprettet, false)) order by e.gruppe nulls last, lower(e.name))
                 from elev e where e.id = any(x.til)), '[]'::json)) order by x.oprettet desc, x.type, x.id desc)
      from (select * from noter order by oprettet desc, type, id desc limit 200) x), '[]'::json);
end;
$$;

revoke all on function public.admin_besked_send(text, text, text, bigint[]), public.admin_besked_slet(bigint),
  public.admin_notifikationer() from public, anon;
grant execute on function public.admin_besked_send(text, text, text, bigint[]), public.admin_besked_slet(bigint),
  public.admin_notifikationer() to authenticated;

-- Klokken: beskeder fra mentorerne, lektierne for elevens egen gruppe (nyeste først) og feedbacken samlet til én notifikation. ny = antal opgaver
-- med feedback, eleven ikke har set, siden Min side sidst blev åbnet; fra = den første af dem. Klokken tæller dem kun
-- som ulæst, når fra er senere end aabnet_at, så mere feedback i samme bunke giver ikke endnu en notifikation.
create or replace function public.mine_notifikationer() returns json
language plpgsql stable security definer set search_path = public as $$
declare
  n public.notif_laest;
begin
  if auth.uid() is null then
    raise exception 'Log ind først.';
  end if;
  select * into n from public.notif_laest where user_id = auth.uid();
  return json_build_object(
    'aabnet_at', n.aabnet_at,
    'beskeder', coalesce((
      select json_agg(json_build_object('id', x.id, 'titel', x.titel, 'tekst', x.tekst, 'link', x.link, 'oprettet', x.oprettet)
                      order by x.oprettet desc, x.id desc)
      from (select b.*
              from public.applications a
              join public.besked_modtagere bm on bm.application_id = a.id
              join public.beskeder b on b.id = bm.besked_id
             where lower(a.email) = lower(auth.jwt() ->> 'email')
             order by b.oprettet desc, b.id desc limit 20) x), '[]'::json),
    'lektier', coalesce((
      select json_agg(json_build_object('id', x.id, 'koncepter', x.koncepter, 'besked', x.besked, 'aktiv', x.aktiv,
                                        'oprettet', x.oprettet, 'moede_tid', x.tid) order by x.oprettet desc, x.id desc)
      from (select l.id, l.koncepter, l.besked, l.aktiv, l.oprettet, gr.moeder ->> l.moede as tid
              from public.applications a
              join public.gruppe_medlemmer m on m.application_id = a.id
              join public.grupper gr on gr.id = m.gruppe_id
              join public.lektier l on l.gruppe_id = gr.id
             where lower(a.email) = lower(auth.jwt() ->> 'email')
            union all -- elevens egne (lektier_elev); negativt id, så det ikke falder sammen med gruppens
            select -e.id, e.koncepter, e.besked, e.aktiv, e.oprettet, null
              from public.lektier_elev e where e.email = lower(auth.jwt() ->> 'email')
             order by oprettet desc, id desc limit 10) x), '[]'::json),
    'test', (
      select json_build_object('oprettet', t.oprettet, 'moede_tid', gr.moeder ->> t.moede)
        from public.applications a
        join public.test_beskeder t on t.application_id = a.id
        join public.gruppe_medlemmer m on m.application_id = a.id
        join public.grupper gr on gr.id = m.gruppe_id
       where lower(a.email) = lower(auth.jwt() ->> 'email')
         and exists (select 1 from public.r2_problems p where p.concept = 'rtest-test' -- ikke afleveret (som admin_rtest)
                       and not exists (select 1 from public.r2_opened o where o.problem_id = p.id and o.user_id = auth.uid()))
       order by t.oprettet desc limit 1),
    'feedback', (
      select json_build_object(
        'ny', count(distinct s.problem_id) filter (where s.seen_at is null and s.reviewed_at > coalesce(n.feedback_at, '-infinity')),
        'fra', min(s.reviewed_at) filter (where s.seen_at is null and s.reviewed_at > coalesce(n.feedback_at, '-infinity')),
        'seneste', max(s.reviewed_at))
      from public.r2_submissions s join public.r2_problems p on p.id = s.problem_id and p.concept is not null
      where s.user_id = auth.uid() and s.reviewed_at is not null));
end;
$$;

-- Klokken er åbnet (p_feedback = false), eller eleven har set sin feedback på Min side (true).
create or replace function public.notif_set(p_feedback boolean) returns void
language plpgsql volatile security definer set search_path = public as $$
begin
  if auth.uid() is null then
    raise exception 'Log ind først.';
  end if;
  insert into public.notif_laest as x (user_id, aabnet_at, feedback_at)
  values (auth.uid(), case when p_feedback then null else now() end, case when p_feedback then now() end)
  on conflict (user_id) do update set aabnet_at = coalesce(excluded.aabnet_at, x.aabnet_at),
                                      feedback_at = coalesce(excluded.feedback_at, x.feedback_at);
end;
$$;

revoke all on function public.admin_lektier(), public.admin_lektie_gem(bigint, text[], text, text, boolean),
  public.admin_lektie_fjern(bigint), public.mine_notifikationer(), public.notif_set(boolean) from public, anon;
grant execute on function public.admin_lektier(), public.admin_lektie_gem(bigint, text[], text, text, boolean),
  public.admin_lektie_fjern(bigint), public.mine_notifikationer(), public.notif_set(boolean) to authenticated;

-- ================================================================== Koncepter: videoer med undertekster og kommentarer
-- Fanen Koncepter viser videoerne, og mentorerne lægger dem op i Admin → Videoer. Filerne (mp4 + miniature) ligger i den
-- PRIVATE bucket 'koncept_video' og hentes med signerede links. En video er skjult for eleverne, til synlig = true.
create table if not exists public.k_videoer (
  id           bigint generated always as identity primary key,
  koncept      text not null check (koncept ~ '^[a-z0-9-]{1,60}$'),       -- id i web/src/koncepter/data.ts
  titel        text not null check (char_length(btrim(titel)) between 1 and 120),
  beskrivelse  text check (char_length(beskrivelse) <= 1000),
  fil          text not null unique,
  miniature    text,
  varighed     numeric not null check (varighed > 0),                     -- sekunder
  undertekster text check (char_length(undertekster) <= 200000),          -- WebVTT
  musik        text check (char_length(musik) <= 40),                     -- nøgle i web/src/koncepter/musik.ts; null = ingen
  opgaver      text[] not null default '{}' check (cardinality(opgaver) <= 8), -- opgaverne rundt om videoen; tom = de første
  nr           int not null default 0,
  synlig       boolean not null default false,
  oprettet     timestamptz not null default now()
);
-- loeser: opgaverne, videoen er løsningen på. Knappen "Se video løsning" vises under dem (og deres kopier) i træet.
alter table public.k_videoer add column if not exists loeser text[] not null default '{}' check (cardinality(loeser) <= 8);
alter table public.k_videoer enable row level security;
revoke all on public.k_videoer from anon, authenticated;
grant select on public.k_videoer to authenticated;
drop policy if exists k_videoer_read on public.k_videoer;
create policy k_videoer_read on public.k_videoer for select to authenticated using (synlig or public.is_admin());

insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('koncept_video', 'koncept_video', false, 52428800, array['video/mp4', 'image/jpeg'])
on conflict (id) do update set public = false, file_size_limit = excluded.file_size_limit,
  allowed_mime_types = excluded.allowed_mime_types;
-- Som funktion: et opslag direkte i policyen giver "infinite recursion" sammen med r2_upload (elevernes billeder).
create or replace function public.k_video_allowed(p_name text) returns boolean
language sql stable security definer set search_path = public as $$
  select public.is_admin() or exists (select 1 from public.k_videoer v where v.synlig and p_name in (v.fil, v.miniature));
$$;
revoke all on function public.k_video_allowed(text) from public, anon;
grant execute on function public.k_video_allowed(text) to authenticated;
drop policy if exists k_video_read on storage.objects;
create policy k_video_read on storage.objects for select to authenticated
  using (bucket_id = 'koncept_video' and public.k_video_allowed(name));
drop policy if exists k_video_upload on storage.objects;
create policy k_video_upload on storage.objects for insert to authenticated
  with check (bucket_id = 'koncept_video' and public.is_admin());
drop policy if exists k_video_delete on storage.objects;
create policy k_video_delete on storage.objects for delete to authenticated
  using (bucket_id = 'koncept_video' and public.is_admin());

-- Opret (p_id null) eller ret en video. Returnerer id.
create or replace function public.admin_kvideo_gem(p_id bigint, p jsonb) returns bigint
language plpgsql volatile security definer set search_path = public as $$
declare
  v public.k_videoer;
  r bigint;
begin
  if not public.is_admin() then
    raise exception 'Kun for mentorer.';
  end if;
  v := jsonb_populate_record(null::public.k_videoer, p);
  v.opgaver := coalesce(v.opgaver, '{}');
  v.loeser := coalesce(v.loeser, '{}');
  if exists (select 1 from unnest(v.opgaver || v.loeser) o where not exists (
      select 1 from public.r2_problems q where q.id = o and q.concept = v.koncept)) then
    raise exception 'En af opgaverne hører ikke til konceptet.';
  end if;
  if p_id is null then
    insert into public.k_videoer (koncept, titel, beskrivelse, fil, miniature, varighed, undertekster, musik, opgaver, loeser, nr, synlig)
    values (v.koncept, btrim(v.titel), nullif(btrim(v.beskrivelse), ''), v.fil, v.miniature, v.varighed, nullif(v.undertekster, ''),
            v.musik, v.opgaver, v.loeser, coalesce(v.nr, 0), coalesce(v.synlig, false))
    returning id into r;
  else
    update public.k_videoer set koncept = v.koncept, titel = btrim(v.titel), beskrivelse = nullif(btrim(v.beskrivelse), ''),
        fil = v.fil, miniature = v.miniature, varighed = v.varighed, undertekster = nullif(v.undertekster, ''), musik = v.musik,
        opgaver = v.opgaver, loeser = v.loeser, nr = coalesce(v.nr, 0), synlig = coalesce(v.synlig, false)
     where id = p_id returning id into r;
    if r is null then
      raise exception 'Videoen findes ikke.';
    end if;
  end if;
  return r;
end;
$$;

-- Slet en video (og kommentarerne). Returnerer filerne, som siden derefter sletter i Storage.
create or replace function public.admin_kvideo_slet(p_id bigint) returns text[]
language plpgsql volatile security definer set search_path = public as $$
declare
  r text[];
begin
  if not public.is_admin() then
    raise exception 'Kun for mentorer.';
  end if;
  delete from public.k_videoer where id = p_id returning array_remove(array[fil, miniature], null) into r;
  return coalesce(r, '{}');
end;
$$;

-- Kommentarer. Med navn: alle, der kan se videoen, kan se dem. Anonyme: kun mentorerne ser dem, og databasen gemmer ikke,
-- hvem der skrev (user_id er null, og kun datoen gemmes, ikke klokkeslættet), så heller ikke mentorerne kan slå det op.
create table if not exists public.k_video_kommentarer (
  id       uuid primary key default gen_random_uuid(),
  video_id bigint not null references public.k_videoer(id) on delete cascade,
  user_id  uuid references auth.users(id) on delete cascade, -- null = anonym
  tekst    text not null check (char_length(btrim(tekst)) between 1 and 2000),
  oprettet timestamptz not null
);
create index if not exists k_video_kommentarer_idx on public.k_video_kommentarer (video_id);
alter table public.k_video_kommentarer enable row level security;
revoke all on public.k_video_kommentarer from anon, authenticated;
-- Ingen policies: alt går gennem funktionerne nedenfor.

create or replace function public.kvideo_kommentarer(p_video bigint) returns json
language plpgsql stable security definer set search_path = public as $$
begin
  if auth.uid() is null then
    raise exception 'Log ind først.';
  end if;
  if not exists (select 1 from public.k_videoer v where v.id = p_video and (v.synlig or public.is_admin())) then
    return '[]'::json;
  end if;
  return coalesce((
    select json_agg(json_build_object('id', c.id, 'tekst', c.tekst, 'oprettet', c.oprettet, 'anonym', c.user_id is null,
                                      'navn', pr.display_name, 'min', c.user_id is not distinct from auth.uid())
                    order by c.oprettet desc, c.id)
      from public.k_video_kommentarer c left join public.profiles pr on pr.user_id = c.user_id
     where c.video_id = p_video and (c.user_id is not null or public.is_admin())), '[]'::json);
end;
$$;

create or replace function public.kvideo_kommenter(p_video bigint, p_tekst text, p_anonym boolean) returns void
language plpgsql volatile security definer set search_path = public as $$
begin
  if auth.uid() is null then
    raise exception 'Log ind først.';
  end if;
  if not exists (select 1 from public.k_videoer v where v.id = p_video and (v.synlig or public.is_admin())) then
    raise exception 'Videoen findes ikke.';
  end if;
  if char_length(btrim(coalesce(p_tekst, ''))) not between 1 and 2000 then
    raise exception 'Kommentaren skal være på 1–2000 tegn.';
  end if;
  -- Grænser mod spam. For anonyme tælles pr. video, ikke pr. elev: en tæller pr. elev ville kunne afsløre afsenderen.
  if p_anonym then
    if (select count(*) from public.k_video_kommentarer where video_id = p_video and user_id is null
          and oprettet >= date_trunc('day', now())) >= 50 then
      raise exception 'Der er kommet mange kommentarer i dag. Prøv igen i morgen.';
    end if;
    insert into public.k_video_kommentarer (video_id, user_id, tekst, oprettet) values (p_video, null, btrim(p_tekst), date_trunc('day', now()));
  else
    if (select count(*) from public.k_video_kommentarer where user_id = auth.uid() and oprettet > now() - interval '1 day') >= 30 then
      raise exception 'Du har skrevet mange kommentarer i dag. Prøv igen i morgen.';
    end if;
    insert into public.k_video_kommentarer (video_id, user_id, tekst, oprettet) values (p_video, auth.uid(), btrim(p_tekst), now());
  end if;
end;
$$;

-- Eleven kan slette sine egne kommentarer (med navn); mentorerne kan slette alle.
create or replace function public.kvideo_kommentar_slet(p_id uuid) returns void
language plpgsql volatile security definer set search_path = public as $$
begin
  delete from public.k_video_kommentarer where id = p_id and (user_id = auth.uid() or public.is_admin());
  if not found then
    raise exception 'Kommentaren kan ikke slettes.';
  end if;
end;
$$;

-- Visninger: hvem der har set hvor meget af hver video. dele er 10 bit, én for hver tiendedel, der er afspillet; delene
-- lægges sammen, så en video set over flere gange eller på flere enheder tæller rigtigt.
create table if not exists public.k_video_visninger (
  video_id bigint not null references public.k_videoer(id) on delete cascade,
  user_id  uuid not null references auth.users(id) on delete cascade,
  dele     int not null check (dele between 0 and 1023),
  primary key (video_id, user_id)
);
alter table public.k_video_visninger enable row level security;
revoke all on public.k_video_visninger from anon, authenticated;
-- Ingen policies: alt går gennem funktionerne nedenfor.

-- Siden kalder den, når videoen starter, og hver gang en ny tiendedel er afspillet. Mentorernes visninger gemmes ikke.
create or replace function public.kvideo_visning(p_video bigint, p_dele int) returns void
language plpgsql volatile security definer set search_path = public as $$
begin
  if auth.uid() is null then
    raise exception 'Log ind først.';
  end if;
  if public.is_admin() or not exists (select 1 from public.k_videoer v where v.id = p_video and v.synlig) then
    return;
  end if;
  insert into public.k_video_visninger as x (video_id, user_id, dele) values (p_video, auth.uid(), p_dele)
  on conflict (video_id, user_id) do update set dele = x.dele | excluded.dele;
end;
$$;

-- Antal elever pr. video: startet = har trykket afspil, faerdig = har afspillet mindst 8 af de 10 dele.
create or replace function public.admin_kvideo_visninger() returns json
language plpgsql stable security definer set search_path = public as $$
begin
  if not public.is_admin() then
    raise exception 'Kun for mentorer.';
  end if;
  return coalesce((
    select json_agg(t) from (
      select x.video_id, count(*)::int as startet, (count(*) filter (where bit_count(x.dele::bit(10)) >= 8))::int as faerdig
        from public.k_video_visninger x join auth.users u on u.id = x.user_id
       where not exists (select 1 from public.admins a where lower(a.email) = lower(u.email))
       group by x.video_id) t), '[]'::json);
end;
$$;
revoke all on function public.kvideo_visning(bigint, int), public.admin_kvideo_visninger() from public, anon;
grant execute on function public.kvideo_visning(bigint, int), public.admin_kvideo_visninger() to authenticated;

revoke all on function public.admin_kvideo_gem(bigint, jsonb), public.admin_kvideo_slet(bigint), public.kvideo_kommentarer(bigint),
  public.kvideo_kommenter(bigint, text, boolean), public.kvideo_kommentar_slet(uuid) from public, anon;
grant execute on function public.admin_kvideo_gem(bigint, jsonb), public.admin_kvideo_slet(bigint), public.kvideo_kommentarer(bigint),
  public.kvideo_kommenter(bigint, text, boolean), public.kvideo_kommentar_slet(uuid) to authenticated;
