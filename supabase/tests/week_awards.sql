begin;

create extension if not exists pgtap with schema extensions;

select plan(9);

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
create function pg_temp.awards(p_user_id uuid)
returns json
language plpgsql
as $$
declare v json;
begin
  perform pg_temp.login(p_user_id);
  set local role authenticated;
  v := public.get_series_week_awards(pg_temp.setting('cup'));
  reset role;
  return v;
end;
$$;

-- The week that just ended: the 7 days before this week's Monday.
select set_config('test.week_end', (to_date(private.current_week_key(), 'IYYY"-W"IW')::timestamp at time zone 'UTC')::text, true);

-- Alice runs the room; Bob, Carol and Erin join (Erin picks nothing).
-- Dave plays elsewhere.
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
select set_config('test.g3', (public.create_prediction(pg_temp.setting('room'), 'Game 3', array['Home', 'Away'], now() + interval '1 day', pg_temp.setting('cup'))->>'prediction_id'), true);
select set_config('test.g4', (public.create_prediction(pg_temp.setting('room'), 'Game 4', array['Home', 'Away'], now() + interval '1 day', pg_temp.setting('cup'))->>'prediction_id'), true);

-- Alice calls all four, Game 1 alone at ×3. Bob calls 2–4 and picks first
-- every time. Carol is alone in Games 2, 3 and 4 (a question everyone
-- called is refunded, so each game has someone on the other side).
--          g1    g2    g3    g4     (results: Home, Away, Home, Home)
-- alice    Home  Away  Home  Home
-- bob      Away  Away  Home  Home
-- carol    Away  Home  Away  Away
select public.place_bet(pg_temp.setting('g1'), pg_temp.option_id('g1', 'Home'), 100);
select public.place_bet(pg_temp.setting('g2'), pg_temp.option_id('g2', 'Away'), 100);
select public.place_bet(pg_temp.setting('g3'), pg_temp.option_id('g3', 'Home'), 100);
select public.place_bet(pg_temp.setting('g4'), pg_temp.option_id('g4', 'Home'), 100);
select pg_temp.login('00000000-0000-0000-0000-000000000b0b');
select public.place_bet(pg_temp.setting('g1'), pg_temp.option_id('g1', 'Away'), 100);
select public.place_bet(pg_temp.setting('g2'), pg_temp.option_id('g2', 'Away'), 100);
select public.place_bet(pg_temp.setting('g3'), pg_temp.option_id('g3', 'Home'), 100);
select public.place_bet(pg_temp.setting('g4'), pg_temp.option_id('g4', 'Home'), 100);
select pg_temp.login('00000000-0000-0000-0000-00000000ca01');
select public.place_bet(pg_temp.setting('g1'), pg_temp.option_id('g1', 'Away'), 100);
select public.place_bet(pg_temp.setting('g2'), pg_temp.option_id('g2', 'Home'), 100);
select public.place_bet(pg_temp.setting('g3'), pg_temp.option_id('g3', 'Away'), 100);
select public.place_bet(pg_temp.setting('g4'), pg_temp.option_id('g4', 'Away'), 100);

-- Pick order: Bob, then Alice, then Carol on every game.
update public.bets b set placed_at = now() - case pl.username when 'bob' then interval '3 hours' when 'alice' then interval '2 hours' else interval '1 hour' end
from public.players pl
where pl.id = b.player_id
  and b.prediction_id in (pg_temp.setting('g1'), pg_temp.setting('g2'), pg_temp.setting('g3'), pg_temp.setting('g4'));

update public.predictions set status = 'locked'
where id in (pg_temp.setting('g1'), pg_temp.setting('g2'), pg_temp.setting('g3'), pg_temp.setting('g4'));
select pg_temp.login('00000000-0000-0000-0000-00000000a11c');
select public.resolve_prediction_v2(pg_temp.setting('g1'), pg_temp.setting('room'), 'win', pg_temp.option_id('g1', 'Home'));
drop table if exists _winner_gains;
select public.resolve_prediction_v2(pg_temp.setting('g2'), pg_temp.setting('room'), 'win', pg_temp.option_id('g2', 'Away'));
drop table if exists _winner_gains;
select public.resolve_prediction_v2(pg_temp.setting('g3'), pg_temp.setting('room'), 'win', pg_temp.option_id('g3', 'Home'));
drop table if exists _winner_gains;
select public.resolve_prediction_v2(pg_temp.setting('g4'), pg_temp.setting('room'), 'win', pg_temp.option_id('g4', 'Home'));
drop table if exists _winner_gains;
-- All settled last week.
update public.predictions set resolved_at = current_setting('test.week_end')::timestamptz - interval '2 days'
where id in (pg_temp.setting('g1'), pg_temp.setting('g2'), pg_temp.setting('g3'), pg_temp.setting('g4'));

