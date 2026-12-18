begin;

create extension if not exists pgtap with schema extensions;

select plan(27);

insert into auth.users (id, aud, role, email)
values
  ('00000000-0000-0000-0000-00000000a11c', 'authenticated', 'authenticated', 'alice@example.com'),
  ('00000000-0000-0000-0000-000000000b0b', 'authenticated', 'authenticated', 'bob@example.com'),
  ('00000000-0000-0000-0000-00000000ca01', 'authenticated', 'authenticated', 'carol@example.com');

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

create function pg_temp.option_id(p_prediction text, p_label text)
returns uuid
language sql
as $$
  select id from public.prediction_options
  where prediction_id = pg_temp.setting(p_prediction) and label = p_label
$$;

-- The app-open recap, called as that player.
create function pg_temp.recap(p_user_id uuid)
returns json
language plpgsql
as $$
declare v json;
begin
  perform pg_temp.login(p_user_id);
  set local role authenticated;
  v := public.get_my_results_recap();
  reset role;
  return v;
end;
$$;

-- Alice runs two rooms. Bob is in Room A only; Carol is in both.
select pg_temp.login('00000000-0000-0000-0000-00000000a11c');
select public.register_player('alice');
select set_config('test.room_a', (public.create_room('Room A')->>'id'), true);
select set_config('test.room_b', (public.create_room('Room B')->>'id'), true);
select set_config('test.code_a', (select room_code from public.rooms where id = pg_temp.setting('room_a')), true);
select set_config('test.code_b', (select room_code from public.rooms where id = pg_temp.setting('room_b')), true);
select pg_temp.login('00000000-0000-0000-0000-000000000b0b');
select public.register_player('bob');
select public.join_room(current_setting('test.code_a'));
select pg_temp.login('00000000-0000-0000-0000-00000000ca01');
select public.register_player('carol');
select public.join_room(current_setting('test.code_a'));
select public.join_room(current_setting('test.code_b'));

select pg_temp.login('00000000-0000-0000-0000-00000000a11c');
select set_config('test.cup_a', (public.create_series(pg_temp.setting('room_a'), 'Cup A', null, 0, 1000, 100, 1)->>'id'), true);
select set_config('test.cup_b', (public.create_series(pg_temp.setting('room_b'), 'Cup B', null, 0, 1000, 100, 1)->>'id'), true);
select set_config('test.ga', (public.create_prediction(pg_temp.setting('room_a'), 'Game A', array['Home', 'Away'], now() + interval '1 day', pg_temp.setting('cup_a'))->>'prediction_id'), true);
select set_config('test.gb', (public.create_prediction(pg_temp.setting('room_b'), 'Game B', array['Home', 'Away'], now() + interval '1 day', pg_temp.setting('cup_b'))->>'prediction_id'), true);
select public.place_bet(pg_temp.setting('ga'), pg_temp.option_id('ga', 'Home'), 100);
select public.place_bet(pg_temp.setting('gb'), pg_temp.option_id('gb', 'Away'), 50);
select pg_temp.login('00000000-0000-0000-0000-000000000b0b');
select public.place_bet(pg_temp.setting('ga'), pg_temp.option_id('ga', 'Away'), 100);
select pg_temp.login('00000000-0000-0000-0000-00000000ca01');
select public.place_bet(pg_temp.setting('ga'), pg_temp.option_id('ga', 'Away'), 100);
select public.place_bet(pg_temp.setting('gb'), pg_temp.option_id('gb', 'Home'), 100);

update public.predictions set status = 'locked' where id in (pg_temp.setting('ga'), pg_temp.setting('gb'));
select pg_temp.login('00000000-0000-0000-0000-00000000a11c');
select public.resolve_prediction_v2(pg_temp.setting('ga'), pg_temp.setting('room_a'), 'win', pg_temp.option_id('ga', 'Home'));
drop table if exists _winner_gains;
select public.resolve_prediction_v2(pg_temp.setting('gb'), pg_temp.setting('room_b'), 'win', pg_temp.option_id('gb', 'Home'));
drop table if exists _winner_gains;
-- Game A settled first, so the recap tells it first.
update public.predictions set resolved_at = now() - interval '2 hours' where id = pg_temp.setting('ga');

