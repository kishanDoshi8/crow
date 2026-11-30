begin;

create extension if not exists pgtap with schema extensions;

select plan(34);

-- ------------------------------------------------------------
-- Fixtures: Alice and Bob have accounts. Gina, Gus and Gwen are guests
-- (Supabase anonymous sign-ins).
-- ------------------------------------------------------------
insert into private.notification_config (key, value)
values
  ('supabase_url', 'http://localhost:54321'),
  ('notification_function_secret', 'secret'),
  ('service_role_key', 'service-key'),
  ('app_url', 'https://crow.test')
on conflict (key) do update set value = excluded.value;

insert into auth.users (id, aud, role, email, is_anonymous)
values
  ('00000000-0000-0000-0000-00000000a11c', 'authenticated', 'authenticated', 'alice@example.com', false),
  ('00000000-0000-0000-0000-000000000b0b', 'authenticated', 'authenticated', 'bob@example.com', false),
  ('00000000-0000-0000-0000-00000000e1aa', 'authenticated', 'authenticated', null, true),
  ('00000000-0000-0000-0000-00000000e1bb', 'authenticated', 'authenticated', null, true),
  ('00000000-0000-0000-0000-00000000e1cc', 'authenticated', 'authenticated', null, true);

create function pg_temp.login(p_user_id uuid)
returns void
language sql
as $$
  select set_config('request.jwt.claim.sub', p_user_id::text, true);
  select set_config('request.jwt.claims', json_build_object('sub', p_user_id, 'role', 'authenticated', 'is_anonymous', false)::text, true);
$$;

-- A guest's JWT says is_anonymous.
create function pg_temp.login_guest(p_user_id uuid)
returns void
language sql
as $$
  select set_config('request.jwt.claim.sub', p_user_id::text, true);
  select set_config('request.jwt.claims', json_build_object('sub', p_user_id, 'role', 'authenticated', 'is_anonymous', true)::text, true);
$$;

create function pg_temp.setting(p_name text)
returns uuid
language sql
as $$ select current_setting('test.' || p_name)::uuid $$;

create function pg_temp.code(p_room text)
returns text
language sql
as $$ select current_setting('test.code_' || p_room) $$;

-- Alice: an open public room with a series, a private room, a room that
-- asks first, and a small room.
select pg_temp.login('00000000-0000-0000-0000-00000000a11c');
set local role authenticated;
select public.register_player('alice');
select set_config('test.public', (public.create_room('Derby Day Crew')->>'id'), true);
select set_config('test.private', (public.create_room('Office Crew')->>'id'), true);
select set_config('test.ask', (public.create_room('Ask First Club')->>'id'), true);
select set_config('test.small', (public.create_room('Tiny Table')->>'id'), true);
select set_config('test.club', (public.create_room('Supper Club')->>'id'), true);
select set_config('test.series', (public.create_series(pg_temp.setting('public'), 'Spring Cup')->>'id'), true);
select set_config(
  'test.question',
  (public.create_prediction(pg_temp.setting('public'), 'Who wins the derby?', array['Home', 'Away'], now() + interval '1 day', pg_temp.setting('series'))->>'prediction_id'),
  true
);
reset role;
update public.rooms set listed = true where id = pg_temp.setting('public');
update public.rooms set join_policy = 'request' where id = pg_temp.setting('ask');
update public.rooms set member_limit = 4 where id = pg_temp.setting('small');
select set_config('test.code_' || r, (select room_code from public.rooms where id = pg_temp.setting(r)), true)
from unnest(array['public', 'private', 'ask', 'small', 'club']) r;
select set_config('test.home_id', (select id::text from public.prediction_options where prediction_id = pg_temp.setting('question') and label = 'Home'), true);

select pg_temp.login('00000000-0000-0000-0000-000000000b0b');
set local role authenticated;
select public.register_player('bob');
select public.join_room(pg_temp.code('public'));
reset role;

-- ------------------------------------------------------------
-- 1. A guest picks a name, joins and plays
-- ------------------------------------------------------------
select pg_temp.login_guest('00000000-0000-0000-0000-00000000e1aa');
set local role authenticated;
select public.register_player('gina');
reset role;

select is(
  (select is_guest from public.players where username = 'gina'),
  true,
  'a guest who picks a name is marked a guest'
);
select is(
  (select is_guest from public.players where username = 'bob'),
  false,
  'a player with an account is not'
);

select pg_temp.login_guest('00000000-0000-0000-0000-00000000e1aa');
set local role authenticated;
select is(
  public.join_room(pg_temp.code('public'), 'explore')->>'membership',
  'member',
  'a guest joins a public room'
);
select is(
  public.join_room(pg_temp.code('private'))->>'membership',
  'member',
  'a guest joins a private room with its code (an invite link)'
);
select lives_ok(
  format($$ select public.place_bet(%L, %L, 100) $$, pg_temp.setting('question'), pg_temp.setting('home_id')),
  'a guest makes a pick'
);
select is(
  (public.get_player()->>'is_guest')::boolean,
  true,
  'get_player says they are a guest'
);

