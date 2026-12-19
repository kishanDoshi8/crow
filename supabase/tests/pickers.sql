begin;

create extension if not exists pgtap with schema extensions;

select plan(14);

-- ------------------------------------------------------------
-- Fixtures: Alice runs a room with Bob in it and one open question, plus a
-- scheduled one. Bob picks first, then Alice. Dora plays elsewhere.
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
  ('00000000-0000-0000-0000-00000000d0d0', 'authenticated', 'authenticated', 'dora@example.com'),
  ('00000000-0000-0000-0000-00000000e0e0', 'authenticated', 'authenticated', 'eve@example.com');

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

-- Called as that player.
create function pg_temp.pickers(p_user_id uuid, p_ids uuid[])
returns json
language plpgsql
as $$
declare v json;
begin
  perform pg_temp.login(p_user_id);
  set local role authenticated;
  v := public.get_pickers(p_ids);
  reset role;
  return v;
end;
$$;

select pg_temp.login('00000000-0000-0000-0000-00000000a11c');
set local role authenticated;
select public.register_player('alice');
select set_config('test.room_id', (public.create_room('Derby Day Crew')->>'id'), true);
reset role;
select set_config('test.room_code', (select room_code from public.rooms where id = pg_temp.setting('room_id')), true);

select pg_temp.login('00000000-0000-0000-0000-000000000b0b');
set local role authenticated;
select public.register_player('bob');
select public.join_room(current_setting('test.room_code'));
reset role;

select pg_temp.login('00000000-0000-0000-0000-00000000d0d0');
set local role authenticated;
select public.register_player('dora');
select public.create_room('Elsewhere');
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
  'test.scheduled_id',
  (public.create_prediction(pg_temp.setting('room_id'), 'Who scores first?', array['Saka', 'Son'], now() + interval '3 days', pg_temp.setting('series_id'), now() + interval '1 day')->>'prediction_id'),
  true
);
reset role;

select set_config('test.home_id', (select id::text from public.prediction_options where prediction_id = pg_temp.setting('open_id') and label = 'Home'), true);
select set_config('test.away_id', (select id::text from public.prediction_options where prediction_id = pg_temp.setting('open_id') and label = 'Away'), true);

select pg_temp.login('00000000-0000-0000-0000-000000000b0b');
set local role authenticated;
select public.place_bet(pg_temp.setting('open_id'), pg_temp.setting('home_id'), 100);
reset role;
select pg_temp.login('00000000-0000-0000-0000-00000000a11c');
set local role authenticated;
select public.place_bet(pg_temp.setting('open_id'), pg_temp.setting('away_id'), 50);
reset role;
-- Bob picked first.
update public.bets set placed_at = now() - interval '1 hour'
where prediction_id = pg_temp.setting('open_id') and player_id = (select id from public.players where username = 'bob');

-- ------------------------------------------------------------
-- Tests
-- ------------------------------------------------------------
select is(
  (select json_agg((e->>'player_id')::uuid)::text from json_array_elements(pg_temp.pickers('00000000-0000-0000-0000-000000000b0b', array[pg_temp.setting('open_id')])) e),
  (select json_build_array(
     (select id from public.players where username = 'bob'),
     (select id from public.players where username = 'alice'))::text),
  'a member sees who''s in on an open question, in pick order'
);

select is(
  (select array_agg(distinct k order by k) from json_array_elements(pg_temp.pickers('00000000-0000-0000-0000-000000000b0b', array[pg_temp.setting('open_id')])) e, json_object_keys(e) k),
  array['player_id', 'prediction_id'],
  'only who, never the option or points'
);

select is(
  json_array_length(pg_temp.pickers('00000000-0000-0000-0000-00000000a11c', array[]::uuid[])),
  0,
  'nothing asked, nothing back'
);

select throws_ok(
  format($$ select pg_temp.pickers('00000000-0000-0000-0000-00000000d0d0', array[%L::uuid]) $$, pg_temp.setting('open_id')),
  'P0002', NULL,
  'not for a room you''re not in'
);

select throws_ok(
  format($$ select pg_temp.pickers('00000000-0000-0000-0000-000000000b0b', array[%L::uuid]) $$, pg_temp.setting('scheduled_id')),
  'P0002', NULL,
  'not for a scheduled question a player can''t see yet'
);

select is(
  json_array_length(pg_temp.pickers('00000000-0000-0000-0000-00000000a11c', array[pg_temp.setting('scheduled_id')])),
  0,
  'the host can ask about a scheduled one (nobody can pick it yet)'
);

select throws_ok(
  format($$ select pg_temp.pickers('00000000-0000-0000-0000-000000000b0b', array[%L::uuid, %L::uuid]) $$, pg_temp.setting('open_id'), pg_temp.setting('scheduled_id')),
  'P0002', NULL,
  'one hidden question refuses the whole call'
);

select throws_ok(
  $$ select pg_temp.pickers('00000000-0000-0000-0000-00000000e0e0', array[]::uuid[]) $$,
  'P0001', NULL,
  'signed in but not registered: refused'
);

select throws_ok(
  $$ select pg_temp.pickers('00000000-0000-0000-0000-000000000b0b', array(select gen_random_uuid() from generate_series(1, 51))) $$,
  '22023', NULL,
  'no more than 50 questions at once'
);

select pg_temp.login('00000000-0000-0000-0000-00000000a11c');
set local role authenticated;
select is(
  (public.get_room_manage_queue(pg_temp.setting('room_id'))->'open'->0->>'total_pool')::int,
  0,
  'hosts get no points total on an open question either'
);
reset role;

select pg_temp.login('00000000-0000-0000-0000-000000000b0b');
set local role authenticated;
select is(
  (public.get_pick_counts(array[pg_temp.setting('open_id')])->>'pool')::int,
  0,
  'no points total while picks are open (names are visible, so it would give points away)'
);
select is(
  (public.get_pick_counts(array[pg_temp.setting('open_id')])->>'picks')::int,
  2,
  'the pick count still shows while picks are open'
);
reset role;

update public.predictions set status = 'locked', deadline = now() - interval '1 minute' where id = pg_temp.setting('open_id');
select pg_temp.login('00000000-0000-0000-0000-000000000b0b');
set local role authenticated;
select is(
  (public.get_pick_counts(array[pg_temp.setting('open_id')])->>'pool')::int,
  150,
  'the points total comes back once picks close'
);

reset role;
set local role anon;
select throws_ok($$ select public.get_pickers(array[]::uuid[]) $$, '42501', NULL, 'signed-out visitors cannot ask who''s in');
reset role;

select * from finish();
rollback;