select is(json_array_length(pg_temp.recap('00000000-0000-0000-0000-00000000a11c')), 2, 'the recap covers every room at once');
select is(
  (select array_agg(e->>'room_name') from json_array_elements(pg_temp.recap('00000000-0000-0000-0000-00000000a11c')) e),
  array['Room A', 'Room B'],
  'oldest result first, each with its room'
);
select is(
  (select jsonb_build_object('net', (e->>'net')::int, 'pickers', (e->>'pickers')::int, 'same_pick', (e->>'same_pick')::int, 'series_title', e->>'series_title', 'room_streak', (e->>'room_streak')::int)
   from json_array_elements(pg_temp.recap('00000000-0000-0000-0000-00000000a11c')) e
   where e->>'prediction_id' = current_setting('test.ga')),
  '{"net": 200, "pickers": 3, "same_pick": 1, "series_title": "Cup A", "room_streak": 1}'::jsonb,
  'a lone call says how many picked, how many agreed, and the run it is on'
);
select is(
  (select (e->>'net')::int from json_array_elements(pg_temp.recap('00000000-0000-0000-0000-00000000a11c')) e
   where e->>'prediction_id' = current_setting('test.gb')),
  -50,
  'a lost pick shows what it cost'
);
select is(
  (select (e->'others')::jsonb from json_array_elements(pg_temp.recap('00000000-0000-0000-0000-000000000b0b')) e
   where e->>'prediction_id' = current_setting('test.ga')),
  '[{"username": "alice", "same": false, "called": true}, {"username": "carol", "same": true, "called": false}]'::jsonb,
  'each result names the others: who picked the same, who called it'
);
select is(
  (select (e->'split')::jsonb from json_array_elements(pg_temp.recap('00000000-0000-0000-0000-000000000b0b')) e
   where e->>'prediction_id' = current_setting('test.ga')),
  '[{"label": "Home", "picks": 1, "mine": false, "won": true}, {"label": "Away", "picks": 2, "mine": true, "won": false}]'::jsonb,
  'each result shows how the picks split, in the question''s order'
);
select is(
  (select (e->'split')::jsonb from json_array_elements(pg_temp.recap('00000000-0000-0000-0000-00000000ca01')) e
   where e->>'prediction_id' = current_setting('test.gb')),
  '[{"label": "Home", "picks": 1, "mine": true, "won": true}, {"label": "Away", "picks": 1, "mine": false, "won": false}]'::jsonb,
  'the split counts only that question''s picks'
);
select is(json_array_length(pg_temp.recap('00000000-0000-0000-0000-000000000b0b')), 1, 'only the player''s own picks, in rooms they''re in');

select pg_temp.login('00000000-0000-0000-0000-00000000a11c');
set local role authenticated;
select public.mark_results_seen(array[pg_temp.setting('ga')]);
reset role;
select is(json_array_length(pg_temp.recap('00000000-0000-0000-0000-00000000a11c')), 1, 'seen results leave the recap');
select pg_temp.login('00000000-0000-0000-0000-00000000a11c');
set local role authenticated;
select is(
  json_array_length(public.get_my_results_recap(now() - interval '7 days')),
  2,
  'a replay shows the week again, seen or not'
);
reset role;
select is(json_array_length(pg_temp.recap('00000000-0000-0000-0000-000000000b0b')), 1, 'seeing is per player');

-- A pick still waiting on its result isn't in the recap.
select pg_temp.login('00000000-0000-0000-0000-00000000a11c');
select set_config('test.gc', (public.create_prediction(pg_temp.setting('room_a'), 'Game C', array['Home', 'Away'], now() + interval '1 day', pg_temp.setting('cup_a'))->>'prediction_id'), true);
select public.place_bet(pg_temp.setting('gc'), pg_temp.option_id('gc', 'Home'), 10);
update public.predictions set status = 'locked' where id = pg_temp.setting('gc');
select is(json_array_length(pg_temp.recap('00000000-0000-0000-0000-00000000a11c')), 1, 'locked picks wait for their result');

-- The summary: your place, the player to chase, what's open to pick.
select pg_temp.login('00000000-0000-0000-0000-00000000a11c');
select public.create_prediction(pg_temp.setting('room_a'), 'Game D', array['Home', 'Away'], now() + interval '1 day', pg_temp.setting('cup_a'));
set local role authenticated;
select is(
  (select jsonb_build_object('rank', (e->>'rank')::int, 'ahead', (e->'rival'->>'ahead')::boolean, 'open_questions', (e->>'open_questions')::int)
   from json_array_elements(public.get_my_recap_standings(array[pg_temp.setting('cup_a')])) e),
  '{"rank": 1, "ahead": false, "open_questions": 1}'::jsonb,
  'the leader sees who is behind them and the one open question they have not picked'
);
reset role;
select pg_temp.login('00000000-0000-0000-0000-000000000b0b');
set local role authenticated;
select is(
  json_array_length(public.get_my_recap_standings(array[pg_temp.setting('cup_b')])),
  0,
  'nothing for a series in a room you are not in'
);
reset role;

