begin;

create extension if not exists pgtap with schema extensions;

select plan(38);

-- ------------------------------------------------------------
-- Fixtures: Alice owns a public room with Bob in it, running a series with
-- one open question and one revealed. Carol owns a private room, and a
-- public room that has closed.
-- ------------------------------------------------------------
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
  ('00000000-0000-0000-0000-00000000ca01', 'authenticated', 'authenticated', 'carol@example.com'),
  ('00000000-0000-0000-0000-00000000d0d0', 'authenticated', 'authenticated', 'dora@example.com');

create function pg_temp.login(p_user_id uuid)
returns void
language sql
as $$
  select set_config('request.jwt.claim.sub', p_user_id::text, true);
  select set_config('request.jwt.claims', json_build_object('sub', p_user_id, 'role', 'authenticated')::text, true);
$$;

-- A visitor who isn't signed in: the anon key, no user.
create function pg_temp.logout()
returns void
language sql
as $$
  select set_config('request.jwt.claim.sub', '', true);
  select set_config('request.jwt.claims', '{"role": "anon"}', true);
$$;

create function pg_temp.setting(p_name text)
returns uuid
language sql
as $$ select current_setting('test.' || p_name)::uuid $$;

-- Alice: the public room, a series, two questions.
select pg_temp.login('00000000-0000-0000-0000-00000000a11c');
set local role authenticated;
select public.register_player('alice');
select set_config('test.room_id', (public.create_room('Derby Day Crew')->>'id'), true);
reset role;
update public.rooms set listed = true where id = pg_temp.setting('room_id');
select set_config('test.room_code', (select room_code from public.rooms where id = pg_temp.setting('room_id')), true);

select pg_temp.login('00000000-0000-0000-0000-000000000b0b');
set local role authenticated;
select public.register_player('bob');
select public.join_room(current_setting('test.room_code'));
reset role;

select pg_temp.login('00000000-0000-0000-0000-00000000a11c');
set local role authenticated;
select set_config('test.series_id', (public.create_series(pg_temp.setting('room_id'), 'Spring Cup')->>'id'), true);
select set_config(
  'test.open_id',
  (public.create_prediction(pg_temp.setting('room_id'), 'Who wins the derby?', array['Home', 'Away'], now() + interval '1 day', pg_temp.setting('series_id'))->>'prediction_id'),
  true
);
select set_config(
  'test.done_id',
  (public.create_prediction(pg_temp.setting('room_id'), 'Over 2.5 goals?', array['Yes', 'No'], now() + interval '1 day', pg_temp.setting('series_id'))->>'prediction_id'),
  true
);
-- Written ahead: hidden until it goes live tomorrow.
select set_config(
  'test.scheduled_id',
  (public.create_prediction(pg_temp.setting('room_id'), 'Who scores first?', array['Saka', 'Son'], now() + interval '3 days', pg_temp.setting('series_id'), now() + interval '1 day')->>'prediction_id'),
  true
);
reset role;

select set_config('test.home_id', (select id::text from public.prediction_options where prediction_id = pg_temp.setting('open_id') and label = 'Home'), true);
select set_config('test.away_id', (select id::text from public.prediction_options where prediction_id = pg_temp.setting('open_id') and label = 'Away'), true);
select set_config('test.yes_id', (select id::text from public.prediction_options where prediction_id = pg_temp.setting('done_id') and label = 'Yes'), true);
select set_config('test.no_id', (select id::text from public.prediction_options where prediction_id = pg_temp.setting('done_id') and label = 'No'), true);

-- Both pick on both questions.
select pg_temp.login('00000000-0000-0000-0000-000000000b0b');
set local role authenticated;
select public.place_bet(pg_temp.setting('open_id'), pg_temp.setting('home_id'), 100);
select public.place_bet(pg_temp.setting('done_id'), pg_temp.setting('yes_id'), 200);
reset role;

select pg_temp.login('00000000-0000-0000-0000-00000000a11c');
set local role authenticated;
select public.place_bet(pg_temp.setting('open_id'), pg_temp.setting('away_id'), 50);
select public.place_bet(pg_temp.setting('done_id'), pg_temp.setting('no_id'), 100);
reset role;

