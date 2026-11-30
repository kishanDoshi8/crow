begin;

create extension if not exists pgtap with schema extensions;

select plan(32);

-- Football results Crow confirms itself: a final score from the feed that
-- holds across two reads 30 minutes apart, with a clear answer for every
-- question rooms have. Cricket, unclear answers and competitions with the
-- switch off wait for an admin. Alice hosts room A and is a Crow admin;
-- Bob plays in room A; Cara hosts room B.

-- Push config is set, so pushes are dispatched and logged.
insert into private.notification_config (key, value)
values
  ('supabase_url', 'http://localhost:54321'),
  ('notification_function_secret', 'secret'),
  ('service_role_key', 'service-key'),
  ('app_url', 'https://crow.test')
on conflict (key) do update set value = excluded.value;

insert into auth.users (id, aud, role, email)
values
  ('00000000-0000-0000-0000-00000000a11c', 'authenticated', 'authenticated', 'alice@example.com'),
  ('00000000-0000-0000-0000-000000000b0b', 'authenticated', 'authenticated', 'bob@example.com'),
  ('00000000-0000-0000-0000-00000000c4a1', 'authenticated', 'authenticated', 'cara@example.com');

create function pg_temp.login(p_user_id uuid)
returns void
language sql
as $$
  select set_config('request.jwt.claim.sub', p_user_id::text, true);
  select set_config('request.jwt.claims', json_build_object('sub', p_user_id, 'role', 'authenticated')::text, true);
$$;

create function pg_temp.setting(p_name text)
returns uuid
language sql
as $$ select current_setting('test.' || p_name)::uuid $$;

create function pg_temp.fixture(
  p_ref text, p_home text, p_away text, p_kickoff timestamptz,
  p_status text default 'scheduled', p_result jsonb default null, p_format text default null
)
returns jsonb
language sql
as $$
  select jsonb_build_object(
    'provider_ref', p_ref,
    'kickoff_at', p_kickoff,
    'status', p_status,
    'matchday', 13,
    'round_label', 'Matchweek 13',
    'stage_kind', case when p_format is null then 'league' else 'group' end,
    'match_format', p_format,
    'home', jsonb_build_object('provider_ref', 't-' || p_home, 'name', p_home || ' FC', 'short_name', p_home),
    'away', jsonb_build_object('provider_ref', 't-' || p_away, 'name', p_away || ' FC', 'short_name', p_away),
    'result', p_result
  )
$$;

-- A finished result as the football-data adapter writes it.
create function pg_temp.result(p_home int, p_away int)
returns jsonb
language sql
as $$
  select jsonb_build_object(
    'winner', case when p_home > p_away then 'home' when p_home < p_away then 'away' else 'draw' end,
    'duration', 'regular',
    'full_time', jsonb_build_object('home', p_home, 'away', p_away),
    'half_time', jsonb_build_object('home', 0, 'away', 0)
  )
$$;

-- The feed reports a played Premier League match (kicked off 3 hours ago).
create function pg_temp.feed(p_ref text, p_home text, p_away text, p_result jsonb)
returns void
language sql
as $$
  select public.sync_competition_fixtures('football-data', 'PL', '2026/27', jsonb_build_array(
    pg_temp.fixture(p_ref, p_home, p_away, now() - interval '3 hours', 'finished', p_result)
  ));
$$;

create function pg_temp.fixture_id(p_ref text)
returns uuid
language sql
security definer
as $$ select id from catalog.fixtures where provider_ref = p_ref $$;

create function pg_temp.question(p_ref text, p_key text)
returns uuid
language sql
security definer
as $$
  select q.id from catalog.fixture_questions q
  join catalog.question_templates t on t.id = q.template_id
  where q.fixture_id = pg_temp.fixture_id(p_ref) and t.key = p_key
$$;

create function pg_temp.room_question(p_room text, p_ref text, p_key text)
returns uuid
language sql
security definer
as $$
  select p.id from public.predictions p
  where p.room_id = pg_temp.setting(p_room)
    and p.fixture_question_id = pg_temp.question(p_ref, p_key)
$$;

create function pg_temp.option(p_room text, p_ref text, p_key text, p_option text)
returns uuid
language sql
security definer
as $$
  select id from public.prediction_options
  where prediction_id = pg_temp.room_question(p_room, p_ref, p_key) and option_key = p_option
$$;