-- A player who is no longer in a room stops seeing its results.
select is(json_array_length(pg_temp.recap('00000000-0000-0000-0000-00000000ca01')), 2, 'carol sees both rooms');
delete from public.room_members
where room_id = pg_temp.setting('room_b')
  and player_id = (select id from public.players where username = 'carol');
select is(
  (select array_agg(e->>'room_name') from json_array_elements(pg_temp.recap('00000000-0000-0000-0000-00000000ca01')) e),
  array['Room A'],
  'results from a room you have left are gone'
);

-- ------------------------------------------------------------
-- Milestones, celebrated once
-- ------------------------------------------------------------
create function pg_temp.milestones(p_user_id uuid)
returns json
language plpgsql
as $$
declare v json;
begin
  perform pg_temp.login(p_user_id);
  set local role authenticated;
  v := public.get_my_unseen_milestones();
  reset role;
  return v;
end;
$$;

insert into public.room_member_milestones (room_id, player_id, milestone_type, achieved_at, created_at)
values
  (pg_temp.setting('room_a'), (select id from public.players where username = 'alice'), 'CENTURY', now(), now()),
  (pg_temp.setting('room_a'), (select id from public.players where username = 'alice'), 'MOONSHOT', now() - interval '30 days', now() - interval '30 days');
select set_config('test.century', (select id::text from public.room_member_milestones where milestone_type = 'CENTURY'), true);

select is(
  (select array_agg(e->>'milestone_type') from json_array_elements(pg_temp.milestones('00000000-0000-0000-0000-00000000a11c')) e),
  array['CENTURY'],
  'a new milestone waits to be celebrated; an old one does not'
);
select is(json_array_length(pg_temp.milestones('00000000-0000-0000-0000-000000000b0b')), 0, 'only your own milestones');

-- Bob can't mark Alice's milestone as seen.
select pg_temp.login('00000000-0000-0000-0000-000000000b0b');
set local role authenticated;
select public.mark_milestones_seen(array[pg_temp.setting('century')]);
reset role;
select is(json_array_length(pg_temp.milestones('00000000-0000-0000-0000-00000000a11c')), 1, 'nobody else can mark yours seen');

select pg_temp.login('00000000-0000-0000-0000-00000000a11c');
set local role authenticated;
select public.mark_milestones_seen(array[pg_temp.setting('century')]);
reset role;
select is(json_array_length(pg_temp.milestones('00000000-0000-0000-0000-00000000a11c')), 0, 'a celebrated milestone is not shown again');

-- A replay shows celebrated milestones again, at most 31 days back, and only your own.
select pg_temp.login('00000000-0000-0000-0000-00000000a11c');
set local role authenticated;
select is(
  (select array_agg(e->>'milestone_type' order by e->>'milestone_type')
     from json_array_elements(public.get_my_unseen_milestones(now() - interval '60 days')) e),
  array['CENTURY', 'MOONSHOT'],
  'a replay shows celebrated milestones again, at most 31 days back'
);
reset role;
select pg_temp.login('00000000-0000-0000-0000-000000000b0b');
set local role authenticated;
select is(json_array_length(public.get_my_unseen_milestones(now() - interval '60 days')), 0, 'a replay only shows your own milestones');
reset role;

set local role anon;
select throws_ok($$ select public.get_my_unseen_milestones() $$, '42501', NULL, 'signed-out visitors cannot ask for milestones');
select throws_ok($$ select public.mark_milestones_seen(array[]::uuid[]) $$, '42501', NULL, 'or mark them seen');
reset role;
select is(
  has_column_privilege('authenticated', 'public.room_member_milestones', 'celebrated_at', 'SELECT'),
  false,
  'when a player saw a milestone stays private'
);
set local role anon;
select throws_ok($$ select public.get_my_recap_standings(array[]::uuid[]) $$, '42501', NULL, 'signed-out visitors cannot ask for standings');
select throws_ok($$ select public.get_my_results_recap() $$, '42501', NULL, 'signed-out visitors cannot call it');
reset role;

select * from finish();
rollback;
