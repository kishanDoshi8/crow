begin;

create extension if not exists pgtap with schema extensions;

select plan(11);

-- ------------------------------------------------------------
-- Fixtures: Alice runs a room with Bob in it. Dora plays elsewhere.
-- ------------------------------------------------------------
insert into auth.users (id, aud, role, email)
values
  ('00000000-0000-0000-0000-00000000a11c', 'authenticated', 'authenticated', 'alice@example.com'),
  ('00000000-0000-0000-0000-000000000b0b', 'authenticated', 'authenticated', 'bob@example.com'),
  ('00000000-0000-0000-0000-00000000d0d0', 'authenticated', 'authenticated', 'dora@example.com');

create function pg_temp.login(p_user_id uuid)
returns void
language sql
as $$
  select set_config('request.jwt.claim.sub', coalesce(p_user_id::text, ''), true);
  select set_config('request.jwt.claims', json_build_object('sub', p_user_id, 'role', 'authenticated')::text, true);
$$;

-- Asked as that user (from the JWT, as in the Realtime policies). Not run
-- as the authenticated role: policies call the helper by reference, but
-- naming it here would need usage on schema private, which that role
-- rightly lacks. The grant itself is checked below.
create function pg_temp.can_use(p_user_id uuid, p_topic text)
returns boolean
language plpgsql
as $$
begin
  perform pg_temp.login(p_user_id);
  return private.can_use_pick_channel(p_topic);
end;
$$;

select pg_temp.login('00000000-0000-0000-0000-00000000a11c');
set local role authenticated;
select public.register_player('alice');
select set_config('test.room_id', (public.create_room('Derby Day Crew')->>'id'), true);
reset role;
select set_config('test.room_code', (select room_code from public.rooms where id = current_setting('test.room_id')::uuid), true);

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

-- ------------------------------------------------------------
-- Members may use their room's pick channel; nobody else may.
-- ------------------------------------------------------------
select ok(
  pg_temp.can_use('00000000-0000-0000-0000-00000000a11c', 'picks:' || current_setting('test.room_id')),
  'The owner may use the room''s pick channel'
);

select ok(
  pg_temp.can_use('00000000-0000-0000-0000-000000000b0b', 'picks:' || current_setting('test.room_id')),
  'A member may use the room''s pick channel'
);

select ok(
  not pg_temp.can_use('00000000-0000-0000-0000-00000000d0d0', 'picks:' || current_setting('test.room_id')),
  'Someone from another room may not'
);

select ok(
  not pg_temp.can_use(null, 'picks:' || current_setting('test.room_id')),
  'A caller with no player may not'
);

select ok(
  pg_temp.can_use('00000000-0000-0000-0000-00000000a11c', 'picks:' || upper(current_setting('test.room_id'))),
  'An upper-case room id works too'
);

-- ------------------------------------------------------------
-- Other topics are refused without an error.
-- ------------------------------------------------------------
select ok(
  not pg_temp.can_use('00000000-0000-0000-0000-00000000a11c', 'room:' || current_setting('test.room_id')),
  'Another kind of channel is refused'
);

select ok(
  not pg_temp.can_use('00000000-0000-0000-0000-00000000a11c', 'picks:not-a-room'),
  'A malformed room id is refused, not an error'
);

select ok(
  not pg_temp.can_use('00000000-0000-0000-0000-00000000a11c', 'picks:00000000-0000-0000-0000-000000000000'),
  'An unknown room is refused'
);

select ok(
  not coalesce(pg_temp.can_use('00000000-0000-0000-0000-00000000a11c', null), true),
  'No topic is refused'
);

-- ------------------------------------------------------------
-- Grants and policies.
-- ------------------------------------------------------------
select ok(
  has_function_privilege('authenticated', 'private.can_use_pick_channel(text)', 'execute')
    and not has_function_privilege('anon', 'private.can_use_pick_channel(text)', 'execute'),
  'Signed-in users can run the check (the policies run as them); anon cannot'
);

-- realtime.messages only exists where the Realtime service has run.
select ok(
  to_regclass('realtime.messages') is null
    or (
      select count(*) = 2
      from pg_policies
      where schemaname = 'realtime'
        and tablename = 'messages'
        and policyname in ('pick_channel_read', 'pick_channel_send')
    ),
  'Where Realtime is set up, its messages have the pick channel policies'
);

select * from finish();
rollback;