-- Puts a match in the past and locks its room questions, as kickoff and
-- the every-minute lock job would.
create function pg_temp.kick_off(p_ref text)
returns void
language sql
security definer
as $$
  update public.predictions p set status = 'locked', deadline = now() - interval '3 hours'
  from catalog.fixture_questions q
  join catalog.fixtures f on f.id = q.fixture_id
  where q.id = p.fixture_question_id and f.provider_ref = p_ref
    and p.status = 'draft' and p.deadline <= f.kickoff_at;
  update catalog.fixtures set kickoff_at = now() - interval '3 hours' where provider_ref = p_ref;
$$;

-- Time can't pass in a test: moves the feed's first read of the final
-- score (and the last result check) back instead.
create function pg_temp.first_read_ago(p_ref text, p_minutes int)
returns void
language sql
security definer
as $$
  update catalog.fixtures
  set result_final_at = now() - make_interval(mins => p_minutes),
      result_checked_at = now() - make_interval(mins => p_minutes)
  where provider_ref = p_ref;
$$;

create function pg_temp.premier_league()
returns uuid
language sql
security definer
as $$ select id from catalog.competitions where provider = 'football-data' and provider_ref = 'PL' $$;

create function pg_temp.confirmation(p_ref text)
returns text
language sql
security definer
as $$
  select row(f.result_confirmed_at is not null, pl.username, f.result_auto_confirmed)::text
  from catalog.fixtures f
  left join public.players pl on pl.id = f.result_confirmed_by
  where f.provider_ref = p_ref
$$;

-- The pushes admins would get now, joined.
create function pg_temp.alerts()
returns text
language sql
security definer
as $$ select string_agg(p->>'body', ' | ') from json_array_elements(private.admin_alerts()->'pushes') p $$;

-- Only this test's competitions alert.
update catalog.competitions set active = false where provider <> 'football-data';

select public.sync_competition_fixtures('football-data', 'PL', '2026/27', jsonb_build_array(
  pg_temp.fixture('pl-1', 'Arsenal', 'Chelsea', now() + interval '2 days'),
  pg_temp.fixture('pl-2', 'Liverpool', 'Spurs', now() + interval '2 days'),
  pg_temp.fixture('pl-3', 'Everton', 'Fulham', now() + interval '2 days')
));

-- Rooms and players.
select pg_temp.login('00000000-0000-0000-0000-00000000a11c');
select public.register_player('alice');
insert into public.platform_admins (player_id) select id from public.players where username = 'alice';
select set_config('test.room_a', (public.create_room('Room A')->>'id'), true);
select set_config('test.series_a', (public.create_series(pg_temp.setting('room_a'), 'Season')->>'id'), true);
select pg_temp.login('00000000-0000-0000-0000-000000000b0b');
select public.register_player('bob');
select public.join_room((select room_code from public.rooms where id = pg_temp.setting('room_a')));
select pg_temp.login('00000000-0000-0000-0000-00000000c4a1');
select public.register_player('cara');
select set_config('test.room_b', (public.create_room('Room B')->>'id'), true);
select set_config('test.series_b', (public.create_series(pg_temp.setting('room_b'), 'Season')->>'id'), true);

set local role authenticated;
select public.add_fixture_questions(pg_temp.setting('room_b'), pg_temp.setting('series_b'),
  array[pg_temp.question('pl-1', 'who_wins'), pg_temp.question('pl-1', 'both_score')]);
select pg_temp.login('00000000-0000-0000-0000-00000000a11c');
select public.add_fixture_questions(pg_temp.setting('room_a'), pg_temp.setting('series_a'),
  array[pg_temp.question('pl-1', 'who_wins'), pg_temp.question('pl-1', 'both_score'),
        pg_temp.question('pl-2', 'who_wins'), pg_temp.question('pl-3', 'who_wins')]);
-- A one-off question on pl-3: no feed can answer it.
select set_config('test.extra', (public.admin_add_fixture_extra(pg_temp.fixture_id('pl-3'), 'Does anyone get sent off?', null, array['Yes', 'No'])->>'id'), true);
select public.add_fixture_questions(pg_temp.setting('room_a'), pg_temp.setting('series_a'), array[pg_temp.setting('extra')]);
-- Picks on both sides, so the result settles points.
select public.place_bet(pg_temp.room_question('room_a', 'pl-1', 'who_wins'), pg_temp.option('room_a', 'pl-1', 'who_wins', 'draw'), 100);
select pg_temp.login('00000000-0000-0000-0000-000000000b0b');
select public.place_bet(pg_temp.room_question('room_a', 'pl-1', 'who_wins'), pg_temp.option('room_a', 'pl-1', 'who_wins', 'home'), 100);
reset role;

select pg_temp.kick_off('pl-1');
select pg_temp.kick_off('pl-2');
select pg_temp.kick_off('pl-3');

