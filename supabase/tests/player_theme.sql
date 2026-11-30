begin;

create extension if not exists pgtap with schema extensions;

select plan(12);

-- Alice and Bob are players; Zed has an account but no player profile yet.
insert into auth.users (id, aud, role, email)
values
  ('00000000-0000-0000-0000-00000000a11c', 'authenticated', 'authenticated', 'alice@example.com'),
  ('00000000-0000-0000-0000-000000000b0b', 'authenticated', 'authenticated', 'bob@example.com'),
  ('00000000-0000-0000-0000-000000000ced', 'authenticated', 'authenticated', 'zed@example.com');

create function pg_temp.login(p_user uuid)
returns void
language sql
as $$
  select set_config('request.jwt.claim.sub', p_user::text, true);
  select set_config('request.jwt.claims', json_build_object('sub', p_user, 'role', 'authenticated')::text, true);
$$;

select pg_temp.login('00000000-0000-0000-0000-00000000a11c');
select public.register_player('alice');
select pg_temp.login('00000000-0000-0000-0000-000000000b0b');
select public.register_player('bob');

-- A new player starts on Classic.
select pg_temp.login('00000000-0000-0000-0000-00000000a11c');
select is(
  public.get_preferences(null)->>'theme',
  'classic',
  'new players start on the classic theme'
);

-- Saving a theme comes back from get_preferences.
select lives_ok(
  $$ select public.set_theme('harbour') $$,
  'a player can save a theme'
);
select is(
  public.get_preferences(null)->>'theme',
  'harbour',
  'get_preferences returns the saved theme'
);

-- It's the player's own setting: Bob is unaffected.
select pg_temp.login('00000000-0000-0000-0000-000000000b0b');
select is(
  public.get_preferences(null)->>'theme',
  'classic',
  'one player''s theme doesn''t change another''s'
);

-- Unknown or missing names are refused.
select throws_ok(
  $$ select public.set_theme('neon') $$,
  '22023',
  'Unknown theme',
  'an unknown theme is refused'
);
select throws_ok(
  $$ select public.set_theme(null) $$,
  '22023',
  'Unknown theme',
  'a missing theme is refused'
);

-- The table refuses unknown themes even without the RPC.
select throws_ok(
  $$ update public.player_preferences set theme = 'neon' $$,
  '23514',
  null,
  'the column only holds known themes'
);

-- As the API roles: visitors can't call it, players can, and players can't
-- write the table directly (only through set_theme).
reset role;
set local role anon;
select throws_ok(
  $$ select public.set_theme('harbour') $$,
  '42501',
  null,
  'signed-out visitors can''t call set_theme'
);
reset role;

select pg_temp.login('00000000-0000-0000-0000-00000000a11c');
set local role authenticated;
select lives_ok(
  $$ select public.set_theme('rookery') $$,
  'a signed-in player can call set_theme'
);
select throws_ok(
  $$ update public.player_preferences set theme = 'floodlight' $$,
  '42501',
  null,
  'players can''t update their preferences directly'
);
reset role;
select is(
  (select theme from public.player_preferences where player_id = (select id from public.players where username = 'alice')),
  'rookery',
  'the theme is what set_theme saved'
);

-- An account without a player profile can't save one.
select pg_temp.login('00000000-0000-0000-0000-000000000ced');
select throws_ok(
  $$ select public.set_theme('rookery') $$,
  'P0004',
  'Player profile not found',
  'a signed-in account without a player can''t save a theme'
);

select * from finish();
rollback;