-- Two more games that week are only locked: Alice alone on both. If they
-- counted she'd take lone wolf from Carol, so the winners below also show
-- that only questions with a result count.
select pg_temp.login('00000000-0000-0000-0000-00000000a11c');
select set_config('test.g5', (public.create_prediction(pg_temp.setting('room'), 'Game 5', array['Home', 'Away'], now() + interval '1 day', pg_temp.setting('cup'))->>'prediction_id'), true);
select set_config('test.g6', (public.create_prediction(pg_temp.setting('room'), 'Game 6', array['Home', 'Away'], now() + interval '1 day', pg_temp.setting('cup'))->>'prediction_id'), true);
select public.place_bet(pg_temp.setting('g5'), pg_temp.option_id('g5', 'Away'), 50);
select public.place_bet(pg_temp.setting('g6'), pg_temp.option_id('g6', 'Away'), 50);
select pg_temp.login('00000000-0000-0000-0000-000000000b0b');
select public.place_bet(pg_temp.setting('g5'), pg_temp.option_id('g5', 'Home'), 50);
select public.place_bet(pg_temp.setting('g6'), pg_temp.option_id('g6', 'Home'), 50);
select pg_temp.login('00000000-0000-0000-0000-00000000ca01');
select public.place_bet(pg_temp.setting('g5'), pg_temp.option_id('g5', 'Home'), 50);
select public.place_bet(pg_temp.setting('g6'), pg_temp.option_id('g6', 'Home'), 50);
update public.predictions
set status = 'locked', resolved_at = current_setting('test.week_end')::timestamptz - interval '1 day'
where id in (pg_temp.setting('g5'), pg_temp.setting('g6'));

-- ------------------------------------------------------------
-- Tests
-- ------------------------------------------------------------
select is(pg_temp.awards('00000000-0000-0000-0000-000000000b0b')::text, null, 'no awards before the week''s snapshot');

select private.snapshot_one_series(pg_temp.setting('cup'), private.current_week_key());

select is(
  (select array_agg(e->>'award') from json_array_elements(pg_temp.awards('00000000-0000-0000-0000-000000000b0b')->'awards') e),
  array['sharpshooter', 'big_call', 'lone_wolf', 'early_bird'],
  'every award with someone over its bar, in a fixed order'
);
select is(
  (select array_agg(e->>'username') from json_array_elements(pg_temp.awards('00000000-0000-0000-0000-000000000b0b')->'awards') e),
  array['alice', 'alice', 'carol', 'bob'],
  'to who earned them, from questions with a result only'
);
select is(
  (pg_temp.awards('00000000-0000-0000-0000-000000000b0b')->'awards'->0->'detail')::jsonb,
  '{"called": 4, "picks": 4}'::jsonb,
  'sharpshooter: the best share called'
);
select is(
  (pg_temp.awards('00000000-0000-0000-0000-000000000b0b')->'awards'->1->'detail')::jsonb,
  '{"multiple": 3.0, "title": "Game 1", "label": "Home"}'::jsonb,
  'biggest call: the multiple and the question'
);
select is(
  (select array_agg((e->>'is_me')::boolean) from json_array_elements(pg_temp.awards('00000000-0000-0000-0000-00000000ca01')->'awards') e),
  array[false, false, true, false],
  'and says which are yours'
);
select is(
  json_array_length(pg_temp.awards('00000000-0000-0000-0000-00000000e1e1')->'awards'),
  4,
  'a member who picked nothing still sees the room''s awards'
);
select throws_ok(
  $$ select pg_temp.awards('00000000-0000-0000-0000-00000000d0d0') $$,
  'P0002', NULL,
  'not for a series in a room you''re not in'
);

reset role;
set local role anon;
select throws_ok(
  format($$ select public.get_series_week_awards(%L::uuid) $$, current_setting('test.cup')),
  '42501', NULL,
  'signed-out visitors cannot ask'
);
reset role;

select * from finish();
rollback;
