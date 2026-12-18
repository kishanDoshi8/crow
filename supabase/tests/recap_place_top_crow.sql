begin;

create extension if not exists pgtap with schema extensions;

select plan(18);

insert into auth.users (id, aud, role, email)
values
  ('00000000-0000-0000-0000-00000000a11c', 'authenticated', 'authenticated', 'alice@example.com'),
  ('00000000-0000-0000-0000-000000000b0b', 'authenticated', 'authenticated', 'bob@example.com'),
  ('00000000-0000-0000-0000-00000000ca01', 'authenticated', 'authenticated', 'carol@example.com'),
  ('00000000-0000-0000-0000-00000000d0d0', 'authenticated', 'authenticated', 'dave@example.com'),
  ('00000000-0000-0000-0000-00000000e1e1', 'authenticated', 'authenticated', 'erin@example.com');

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

-- Called as that player.
create function pg_temp.standings(p_user_id uuid, p_since timestamptz)
returns json
language plpgsql
as $$
declare v json;
begin
  perform pg_temp.login(p_user_id);
  set local role authenticated;
  v := public.get_my_recap_standings(array[pg_temp.setting('cup')], p_since);
  reset role;
  return v;
end;
$$;

create function pg_temp.top_crows(p_user_id uuid)
returns json
language plpgsql
as $$
declare v json;
begin
  perform pg_temp.login(p_user_id);
  set local role authenticated;
  v := public.get_my_top_crows();
  reset role;
  return v;
end;
$$;

create function pg_temp.missed(p_user_id uuid)
returns json
language plpgsql
as $$
declare v json;
begin
  perform pg_temp.login(p_user_id);
  set local role authenticated;
  v := public.get_my_missed_week(pg_temp.setting('cup'));
  reset role;
  return v;
end;
$$;

-- The week that just ended: the 7 days before this week's Monday.
select set_config('test.week_end', (to_date(private.current_week_key(), 'IYYY"-W"IW')::timestamp at time zone 'UTC')::text, true);

-- Alice runs Room A; Bob, then Carol, join. Dave plays elsewhere.
select pg_temp.login('00000000-0000-0000-0000-00000000a11c');
select public.register_player('alice');
select set_config('test.room', (public.create_room('Room A')->>'id'), true);
select set_config('test.code', (select room_code from public.rooms where id = pg_temp.setting('room')), true);
select pg_temp.login('00000000-0000-0000-0000-000000000b0b');
select public.register_player('bob');
select public.join_room(current_setting('test.code'));
select pg_temp.login('00000000-0000-0000-0000-00000000ca01');
select public.register_player('carol');
select public.join_room(current_setting('test.code'));
-- Erin joins and picks nothing.
select pg_temp.login('00000000-0000-0000-0000-00000000e1e1');
select public.register_player('erin');
select public.join_room(current_setting('test.code'));
select pg_temp.login('00000000-0000-0000-0000-00000000d0d0');
select public.register_player('dave');
select public.create_room('Room D');

select pg_temp.login('00000000-0000-0000-0000-00000000a11c');
select set_config('test.cup', (public.create_series(pg_temp.setting('room'), 'Cup', null, 0, 1000, 100, 1)->>'id'), true);
select set_config('test.g1', (public.create_prediction(pg_temp.setting('room'), 'Game 1', array['Home', 'Away'], now() + interval '1 day', pg_temp.setting('cup'))->>'prediction_id'), true);
select set_config('test.g2', (public.create_prediction(pg_temp.setting('room'), 'Game 2', array['Home', 'Away'], now() + interval '1 day', pg_temp.setting('cup'))->>'prediction_id'), true);
-- Game 1: Alice calls it. Game 2: Carol does.
select public.place_bet(pg_temp.setting('g1'), pg_temp.option_id('g1', 'Home'), 100);
select public.place_bet(pg_temp.setting('g2'), pg_temp.option_id('g2', 'Away'), 100);
select pg_temp.login('00000000-0000-0000-0000-000000000b0b');
select public.place_bet(pg_temp.setting('g1'), pg_temp.option_id('g1', 'Away'), 100);
select public.place_bet(pg_temp.setting('g2'), pg_temp.option_id('g2', 'Away'), 100);
select pg_temp.login('00000000-0000-0000-0000-00000000ca01');
select public.place_bet(pg_temp.setting('g1'), pg_temp.option_id('g1', 'Away'), 50);
select public.place_bet(pg_temp.setting('g2'), pg_temp.option_id('g2', 'Home'), 100);

update public.predictions set status = 'locked' where id in (pg_temp.setting('g1'), pg_temp.setting('g2'));
select pg_temp.login('00000000-0000-0000-0000-00000000a11c');
select public.resolve_prediction_v2(pg_temp.setting('g1'), pg_temp.setting('room'), 'win', pg_temp.option_id('g1', 'Home'));
drop table if exists _winner_gains;
select public.resolve_prediction_v2(pg_temp.setting('g2'), pg_temp.setting('room'), 'win', pg_temp.option_id('g2', 'Home'));
drop table if exists _winner_gains;
-- Both settled last week, Game 1 first.
update public.predictions set resolved_at = current_setting('test.week_end')::timestamptz - interval '3 days' where id = pg_temp.setting('g1');
update public.predictions set resolved_at = current_setting('test.week_end')::timestamptz - interval '2 days' where id = pg_temp.setting('g2');
-- Net now: Carol +150, Alice +50, Bob -200. Before Game 2: Alice +150,
-- Carol -50, Bob -100.