-- ------------------------------------------------------------
-- 2. What a guest can't do
-- ------------------------------------------------------------
select throws_ok(
  $$ select public.create_room('Guest room') $$,
  'P0016', null,
  'a guest can''t create a room'
);
select throws_ok(
  format($$ select public.invite_to_room(%L, %L) $$, pg_temp.setting('private'), (select id from public.players where username = 'bob')),
  'P0016', null,
  'a guest can''t invite people'
);
reset role;
select is(
  (select count(*)::int from public.rooms where name = 'Guest room'),
  0,
  'and no room is left behind'
);

select pg_temp.login('00000000-0000-0000-0000-00000000a11c');
set local role authenticated;
select throws_ok(
  format($$ select public.set_member_role(%L, %L, 'organizer') $$, pg_temp.setting('public'), (select id from public.players where username = 'gina')),
  'P0016', null,
  'a guest can''t be made a host'
);
select throws_ok(
  format($$ select public.set_member_role(%L, %L, 'resolver') $$, pg_temp.setting('public'), (select id from public.players where username = 'gina')),
  'P0016', null,
  'a guest can''t be made a ref'
);
select throws_ok(
  format($$ select public.transfer_ownership(%L, %L) $$, pg_temp.setting('public'), (select id from public.players where username = 'gina')),
  'P0016', null,
  'a guest can''t be handed a room'
);
select is(
  (select role from public.room_members where room_id = pg_temp.setting('public') and player_id = (select id from public.players where username = 'alice')),
  'owner',
  'the owner is still the owner'
);
select lives_ok(
  format($$ select public.set_member_role(%L, %L, 'organizer') $$, pg_temp.setting('public'), (select id from public.players where username = 'bob')),
  'a player with an account can still be made a host'
);

-- The standings mark guests.
select is(
  (
    select array_agg((e->>'username') || ':' || (e->>'is_guest') order by e->>'username')
    from json_array_elements(public.get_series_leaderboard(pg_temp.setting('public'), pg_temp.setting('series'), 'points')) e
  ),
  array['alice:false', 'bob:false', 'gina:true'],
  'the standings say who is a guest'
);
reset role;

-- ------------------------------------------------------------
-- 3. Rooms can say no to guests, and cap them
-- ------------------------------------------------------------
select pg_temp.login_guest('00000000-0000-0000-0000-00000000e1bb');
set local role authenticated;
select public.register_player('gus');
reset role;
select set_config('test.p_gus', (select id::text from public.players where username = 'gus'), true);
select pg_temp.login_guest('00000000-0000-0000-0000-00000000e1cc');
set local role authenticated;
select public.register_player('gwen');
reset role;

-- Gus asks to join the ask-first room while guests are welcome.
select pg_temp.login_guest('00000000-0000-0000-0000-00000000e1bb');
set local role authenticated;
select is(
  public.join_room(pg_temp.code('ask'))->>'membership',
  'requested',
  'a guest can ask to join a room that asks first'
);
reset role;

-- Bob tries to change the setting; Alice turns guests off for the ask-first and private rooms.
select pg_temp.login('00000000-0000-0000-0000-000000000b0b');
set local role authenticated;
select throws_ok(
  format($$ select public.set_room_allow_guests(%L, false) $$, pg_temp.setting('public')),
  'P0012', null,
  'only the owner can change whether guests can join'
);
reset role;

select pg_temp.login('00000000-0000-0000-0000-00000000a11c');
set local role authenticated;
select is(
  (public.set_room_allow_guests(pg_temp.setting('ask'), false)->>'allow_guests')::boolean,
  false,
  'the owner turns guests off'
);
select public.set_room_allow_guests(pg_temp.setting('private'), false);
select throws_ok(
  format($$ select public.invite_to_room(%L, %L) $$, pg_temp.setting('ask'), (select id from public.players where username = 'gina')),
  'P0015', null,
  'a guest isn''t invited to a room that doesn''t take guests'
);
-- Invited while guests were welcome, then the owner turns them off.
select public.invite_to_room(pg_temp.setting('club'), (select id from public.players where username = 'gina'));
select public.set_room_allow_guests(pg_temp.setting('club'), false);
select throws_ok(
  format($$ select public.decide_join_request(%L, %L, true) $$, pg_temp.setting('ask'), pg_temp.setting('p_gus')),
  'P0015', null,
  'a guest''s request can''t be accepted once guests are off'
);
reset role;

