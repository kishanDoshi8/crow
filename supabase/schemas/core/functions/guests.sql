-- Guests: people playing without an account, through a Supabase anonymous
-- sign-in. They get the "authenticated" role like everyone else, so what they
-- can't do is enforced here and in the functions that call these:
--   * they're only ever players in a room: never owner, host or ref, so they
--     can't create rooms or run one (room_members trigger below);
--   * they join only rooms that allow guests, and fill at most half of a
--     room's places;
--   * they can't invite people.
-- Saving the account (linking Google or an email) keeps the same user, so
-- everything they played stays theirs.

-- Whether the caller is a guest (a Supabase anonymous sign-in). Read from
-- auth.users rather than the JWT: a guest who just saved their account still
-- carries an "anonymous" token until it refreshes, and shouldn't wait for it.
create or replace function private.is_guest()
returns boolean
language sql
stable
security definer
set search_path = public, private
as $$
  select coalesce((select u.is_anonymous from auth.users u where u.id = auth.uid()), false);
$$;

-- Whether a player is a guest, for checks about someone other than the caller.
create or replace function private.player_is_guest(p_player_id uuid)
returns boolean
language sql
stable
security definer
set search_path = public, private
as $$
  select coalesce((select p.is_guest from public.players p where p.id = p_player_id), false);
$$;

-- Raises unless a guest may join this room: the room allows guests (P0015)
-- and has a guest place left (P0017; guests fill at most half the room,
-- rounded up).
-- Players with an account always pass. Used by join_room (joining and asking
-- to join) and by private.add_room_member (every way into a room).
create or replace function private.check_guest_can_join(p_room_id uuid, p_player_id uuid)
returns void
language plpgsql
stable
security definer
set search_path = public, private
as $$
declare
  v_room public.rooms%rowtype;
begin
  if not private.player_is_guest(p_player_id) then
    return;
  end if;

  select * into v_room from public.rooms where id = p_room_id;

  if not found then
    raise exception 'Room not found' using errcode = 'P0002';
  end if;

  if not v_room.allow_guests then
    raise exception 'This room is for players with an account' using errcode = 'P0015';
  end if;

  if (
    select count(*)
    from public.room_members rm
    join public.players p on p.id = rm.player_id
    where rm.room_id = p_room_id
      and p.is_guest
      and rm.player_id <> p_player_id
  ) >= ceil(v_room.member_limit / 2.0) then
    raise exception 'This room has no places left for guests' using errcode = 'P0017';
  end if;
end;
$$;

-- Trigger: a guest's role in a room is always "member". Covers creating a
-- room (the creator is its owner), being made host or ref, and being handed
-- the room.
create or replace function private.room_members_guests_stay_players()
returns trigger
language plpgsql
security definer
set search_path = public, private
as $$
begin
  if new.role <> 'member' and private.player_is_guest(new.player_id) then
    raise exception 'Guests can''t own or run a room. Save the account first.' using errcode = 'P0016';
  end if;
  return new;
end;
$$;

-- The owner lets guests join, or not. Guests already in stay.
create or replace function public.set_room_allow_guests(p_room_id uuid, p_allow boolean)
returns json
language plpgsql
security definer
set search_path = public, private
as $$
declare
  v_player_id uuid := private.get_player_id_from_auth();
begin
  if v_player_id is null then
    raise exception 'Player profile not found. Please complete registration.' using errcode = 'P0004';
  end if;

  if not exists (
    select 1 from public.room_members
    where room_id = p_room_id and player_id = v_player_id and role = 'owner'
  ) then
    raise exception 'Only the room owner can change this' using errcode = 'P0012';
  end if;

  update public.rooms
  set allow_guests = coalesce(p_allow, true)
  where id = p_room_id;

  return json_build_object('room_id', p_room_id, 'allow_guests', coalesce(p_allow, true));
end;
$$;