-- The second question locks and Yes wins.
update public.predictions set status = 'locked' where id = pg_temp.setting('done_id');
select pg_temp.login('00000000-0000-0000-0000-00000000a11c');
set local role authenticated;
select public.resolve_prediction_v2(pg_temp.setting('done_id'), pg_temp.setting('room_id'), 'win', pg_temp.setting('yes_id'));
reset role;

-- Carol: a private room with a question, and a public room that's closed.
select pg_temp.login('00000000-0000-0000-0000-00000000ca01');
set local role authenticated;
select public.register_player('carol');
select set_config('test.private_id', (public.create_room('Secret Society')->>'id'), true);
select set_config('test.closed_id', (public.create_room('Closed Club')->>'id'), true);
select set_config('test.new_id', (public.create_room('Brand New Room')->>'id'), true);
select set_config('test.private_series', (public.create_series(pg_temp.setting('private_id'), 'Hidden Cup')->>'id'), true);
select public.create_prediction(pg_temp.setting('private_id'), 'A private question?', array['A', 'B'], now() + interval '1 day', pg_temp.setting('private_series'));
reset role;
update public.rooms set listed = true, status = 'closed' where id = pg_temp.setting('closed_id');
update public.rooms set listed = true where id = pg_temp.setting('new_id');
select set_config('test.new_code', (select room_code from public.rooms where id = pg_temp.setting('new_id')), true);
select set_config('test.private_code', (select room_code from public.rooms where id = pg_temp.setting('private_id')), true);
select set_config('test.closed_code', (select room_code from public.rooms where id = pg_temp.setting('closed_id')), true);

select set_config('test.p_alice', (select id::text from public.players where username = 'alice'), true);
select set_config('test.p_bob', (select id::text from public.players where username = 'bob'), true);

-- Dora signs in but hasn't picked a name yet.
select pg_temp.login('00000000-0000-0000-0000-00000000d0d0');

-- What Bob, a member, sees in the standings, to compare with the public view.
select pg_temp.login('00000000-0000-0000-0000-000000000b0b');
set local role authenticated;
select set_config(
  'test.member_standings',
  (
    select json_agg(json_build_object('username', e->'username', 'rank', e->'rank', 'net_profit', e->'net_profit') order by ord)::text
    from json_array_elements(public.get_series_leaderboard(pg_temp.setting('room_id'), pg_temp.setting('series_id'), 'points')) with ordinality as t(e, ord)
  ),
  true
);
reset role;

-- ------------------------------------------------------------
-- 1. A signed-out visitor reads a public room
-- ------------------------------------------------------------
select pg_temp.logout();
set local role anon;

select set_config('test.public_room', public.get_public_room(current_setting('test.room_code'))::text, true);