-- ------------------------------------------------------------
-- 1. One read of the final score isn't enough
-- ------------------------------------------------------------
select pg_temp.feed('pl-1', 'Arsenal', 'Chelsea', pg_temp.result(2, 0));
select is(
  (select row(result_final_at = now(), result_final_read_at = now())::text from catalog.fixtures where provider_ref = 'pl-1'),
  '(t,t)',
  'the sync records when the feed first and last gave the final score'
);
select is(private.auto_confirm_fixtures(), 0, 'a final score read once waits');
select is(pg_temp.confirmation('pl-1'), '(f,,f)', 'and isn''t confirmed');
select is(pg_temp.alerts(), null, 'admins aren''t pushed about a result Crow is about to confirm');
select is(private.fixture_awaiting_auto_confirm(pg_temp.fixture_id('pl-1')), true, 'it''s waiting on Crow');

update catalog.fixtures set result_checked_at = now() - interval '20 minutes' where provider_ref = 'pl-1';
select is(private.fixture_result_due(pg_temp.fixture_id('pl-1')), true, 'so the results job asks the feed again');

-- ------------------------------------------------------------
-- 2. A changed score starts over
-- ------------------------------------------------------------
select pg_temp.first_read_ago('pl-1', 40);
select pg_temp.feed('pl-1', 'Arsenal', 'Chelsea', pg_temp.result(2, 1));
select is(
  (select result_final_at = now() from catalog.fixtures where provider_ref = 'pl-1'),
  true,
  'a new score from the feed resets the first read'
);
select is(private.auto_confirm_fixtures(), 0, 'a score that changed waits');

-- ------------------------------------------------------------
-- 3. A score that held is confirmed by Crow
-- ------------------------------------------------------------
-- Room B reveals one question by hand before Crow gets there.
select pg_temp.login('00000000-0000-0000-0000-00000000c4a1');
set local role authenticated;
select public.resolve_prediction_v2(pg_temp.room_question('room_b', 'pl-1', 'both_score'), pg_temp.setting('room_b'), 'no_result', null, 'Cara says so');
reset role;

select pg_temp.first_read_ago('pl-1', 35);
select pg_temp.feed('pl-1', 'Arsenal', 'Chelsea', pg_temp.result(2, 1));
select is(
  private.fixture_result_due(pg_temp.fixture_id('pl-1')),
  false,
  'two reads 30 minutes apart: the feed needn''t be asked again'
);
delete from private.notification_dispatch_log;
select is(private.auto_confirm_fixtures(), 1, 'the same score 30 minutes on is confirmed');
select is(pg_temp.confirmation('pl-1'), '(t,,t)', 'by Crow, with no admin');
select is(
  (select row(p.status, o.option_key, p.resolved_by is null, p.revealed_by_crow)::text
   from public.predictions p join public.prediction_options o on o.id = p.winning_option_id
   where p.id = pg_temp.room_question('room_a', 'pl-1', 'who_wins')),
  '(revealed,home,t,t)',
  'room questions are revealed by Crow with the resolver''s answer'
);
select is(
  (select row(status, revealed_by_crow)::text from public.predictions where id = pg_temp.room_question('room_a', 'pl-1', 'both_score')),
  '(no_result,t)',
  'every question on the match (nobody picked this one: no result)'
);
select is(
  (select row(no_result_reason, revealed_by_crow)::text from public.predictions where id = pg_temp.room_question('room_b', 'pl-1', 'both_score')),
  '("Cara says so",f)',
  'a question a room revealed by hand is left alone'
);
select is(
  (select array_agg(pl.username order by pl.username)
   from private.notification_dispatch_log l
   join public.players pl on pl.id::text = l.payload->'payload'->>'target_player_id'
   where l.event_type = 'result_revealed'),
  array['alice', 'bob'],
  'pushes go out as when an admin confirms: one per player who picked'
);
select is(private.auto_confirm_fixtures(), 0, 'a confirmed match isn''t confirmed again');

select pg_temp.login('00000000-0000-0000-0000-00000000a11c');
set local role authenticated;
select is(
  (select (f->>'auto_confirmed') || '/' || coalesce(f->>'confirmed_by', 'nobody')
   from json_array_elements(public.admin_get_results()->'confirmed') f where f->>'home' = 'Arsenal'),
  'true/nobody',
  '/admin shows it was confirmed by Crow'
);