select pg_temp.login_guest('00000000-0000-0000-0000-00000000e1cc');
set local role authenticated;
select throws_ok(
  format($$ select public.join_room(%L) $$, pg_temp.code('private')),
  'P0015', null,
  'a guest can''t join a room that doesn''t allow guests'
);
select throws_ok(
  format($$ select public.join_room(%L) $$, pg_temp.code('ask')),
  'P0015', null,
  'or ask to join one'
);
reset role;
select pg_temp.login_guest('00000000-0000-0000-0000-00000000e1aa');
set local role authenticated;
select throws_ok(
  format($$ select public.respond_to_room_invite(%L, true) $$, pg_temp.setting('club')),
  'P0015', null,
  'nor can they accept an invite once guests are off'
);
reset role;
select is(
  (select count(*)::int from public.room_join_requests where room_id = pg_temp.setting('ask') and player_id = (select id from public.players where username = 'gwen')),
  0,
  'so no request is recorded'
);
select is(
  (select count(*)::int from public.room_members where room_id = pg_temp.setting('private') and player_id = (select id from public.players where username = 'gina')),
  1,
  'guests already in a room stay when guests are turned off'
);

-- The small room has 4 places: at most 2 guests.
select pg_temp.login_guest('00000000-0000-0000-0000-00000000e1aa');
set local role authenticated;
select public.join_room(pg_temp.code('small'));
reset role;
select pg_temp.login_guest('00000000-0000-0000-0000-00000000e1bb');
set local role authenticated;
select public.join_room(pg_temp.code('small'));
reset role;
select pg_temp.login_guest('00000000-0000-0000-0000-00000000e1cc');
set local role authenticated;
select throws_ok(
  format($$ select public.join_room(%L) $$, pg_temp.code('small')),
  'P0017', null,
  'guests fill at most half a room''s places'
);
reset role;
select pg_temp.login('00000000-0000-0000-0000-000000000b0b');
set local role authenticated;
select is(
  public.join_room(pg_temp.code('small'))->>'membership',
  'member',
  'players with an account can still take the other places'
);
reset role;

-- The public view says whether a guest can start playing.
set local role anon;
select is(
  (public.get_public_room(pg_temp.code('public'))->'room'->>'guests_welcome')::boolean,
  true,
  'a public room that allows guests welcomes them'
);
reset role;
update public.rooms set allow_guests = false where id = pg_temp.setting('public');
set local role anon;
select is(
  (public.get_public_room(pg_temp.code('public'))->'room'->>'guests_welcome')::boolean,
  false,
  'and says so when it doesn''t'
);
reset role;

-- Gus leaves the small room, which then stops taking guests: he can't come back.
select pg_temp.login_guest('00000000-0000-0000-0000-00000000e1bb');
set local role authenticated;
select public.leave_room(pg_temp.setting('small'));
reset role;
update public.rooms set allow_guests = false where id = pg_temp.setting('small');
select pg_temp.login_guest('00000000-0000-0000-0000-00000000e1bb');
set local role authenticated;
select throws_ok(
  format($$ select public.join_room(%L) $$, pg_temp.code('small')),
  'P0015', null,
  'a guest who left can''t rejoin a room that no longer takes guests'
);
reset role;

-- Bob deletes his account: his room goes to the next player with an
-- account, never to a guest who joined first.
select pg_temp.login('00000000-0000-0000-0000-000000000b0b');
set local role authenticated;
select set_config('test.bobs', (public.create_room('Bob''s Bar')->>'id'), true);
reset role;
select set_config('test.code_bobs', (select room_code from public.rooms where id = pg_temp.setting('bobs')), true);
select pg_temp.login_guest('00000000-0000-0000-0000-00000000e1bb');
set local role authenticated;
select public.join_room(pg_temp.code('bobs'));
reset role;
select pg_temp.login('00000000-0000-0000-0000-00000000a11c');
set local role authenticated;
select public.join_room(pg_temp.code('bobs'));
reset role;
select private.delete_account((select id from public.players where username = 'bob'));
select is(
  (select p.username from public.room_members rm join public.players p on p.id = rm.player_id
   where rm.room_id = pg_temp.setting('bobs') and rm.role = 'owner'),
  'alice',
  'deleting an owner''s account skips guests when handing the room on'
);

-- ------------------------------------------------------------
-- 4. Saving the account keeps everything
-- ------------------------------------------------------------
-- Gina links Google: same user, no longer anonymous.
update auth.users set is_anonymous = false, email = 'gina@example.com' where id = '00000000-0000-0000-0000-00000000e1aa';
select pg_temp.login('00000000-0000-0000-0000-00000000e1aa');
set local role authenticated;
select is(
  (public.get_player()->>'is_guest')::boolean,
  false,
  'once the account is saved, the player is no longer a guest'
);
select is(
  (select count(*)::int from public.bets where player_id = (select id from public.players where username = 'gina')),
  1,
  'and their pick is still theirs'
);
reset role;

select pg_temp.login('00000000-0000-0000-0000-00000000a11c');
set local role authenticated;
select lives_ok(
  format($$ select public.set_member_role(%L, %L, 'organizer') $$, pg_temp.setting('public'), (select id from public.players where username = 'gina')),
  'and they can now be made a host'
);
reset role;

select * from finish();
rollback;