select is(
  current_setting('test.public_room')::json->'room'->>'name',
  'Derby Day Crew',
  'a visitor sees a public room''s name'
);
select is(
  public.get_public_room(lower(current_setting('test.room_code')))->'room'->>'code',
  current_setting('test.room_code'),
  'a code typed in lower case still finds the room'
);
select is(
  (current_setting('test.public_room')::json->'room'->>'member_count')::int,
  2,
  'a visitor sees how many players are in it'
);
select is(
  current_setting('test.public_room')::json->'series'->>'title',
  'Spring Cup',
  'a visitor sees the series it''s playing'
);
select is(
  (
    select array_agg(q->>'title' order by ord)
    from json_array_elements(current_setting('test.public_room')::json->'questions') with ordinality as t(q, ord)
  ),
  array['Who wins the derby?', 'Over 2.5 goals?'],
  'a visitor sees the open question first, then the result'
);
select is(
  (
    select count(*)::int
    from json_array_elements(current_setting('test.public_room')::json->'questions') q
    where q->>'id' = current_setting('test.scheduled_id')
  ),
  0,
  'a visitor doesn''t see a scheduled question before it goes live'
);
select is(
  (
    select array_agg(o->>'label' order by (o->>'display_order')::int)
    from json_array_elements(current_setting('test.public_room')::json->'questions'->0->'options') o
  ),
  array['Home', 'Away'],
  'a visitor sees a question''s options'
);
select is(
  (
    select q->>'winning_option_id'
    from json_array_elements(current_setting('test.public_room')::json->'questions') q
    where q->>'id' = current_setting('test.done_id')
  ),
  current_setting('test.yes_id'),
  'a visitor sees a revealed result'
);
select is(
  (
    select q->>'winning_option_id'
    from json_array_elements(current_setting('test.public_room')::json->'questions') q
    where q->>'id' = current_setting('test.open_id')
  ),
  null,
  'an open question has no result'
);
select is(
  (
    select (q->>'picks')::int
    from json_array_elements(current_setting('test.public_room')::json->'questions') q
    where q->>'id' = current_setting('test.open_id')
  ),
  2,
  'a visitor sees how many picks an open question has'
);
select is(
  (
    select array_agg(k order by k)
    from json_object_keys(current_setting('test.public_room')::json->'questions'->0) k
  ),
  array['deadline', 'description', 'id', 'no_result_reason', 'options', 'picks', 'points_in_play',
        'resolved_at', 'series_prediction_number', 'status', 'title', 'winning_option_id'],
  'a question carries no picks by player'
);
select is(
  (
    select array_agg(distinct k order by k)
    from json_array_elements(current_setting('test.public_room')::json->'questions') q,
         json_array_elements(q->'options') o,
         json_object_keys(o) k
  ),
  array['display_order', 'id', 'label'],
  'an option carries no points or picks, so the split stays hidden'
);

-- Standings: names and points only, ranked as members see them.
select is(
  (
    select json_agg(json_build_object('username', e->'username', 'rank', e->'rank', 'net_profit', e->'net_profit') order by ord)::text
    from json_array_elements(current_setting('test.public_room')::json->'standings') with ordinality as t(e, ord)
  ),
  current_setting('test.member_standings'),
  'a visitor sees the same standings as the room''s members'
);
select is(
  (
    select array_agg(k order by k)
    from json_object_keys(current_setting('test.public_room')::json->'standings'->0) k
  ),
  array['balance', 'bets_needed', 'is_ranked', 'net_profit', 'rank', 'required_bets', 'total_revealed_bets', 'username', 'winning_bets'],
  'a standings row is a display name and points, with no player id or stats'
);
select ok(
  position(
    current_setting('test.p_bob') in current_setting('test.public_room')
  ) = 0
  and position(
    current_setting('test.p_alice') in current_setting('test.public_room')
  ) = 0,
  'no player id appears anywhere in the public room'
);
select ok(
  position('@example.com' in current_setting('test.public_room')) = 0
  and position('00000000-0000-0000-0000-00000000' in current_setting('test.public_room')) = 0,
  'no email or account id appears anywhere in the public room'
);

select is(
  public.get_public_room(current_setting('test.new_code'))->>'series',
  null,
  'a public room with no series yet has no series'
);
select is(
  (
    select json_array_length(r->'questions') + json_array_length(r->'standings')
    from public.get_public_room(current_setting('test.new_code')) r
  ),
  0,
  'and no questions or standings'
);

-- ------------------------------------------------------------
-- 2. Private and closed rooms show nothing
-- ------------------------------------------------------------
select throws_ok(
  format($$ select public.get_public_room(%L) $$, current_setting('test.private_code')),
  'P0002', 'Room not found',
  'a visitor gets nothing from a private room, even with its code'
);
select throws_ok(
  format($$ select public.get_public_room(%L) $$, current_setting('test.closed_code')),
  'P0002', 'Room not found',
  'a visitor gets nothing from a public room that has closed'
);
select throws_ok(
  $$ select public.get_public_room('NOPE00') $$,
  'P0002', 'Room not found',
  'an unknown code fails the same way as a private one'
);
select throws_ok(
  $$ select public.get_public_room(null) $$,
  'P0002', 'Room not found',
  'no code finds nothing'
);