-- ------------------------------------------------------------
-- 4. An admin can still fix it
-- ------------------------------------------------------------
select is(
  public.admin_confirm_fixture(pg_temp.fixture_id('pl-1'), json_build_object(
    pg_temp.question('pl-1', 'who_wins'), 'draw',
    pg_temp.question('pl-1', 'both_score'), 'yes'
  )::jsonb)->>'fixed',
  '2',
  'confirming again with other answers fixes the winner in both rooms Crow revealed it in'
);
reset role;
select is(pg_temp.confirmation('pl-1'), '(t,alice,f)', 'and the match is now confirmed by the admin');
select is(
  (select row(no_result_reason, revealed_by_crow)::text from public.predictions where id = pg_temp.room_question('room_b', 'pl-1', 'both_score')),
  '("Cara says so",f)',
  'room B''s own result still stands'
);

-- ------------------------------------------------------------
-- 5. The switch
-- ------------------------------------------------------------
select pg_temp.feed('pl-2', 'Liverpool', 'Spurs', pg_temp.result(1, 0));
select pg_temp.first_read_ago('pl-2', 40);
select pg_temp.feed('pl-2', 'Liverpool', 'Spurs', pg_temp.result(1, 0));

select pg_temp.login('00000000-0000-0000-0000-000000000b0b');
set local role authenticated;
select throws_ok(
  format($$ select public.admin_set_competition_auto_confirm(%L, false) $$, pg_temp.premier_league()),
  'P0012', null,
  'players can''t switch auto-confirm'
);
reset role;
select pg_temp.login('00000000-0000-0000-0000-00000000a11c');
set local role authenticated;
select public.admin_set_competition_auto_confirm(pg_temp.premier_league(), false);
select is(
  (select (c->>'auto_confirm')::boolean from json_array_elements(public.admin_get_competitions()) c where c->>'name' = 'Premier League'),
  false,
  'an admin switches it off for a competition'
);
reset role;
select is(private.auto_confirm_fixtures(), 0, 'switched off, a score that held waits for an admin');
select is(pg_temp.confirmation('pl-2'), '(f,,f)', 'and stays unconfirmed');
select ok(pg_temp.alerts() like '%Liverpool FC vs Spurs FC%', 'admins are pushed about it');

set local role authenticated;
select public.admin_set_competition_auto_confirm(pg_temp.premier_league(), true);
reset role;
select is(private.auto_confirm_fixtures(), 1, 'switched back on, Crow confirms it');

-- ------------------------------------------------------------
-- 6. What always needs a person
-- ------------------------------------------------------------
-- pl-3 has a one-off question no resolver can answer.
select pg_temp.feed('pl-3', 'Everton', 'Fulham', pg_temp.result(0, 0));
select pg_temp.first_read_ago('pl-3', 40);
select pg_temp.feed('pl-3', 'Everton', 'Fulham', pg_temp.result(0, 0));
select is(private.auto_confirm_fixtures(), 0, 'a match with a question that has no clear answer waits for an admin');
select ok(pg_temp.alerts() like '%Everton FC vs Fulham FC%', 'and admins are pushed about it right away');

-- Cricket, even with a clear answer and a score that held.
insert into catalog.competitions (sport, name, format, kind, provider, provider_ref, active)
values ('cricket', 'Asia Cup', 'mixed', 'tour', 'test', 'asia', true);
select public.sync_competition_fixtures('test', 'asia', '2026', jsonb_build_array(
  pg_temp.fixture('t-1', 'India', 'Pakistan', now() + interval '1 day', 'scheduled', null, 't20')
));
select pg_temp.login('00000000-0000-0000-0000-00000000a11c');
set local role authenticated;
select public.add_fixture_questions(pg_temp.setting('room_a'), pg_temp.setting('series_a'), array[pg_temp.question('t-1', 'who_wins')]);
reset role;
select pg_temp.kick_off('t-1');
update catalog.fixtures
set status = 'finished', result_source = 'provider',
    result = '{"winner": "home", "detailed": true, "innings": [], "status_text": "India won"}',
    result_final_at = now() - interval '2 hours', result_final_read_at = now()
where provider_ref = 't-1';
select is(
  private.fixture_question_outcome(pg_temp.question('t-1', 'who_wins')),
  'home',
  'a cricket match with a clear answer'
);
select is(private.auto_confirm_fixtures(), 0, 'is never confirmed by Crow');

-- Only the results job confirms as Crow.
select ok(not has_function_privilege('authenticated', 'private.confirm_fixture(uuid, jsonb, uuid)', 'EXECUTE'), 'players can''t confirm a match directly');
select ok(not has_function_privilege('authenticated', 'private.auto_confirm_fixtures()', 'EXECUTE'), 'or run auto-confirm');

select * from finish();
rollback;