select is(
  (select array_agg(b.rank order by b.player_id) from private.series_standings_before(pg_temp.setting('cup'), now() + interval '1 second') b),
  (select array_agg(s.rank order by s.player_id) from private.series_standings(pg_temp.setting('cup')) s),
  'standings before now are the standings (the two rules stay in step)'
);
select is(
  (select jsonb_build_object('rank', (e->>'rank')::int, 'rank_before', (e->>'rank_before')::int)
   from json_array_elements(pg_temp.standings('00000000-0000-0000-0000-00000000ca01', current_setting('test.week_end')::timestamptz - interval '2 days')) e),
  '{"rank": 1, "rank_before": 2}'::jsonb,
  'Carol''s call moved her up to 1st'
);
select is(
  (select jsonb_build_object('rank', (e->>'rank')::int, 'rank_before', (e->>'rank_before')::int)
   from json_array_elements(pg_temp.standings('00000000-0000-0000-0000-00000000a11c', current_setting('test.week_end')::timestamptz - interval '2 days')) e),
  '{"rank": 2, "rank_before": 1}'::jsonb,
  'and Alice down to 2nd'
);
select is(
  (select e->'rank_before' from json_array_elements(pg_temp.standings('00000000-0000-0000-0000-00000000a11c', null)) e)::text,
  'null',
  'no place before without a start time'
);
select is(
  (select e->'rank_before' from json_array_elements(pg_temp.standings('00000000-0000-0000-0000-00000000ca01', current_setting('test.week_end')::timestamptz - interval '3 days')) e)::text,
  'null',
  'the series'' first result has no place to move from'
);
select is(
  json_array_length(pg_temp.standings('00000000-0000-0000-0000-00000000d0d0', now() - interval '30 days')),
  0,
  'nothing for a series in a room you''re not in'
);

-- Top crow waits for the Monday snapshot.
select is(json_array_length(pg_temp.top_crows('00000000-0000-0000-0000-000000000b0b')), 0, 'no top crow before the week''s snapshot');
select is(pg_temp.missed('00000000-0000-0000-0000-00000000e1e1')::text, null, 'no missed week before the week''s snapshot');
select private.snapshot_one_series(pg_temp.setting('cup'), private.current_week_key());

-- What Erin missed: both games, the longer shot first.
select is(
  (select jsonb_build_object('settled', (m->>'settled')::int, 'picked', (m->>'picked')::int, 'count', json_array_length(m->'questions'))
   from (select pg_temp.missed('00000000-0000-0000-0000-00000000e1e1') as m) x),
  '{"settled": 2, "picked": 0, "count": 2}'::jsonb,
  'a player who sat the week out sees what settled'
);
select is(
  (select jsonb_build_object('title', q->>'title', 'winning_label', q->>'winning_label', 'pickers', (q->>'pickers')::int,
      'called', (q->>'called')::int, 'multiple', (q->>'multiple')::numeric)
   from (select pg_temp.missed('00000000-0000-0000-0000-00000000e1e1')->'questions'->0 as q) x),
  '{"title": "Game 2", "winning_label": "Home", "pickers": 3, "called": 1, "multiple": 3.0}'::jsonb,
  'long shots first: Game 2 paid ×3 to its one caller'
);
select is(
  (select jsonb_build_object('picked', (m->>'picked')::int, 'count', json_array_length(m->'questions'))
   from (select pg_temp.missed('00000000-0000-0000-0000-000000000b0b') as m) x),
  '{"picked": 2, "count": 0}'::jsonb,
  'nothing missed by a player who picked every question'
);
select is(pg_temp.missed('00000000-0000-0000-0000-00000000d0d0')::text, null, 'nothing for a series in a room you''re not in');

select is(
  (select jsonb_build_object(
      'username', e->>'username', 'net', (e->>'net')::int, 'called', (e->>'called')::int, 'picks', (e->>'picks')::int,
      'is_me', (e->>'is_me')::boolean, 'my_place', (e->>'my_place')::int, 'my_net', (e->>'my_net')::int,
      'week_number', (e->>'week_number')::int)
   from json_array_elements(pg_temp.top_crows('00000000-0000-0000-0000-000000000b0b')) e),
  '{"username": "carol", "net": 150, "called": 1, "picks": 2, "is_me": false, "my_place": 3, "my_net": -200, "week_number": 1}'::jsonb,
  'the top crow is who gained the most last week, with your own place'
);
select is(
  (select (e->>'is_me')::boolean from json_array_elements(pg_temp.top_crows('00000000-0000-0000-0000-00000000ca01')) e),
  true,
  'and says when it''s you'
);
select is(json_array_length(pg_temp.top_crows('00000000-0000-0000-0000-00000000d0d0')), 0, 'only for series in your rooms');

-- This week's results wait for next Monday.
update public.predictions set resolved_at = now() where id in (pg_temp.setting('g1'), pg_temp.setting('g2'));
select is(json_array_length(pg_temp.top_crows('00000000-0000-0000-0000-000000000b0b')), 0, 'only last week''s results count');

set local role anon;
select throws_ok($$ select public.get_my_top_crows() $$, '42501', NULL, 'signed-out visitors cannot ask for the top crow');
select throws_ok($$ select public.get_my_missed_week(gen_random_uuid()) $$, '42501', NULL, 'signed-out visitors cannot ask for a missed week');
reset role;

select * from finish();
rollback;