-- ------------------------------------------------------------
-- 3. Explore for a signed-out visitor
-- ------------------------------------------------------------
select is(
  (select array_agg(r->>'name') from json_array_elements(public.get_explore_rooms()) r),
  array['Derby Day Crew', 'Brand New Room'],
  'a visitor''s Explore lists active public rooms only'
);
select is(
  json_array_length(public.get_explore_rooms(repeat('x', 5000), 30, 1000000)),
  0,
  'a huge search or offset is capped, not refused'
);
select is(
  (select r->>'my_status' from json_array_elements(public.get_explore_rooms()) r limit 1),
  null,
  'a visitor has no status in any room'
);

-- ------------------------------------------------------------
-- 4. Nothing else is open to a signed-out visitor
-- ------------------------------------------------------------
select is(
  (
    select array_agg(p.proname::text order by p.proname)
    from pg_proc p
    join pg_namespace n on n.oid = p.pronamespace
    where n.nspname = 'public'
      and p.proname in (
        'get_player_profile', 'get_head_to_head', 'get_people_you_play_with', 'get_room_member_stats',
        'get_room_member_style', 'get_room_member_recent_predictions', 'get_series_leaderboard',
        'get_room_overall_standings', 'get_room_by_code', 'get_room_activities', 'get_prediction_talk',
        'get_room_prediction_history', 'get_pick_counts', 'get_player', 'join_room', 'place_bet',
        'set_prediction_reaction', 'post_prediction_phrase'
      )
      and has_function_privilege('anon', p.oid, 'EXECUTE')
  ),
  null,
  'a visitor can''t call profile, head to head, member, talk, activity or write functions'
);
select throws_ok(
  format($$ select public.get_player_profile(%L) $$, pg_temp.setting('p_bob')),
  '42501', null,
  'a visitor can''t read a player profile'
);
select throws_ok(
  format($$ select public.get_head_to_head(%L) $$, pg_temp.setting('p_bob')),
  '42501', null,
  'a visitor can''t read head to head'
);
select throws_ok(
  format($$ select public.get_series_leaderboard(%L, %L, 'points') $$, pg_temp.setting('room_id'), pg_temp.setting('series_id')),
  '42501', null,
  'a visitor can''t read the full member standings'
);
select throws_ok(
  format($$ select public.join_room(%L, 'explore') $$, current_setting('test.room_code')),
  '42501', null,
  'a visitor can''t join a room'
);
select throws_ok(
  format($$ select public.place_bet(%L, %L, 10) $$, pg_temp.setting('open_id'), pg_temp.setting('home_id')),
  '42501', null,
  'a visitor can''t pick'
);
select throws_ok(
  $$ select count(*) from public.players $$,
  '42501', null,
  'a visitor can''t read players'
);
select throws_ok(
  $$ select count(*) from public.bets $$,
  '42501', null,
  'a visitor can''t read picks'
);
select throws_ok(
  $$ select private.series_leaderboard(null, null, 'points') $$,
  '42501', null,
  'a visitor can''t call the internal standings'
);

reset role;

-- ------------------------------------------------------------
-- 5. Signed in, nothing changes
-- ------------------------------------------------------------
select ok(
  not has_function_privilege('authenticated', 'public.get_public_room(text)', 'EXECUTE'),
  'the public lookup isn''t granted to signed-in players (they use the member views)'
);

select pg_temp.login('00000000-0000-0000-0000-00000000ca01');
set local role authenticated;
select is(
  (
    select r->>'my_status'
    from json_array_elements(public.get_explore_rooms()) r
    where r->>'room_code' = current_setting('test.room_code')
  ),
  null,
  'a signed-in outsider still sees the room in Explore'
);
select throws_ok(
  format($$ select public.get_series_leaderboard(%L, %L, 'points') $$, pg_temp.setting('room_id'), pg_temp.setting('series_id')),
  'P0011', null,
  'an outsider still can''t read the member standings'
);
reset role;

select pg_temp.login('00000000-0000-0000-0000-00000000d0d0');
set local role authenticated;
select throws_ok(
  $$ select public.get_explore_rooms() $$,
  'P0004', null,
  'signed in without a player, Explore still asks to finish registering'
);
reset role;

select * from finish();
rollback;
