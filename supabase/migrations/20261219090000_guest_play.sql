-- ============================================================
-- Migration: guest_play
-- Description: Lets people play as guests, without an account, through
-- Supabase anonymous sign-ins. Guests are marked on players.is_guest when
-- they pick a name; get_player clears it once they save their account.
-- A trigger keeps guests as plain players in every room (never owner, host
-- or ref, so they can't create or run rooms), and account deletion no longer
-- hands a room to a guest. Every way into a room checks the new
-- rooms.allow_guests switch (owner only, default on) and caps guests at half
-- the room's places. Guests can't invite people, and aren't invited where
-- they couldn't join. The standings mark guests, get_room_by_code and
-- get_public_room say whether guests can join, and two product events count
-- guests starting and saving their account.
-- Apply before turning on anonymous sign-ins in the dashboard.
-- ============================================================

alter table public.rooms add column if not exists allow_guests boolean not null default true;
alter table public.players add column if not exists is_guest boolean not null default false;

-- Anyone who already plays through an anonymous sign-in is a guest.
update public.players p
set is_guest = true
from auth.users u
where u.id = p.user_id
  and u.is_anonymous
  and not p.is_guest;

grant select (id, username, points_balance, points_in_escrow, total_won, current_streak, longest_streak, last_claim_at, created_at, is_guest) on public.players to authenticated;
grant select (allow_guests) on public.rooms to authenticated;

alter table public.app_events drop constraint if exists app_events_name_check;
alter table public.app_events add constraint app_events_name_check check (name in (
  'landing_view', 'landing_start_room', 'landing_join', 'landing_demo_pick',
  'landing_video_sound', 'account_created', 'guest_created', 'guest_saved'
));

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

-- Guests are only ever players in a room (see private.room_members_guests_stay_players).
drop trigger if exists room_members_guests_stay_players on public.room_members;
create trigger room_members_guests_stay_players
  before insert or update of role on public.room_members
  for each row execute function private.room_members_guests_stay_players();

-- Adds a player to a room: a former member who left comes back with their
-- stats, a new one is inserted; either way they get a wallet in each active
-- series and a "joined" post. Used by join_room and by accepting a join
-- request. The caller has checked the room's policy and its member limit;
-- whether a guest may join is checked here, for every way in.
create or replace function private.add_room_member(
  p_room_id uuid,
  p_player_id uuid,
  p_via text default null
)
returns public.room_members
language plpgsql
set search_path = public, private
as $$
declare
  v_member public.room_members%rowtype;
  v_username text;
begin
  perform private.check_guest_can_join(p_room_id, p_player_id);

  if exists (
    select 1 from public.room_former_members f
    where f.room_id = p_room_id and f.player_id = p_player_id and f.status = 'left'
  ) then
    perform private.restore_room_member(p_room_id, p_player_id);
  end if;

  insert into public.room_members (room_id, player_id, joined_via)
  values (p_room_id, p_player_id, p_via)
  on conflict (room_id, player_id) do nothing
  returning * into v_member;

  if not found then
    -- Already in (or just restored): nothing new to announce.
    select * into v_member
    from public.room_members
    where room_id = p_room_id and player_id = p_player_id;
  else
    select username into v_username from public.players where id = p_player_id;
    perform private.create_room_activity(
      p_room_id := p_room_id,
      p_activity_type := 'room_joined',
      p_activity_tier := 2,
      p_metadata := jsonb_build_object(
        'member', jsonb_build_object('id', p_player_id, 'username', v_username)
      ),
      p_created_by_player_id := p_player_id,
      p_dedupe_key := 'room_joined:' || p_room_id::text || ':' || p_player_id::text
    );
  end if;

  -- Series that started while they were away (or before they came) need a wallet.
  perform private.ensure_series_wallet(s.id, p_player_id)
  from public.series s
  where s.room_id = p_room_id
    and s.status = 'active';

  return v_member;
end;
$$;

-- Joins a room by its code, and pushes the room's owners and organizers.
-- A room whose join policy is "request" records a join request instead
-- (membership: 'requested'), for its owners and organizers to decide. A
-- full room can't be joined; someone the owner removed can't come back until
-- let back in.
create or replace function public.join_room(
  p_room_code text,
  p_ref text default null
)
returns json
language plpgsql
security definer
set search_path = public, private
as $$
declare
  v_player_id uuid;
  v_player    public.players%rowtype;
  v_room      public.rooms%rowtype;
  v_member    public.room_members%rowtype;
  v_request   public.room_join_requests%rowtype;
  v_ref       text;
  v_membership text := 'member';
begin
  -- Which shared link brought them in, e.g. "brag-card"; anything else is dropped.
  v_ref := lower(trim(p_ref));
  if v_ref !~ '^[a-z][a-z-]{0,31}$' then
    v_ref := null;
  end if;

  v_player_id := private.get_player_id_from_auth();

  if v_player_id is null then
    raise exception 'Player profile not found. Please complete registration.' using errcode = 'P0004';
  end if;

  select * into v_player from public.players where id = v_player_id;

  -- Locked, so two people can't both take the last place.
  select * into v_room
  from public.rooms
  where room_code = upper(trim(p_room_code))
    and status = 'active'
  for update;

  if not found then
    raise exception 'Room not found or closed' using errcode = 'P0002';
  end if;

  select * into v_member
  from public.room_members
  where room_id = v_room.id and player_id = v_player_id;

  if not found then
    if exists (
      select 1 from public.room_former_members f
      where f.room_id = v_room.id and f.player_id = v_player_id
        and f.status in ('removed', 'deleted')
    ) then
      raise exception 'You were removed from this room. Ask the owner to let you back in.' using errcode = 'P0012';
    end if;

    if private.room_is_full(v_room.id) then
      raise exception 'This room is full' using errcode = 'P0014';
    end if;

    -- Guests ask or join only where guests are welcome.
    perform private.check_guest_can_join(v_room.id, v_player_id);

    if v_room.join_policy = 'request' then
      select * into v_request
      from public.room_join_requests
      where room_id = v_room.id and player_id = v_player_id
      for update;

      if found and v_request.status = 'declined' and v_request.decided_at > now() - interval '7 days' then
        raise exception 'Your request was declined. You can ask again after %.',
          to_char(v_request.decided_at + interval '7 days', 'Mon FMDD')
          using errcode = 'P0013';
      end if;

      if not found or v_request.status <> 'pending' then
        insert into public.room_join_requests (room_id, player_id, status, via, created_at, decided_at, decided_by)
        values (v_room.id, v_player_id, 'pending', v_ref, now(), null, null)
        on conflict (room_id, player_id) do update
          set status = 'pending', via = excluded.via, created_at = now(), decided_at = null, decided_by = null;

        perform private.fire_push_notification(
          'join_request',
          null,
          v_room.id,
          '🙋 Join request',
          v_player.username || ' wants to join ' || v_room.name,
          '/rooms/' || v_room.room_code || '/members',
          jsonb_build_object('roles', jsonb_build_array('owner', 'organizer'))
        );
      end if;

      v_membership := 'requested';
    else
      v_member := private.add_room_member(v_room.id, v_player_id, v_ref);

      -- Owners and organizers hear about it, as they do about a request.
      perform private.fire_push_notification(
        'member_joined',
        null,
        v_room.id,
        '👋 New player',
        v_player.username || ' joined ' || v_room.name,
        '/rooms/' || v_room.room_code || '/members',
        jsonb_build_object('roles', jsonb_build_array('owner', 'organizer'))
      );
    end if;
  end if;

  return json_build_object(
    'id',           v_room.id,
    'code',         v_room.room_code,
    'name',         v_room.name,
    'status',       v_room.status,
    'player_id',    v_player_id,
    'username',     v_player.username,
    'membership',   v_membership,
    'is_organizer', v_member.is_organizer,
    'role',         v_member.role,
    'created_at',   v_room.created_at
  );
end;
$$;

create or replace function public.register_player(
  p_username text
)
returns json
language plpgsql
security definer
set search_path = public, private
as $$
declare
  v_player public.players%rowtype;
  v_uid    uuid;
begin
  v_uid := auth.uid();

  if v_uid is null then
    raise exception 'Not authenticated' using errcode = 'P0004';
  end if;

  if length(trim(p_username)) < 2 then
    raise exception 'Username must be at least 2 characters' using errcode = 'P0001';
  end if;

  -- Return existing profile if already registered
  select * into v_player
  from public.players
  where user_id = v_uid;

  if found then
    return json_build_object(
      'player_id', v_player.id,
      'username',  v_player.username
    );
  end if;

  -- Check username not already taken globally
  if exists (
    select 1 from public.players
    where lower(username) = lower(trim(p_username))
  ) then
    raise exception 'Username is already taken' using errcode = 'P0003';
  end if;

  -- A guest (anonymous sign-in) is marked, so rooms can tell and limit them.
  insert into public.players (username, user_id, player_token, is_guest)
  values (trim(p_username), v_uid, private.generate_token(), private.is_guest())
  returning * into v_player;

  return json_build_object(
    'player_id', v_player.id,
    'username',  v_player.username
  );
end;
$$;

-- The signed-in player. A guest who has since saved their account (linked
-- Google or an email, so they're no longer anonymous) stops being marked
-- a guest here, the next time the app loads them.
create or replace function public.get_player()
returns json
language plpgsql
security definer
set search_path = public, private
as $$
declare
  v_player public.players%rowtype;
begin
  select * into v_player
  from public.players
  where user_id = auth.uid();

  if not found then
    raise exception 'Player profile not found' using errcode = 'P0001';
  end if;

  if v_player.is_guest and not private.is_guest() then
    update public.players set is_guest = false where id = v_player.id
    returning * into v_player;
  end if;

  return json_build_object(
    'id',                   v_player.id,
    'username',             v_player.username,
    'points_in_escrow',     v_player.points_in_escrow,
    'points_balance',       v_player.points_balance,
    'total_won',            v_player.total_won,
    'current_streak',       v_player.current_streak,
    'longest_streak',       v_player.longest_streak,
    'last_claim_at',        v_player.last_claim_at,
    'last_visited_room_id', v_player.last_visited_room_id,
    'is_guest',             v_player.is_guest
  );
end;
$$;

-- Invites a player you share a room with to another of your rooms, and
-- pushes them. Asking again while an invite is waiting does nothing.
create or replace function public.invite_to_room(p_room_id uuid, p_player_id uuid)
returns json
language plpgsql
security definer
set search_path = public, private
as $$
declare
  v_caller_id uuid;
  v_caller_name text;
  v_room public.rooms%rowtype;
  v_invite public.room_invites%rowtype;
begin
  v_caller_id := private.get_player_id_from_auth();

  if v_caller_id is null then
    raise exception 'Not authenticated' using errcode = 'P0004';
  end if;

  if private.is_guest() then
    raise exception 'Save your account to invite people' using errcode = 'P0016';
  end if;

  if p_player_id is null
    or p_player_id = v_caller_id
    or not exists (select 1 from public.players where id = p_player_id)
    or not private.shares_room_with(p_player_id)
  then
    raise exception 'Player not found' using errcode = 'P0001';
  end if;

  select * into v_room from public.rooms where id = p_room_id and status = 'active';

  if not found or not exists (
    select 1 from public.room_members
    where room_id = p_room_id and player_id = v_caller_id
  ) then
    raise exception 'You are not a member of this room' using errcode = 'P0011';
  end if;

  if exists (
    select 1 from public.room_members
    where room_id = p_room_id and player_id = p_player_id
  ) then
    raise exception 'They are already in this room' using errcode = 'P0001';
  end if;

  -- A guest can only be invited where they could join.
  perform private.check_guest_can_join(p_room_id, p_player_id);

  if exists (
    select 1 from public.room_former_members f
    where f.room_id = p_room_id and f.player_id = p_player_id
      and f.status in ('removed', 'deleted')
  ) then
    raise exception 'They were removed from this room' using errcode = 'P0012';
  end if;

  if private.room_is_full(p_room_id) then
    raise exception 'This room is full' using errcode = 'P0014';
  end if;

  select * into v_invite
  from public.room_invites
  where room_id = p_room_id and player_id = p_player_id
  for update;

  if found and v_invite.status = 'pending' then
    return json_build_object('status', 'invited', 'room_id', p_room_id, 'player_id', p_player_id);
  end if;

  if found and v_invite.status = 'declined' and v_invite.decided_at > now() - interval '7 days' then
    raise exception 'They said no to this room recently' using errcode = 'P0013';
  end if;

  insert into public.room_invites (room_id, player_id, invited_by, status, created_at, decided_at)
  values (p_room_id, p_player_id, v_caller_id, 'pending', now(), null)
  on conflict (room_id, player_id) do update
    set invited_by = excluded.invited_by, status = 'pending',
      created_at = now(), decided_at = null;

  select username into v_caller_name from public.players where id = v_caller_id;

  -- To them alone: they aren't in the room yet, so it isn't a room push.
  perform private.fire_push_notification(
    'room_invite',
    null,
    null,
    '📨 Room invite',
    v_caller_name || ' invited you to ' || v_room.name,
    '/?tab=rooms',
    jsonb_build_object('target_player_id', p_player_id)
  );

  return json_build_object('status', 'invited', 'room_id', p_room_id, 'player_id', p_player_id);
end;
$$;

-- Admin only (run in the SQL editor; no client can call it). Deletes the
-- login and personal data but keeps the game fair for everyone else: bets,
-- wallets and results stay under an anonymous "Ghost crow" name, open bets
-- are refunded, and rooms they owned pass to the next most senior member.
create or replace function private.delete_account(
  p_player_id uuid
)
returns json
language plpgsql
security definer
set search_path = public, private
as $$
declare
  v_player public.players%rowtype;
  v_membership record;
  v_successor uuid;
  v_ghost text;
  v_rooms integer := 0;
begin
  select * into v_player
  from public.players
  where id = p_player_id
  for update;

  if not found then
    raise exception 'Player not found' using errcode = 'P0002';
  end if;

  for v_membership in
    select rm.room_id, rm.role
    from public.room_members rm
    where rm.player_id = p_player_id
  loop
    if v_membership.role = 'owner' then
      select rm.player_id into v_successor
      from public.room_members rm
      where rm.room_id = v_membership.room_id
        and rm.player_id <> p_player_id
        -- Guests can't own a room; with only guests left, it closes.
        and not private.player_is_guest(rm.player_id)
      order by
        case rm.role when 'organizer' then 0 when 'resolver' then 1 else 2 end,
        rm.joined_at
      limit 1;

      -- The unique-owner index allows one owner, so step down first.
      update public.room_members
      set role = 'member'
      where room_id = v_membership.room_id
        and player_id = p_player_id;

      if v_successor is not null then
        update public.room_members
        set role = 'owner'
        where room_id = v_membership.room_id
          and player_id = v_successor;
      else
        update public.rooms
        set status = 'closed'
        where id = v_membership.room_id;
      end if;
    end if;

    perform private.archive_room_member(v_membership.room_id, p_player_id, 'deleted');
    v_rooms := v_rooms + 1;
  end loop;

  update public.room_former_members
  set status = 'deleted'
  where player_id = p_player_id;

  -- Unique, recognisable, and nothing like the old name.
  v_ghost := 'Ghost crow ' || upper(left(replace(p_player_id::text, '-', ''), 6));

  update public.players
  set username = v_ghost,
      user_id = null,
      last_visited_room_id = null
  where id = p_player_id;

  delete from public.user_push_subscriptions where user_id = p_player_id;
  delete from public.room_preferences where player_id = p_player_id;
  delete from public.player_preferences where player_id = p_player_id;
  -- Invites still waiting, to them or from them: neither can be answered now.
  delete from public.room_invites
  where status = 'pending' and (player_id = p_player_id or invited_by = p_player_id);

  -- Last, now nothing cascades from it: the login itself.
  if v_player.user_id is not null then
    delete from auth.users where id = v_player.user_id;
  end if;

  update public.account_deletion_requests
  set status = 'done',
      closed_at = now(),
      reason = null
  where player_id = p_player_id;

  return json_build_object(
    'player_id', p_player_id,
    'username', v_ghost,
    'rooms_left', v_rooms
  );
end;
$$;

-- One series' standings, ranked by p_sort_by: every member of the room with
-- their series wallet and stats. Internal: callers check who may see them
-- (public.get_series_leaderboard for members, public.get_public_room for
-- signed-out visitors of a public room, which passes on only a few fields).
create or replace function private.series_leaderboard(
  p_room_id uuid,
  p_series_id uuid,
  p_sort_by text default 'points'
)
returns json
language plpgsql
security definer
set search_path = public, private
as $$
declare
  v_series public.series%rowtype;
  v_required integer;
  v_result json;
  v_week_key text := private.current_week_key();
  v_has_snapshot boolean;
begin
  select * into v_series
  from public.series s
  where s.id = p_series_id
    and s.room_id = p_room_id;

  if not found then
    raise exception 'Series not found for this room' using errcode = 'P0002';
  end if;

  if p_sort_by not in ('points', 'rating', 'accuracy', 'streak') then
    raise exception 'Invalid sort mode: %', p_sort_by using errcode = 'P0001';
  end if;

  v_required := private.series_required_bets(p_series_id);

  -- Movement is measured against this week's Monday snapshot.
  select exists (
    select 1 from public.series_standing_snapshots
    where series_id = p_series_id and week_key = v_week_key
  ) into v_has_snapshot;

  with stats as (
    select *
    from private.get_leaderboard_player_stats(
      p_room_id,
      p_series_id,
      false
    )
  ),
  base_current as (
    select
      rm.player_id,
      p.username,
      p.is_guest,
      coalesce(s.net_profit, 0) as total_won_in_room,
      -- Series that closed before wallets existed fall back to stack + profit.
      coalesce(w.balance, v_series.starting_stack + coalesce(s.net_profit, 0)::int) as balance,
      coalesce(w.balance - w.escrow, v_series.starting_stack + coalesce(s.net_profit, 0)::int) as available,
      coalesce(w.granted, v_series.starting_stack) as granted,
      rm.joined_at,
      rm.is_organizer,
      -- Streaks count this series only.
      coalesce(st.current_streak, 0) as current_streak,
      coalesce(st.highest_streak, 0) as highest_streak,
      rm.prediction_rating,
      rm.peak_prediction_rating,
      rm.rated_predictions_count,
      coalesce(s.total_bets, 0) as total_bets,
      coalesce(s.total_revealed_bets, 0) as total_revealed_bets,
      coalesce(s.winning_bets, 0) as winning_bets,
      coalesce(s.total_wagered, 0) as total_wagered,
      coalesce(s.total_payout, 0) as total_payout,
      coalesce(s.total_profit, 0) as total_profit,
      coalesce(s.total_loss, 0) as total_loss,
      coalesce(s.net_profit, 0) as net_points,
      case
        when coalesce(s.total_revealed_bets, 0) > 0 then
          round((coalesce(s.winning_bets, 0)::numeric / s.total_revealed_bets) * 100, 1)
        else 0
      end as win_percentage,
      case
        when coalesce(s.total_revealed_bets, 0) > 0 then
          coalesce(s.winning_bets, 0)::numeric / s.total_revealed_bets
      end as accuracy_ratio,
      -- Only players who bet on enough settled predictions are ranked.
      coalesce(s.total_bets, 0) >= v_required as is_ranked,
      greatest(v_required - coalesce(s.total_bets, 0), 0)::int as bets_needed
    from public.room_members rm
    join public.players p on p.id = rm.player_id
    left join stats s on s.player_id = rm.player_id
    left join private.series_streaks(p_series_id) st on st.player_id = rm.player_id
    left join public.series_wallets w on w.series_id = p_series_id and w.player_id = rm.player_id
    where rm.room_id = p_room_id
  ),
  ranked as (
    select
      bc.*,
      case when bc.is_ranked then rank() over (
        partition by bc.is_ranked
        order by
          -- Points: net points (won minus put on settled picks), so weekly
          -- top-ups and starting points don't count; the wallet is shown beside it.
          case when p_sort_by = 'points' then bc.net_points end desc nulls last,
          case when p_sort_by = 'points' then bc.winning_bets end desc nulls last,
          case when p_sort_by = 'rating' then bc.prediction_rating end desc nulls last,
          case when p_sort_by = 'rating' then bc.rated_predictions_count end desc nulls last,
          case when p_sort_by = 'accuracy' then bc.accuracy_ratio end desc nulls last,
          case when p_sort_by = 'accuracy' then bc.total_revealed_bets end desc nulls last,
          case when p_sort_by = 'streak' then bc.current_streak end desc nulls last,
          case when p_sort_by = 'streak' then bc.highest_streak end desc nulls last,
          bc.joined_at asc nulls last
      ) end as rank
    from base_current bc
  )
  -- Ranked players first, then everyone still short of the bar, closest first.
  select json_agg(lb order by lb.rank nulls last, lb.bets_needed, lb.username, lb.player_id)
  into v_result
  from (
    select
      r.player_id,
      r.username,
      r.is_guest,
      r.total_won_in_room,
      r.balance,
      r.available,
      r.granted,
      r.joined_at,
      r.is_organizer,
      r.current_streak,
      r.highest_streak,
      r.prediction_rating,
      r.peak_prediction_rating,
      r.rated_predictions_count,
      r.total_bets,
      r.total_revealed_bets,
      r.winning_bets,
      r.total_wagered,
      r.total_payout,
      r.net_points,
      r.net_points as net_profit,
      r.win_percentage,
      r.rank,
      r.is_ranked,
      r.bets_needed,
      v_required as required_bets,
      -- Movement since Monday, for the points standings only.
      case when p_sort_by = 'points' then snap.rank end as previous_rank,
      case
        when p_sort_by = 'points' and r.rank is not null and snap.rank is not null
          then snap.rank - r.rank
      end as rank_change,
      -- Ranked now but not on Monday (joined late or just reached the bar).
      (p_sort_by = 'points' and v_has_snapshot and r.rank is not null
        and not coalesce(snap.is_ranked, false)) as rank_is_new,
      null::numeric as previous_prediction_rating,
      null::numeric as rating_change,
      null::numeric as previous_total_won_in_room,
      null::numeric as points_change
    from ranked r
    left join public.series_standing_snapshots snap
      on snap.series_id = p_series_id
     and snap.player_id = r.player_id
     and snap.week_key = v_week_key
  ) lb;

  return coalesce(v_result, '[]'::json);
end;
$$;

-- A public room, read only, for visitors who aren't signed in (Explore, and
-- a shared link to a public room). Callable by anon. Returns only what the
-- read-only view shows: the room's name and size, the series it's playing,
-- its open and recent questions with their options and status (no picks:
-- just how many there are), and that series' standings as display names and
-- points. Nothing else about players: no ids, accounts or stats.
-- Private, closed and unknown rooms all raise the same error, so a code
-- can't be probed to find out whether a private room exists.
create or replace function public.get_public_room(p_room_code text)
returns json
language plpgsql
stable
security definer
set search_path = public, private
as $$
declare
  v_room public.rooms%rowtype;
  v_series public.series%rowtype;
  v_standings json := '[]'::json;
begin
  select * into v_room
  from public.rooms r
  where r.room_code = upper(btrim(coalesce(p_room_code, '')))
    and r.listed
    and r.status = 'active';

  if not found then
    raise exception 'Room not found' using errcode = 'P0002';
  end if;

  -- The series it's playing, or else the one it played last.
  select * into v_series
  from public.series s
  where s.room_id = v_room.id
    and s.status in ('active', 'completed')
  order by (s.status = 'active') desc, s.created_at desc
  limit 1;

  if v_series.id is not null then
    -- The members' standings, cut down to what the table shows.
    select coalesce(
      json_agg(
        json_build_object(
          'username', e->'username',
          'rank', e->'rank',
          'is_ranked', e->'is_ranked',
          'bets_needed', e->'bets_needed',
          'required_bets', e->'required_bets',
          'net_profit', e->'net_profit',
          'balance', e->'balance',
          'winning_bets', e->'winning_bets',
          'total_revealed_bets', e->'total_revealed_bets'
        )
        order by t.ord
      ),
      '[]'::json
    )
    into v_standings
    from json_array_elements(private.series_leaderboard(v_room.id, v_series.id, 'points'))
      with ordinality as t(e, ord);
  end if;

  return json_build_object(
    'room', json_build_object(
      'code', v_room.room_code,
      'name', v_room.name,
      'description', v_room.description,
      'join_policy', v_room.join_policy,
      'member_limit', v_room.member_limit,
      'member_count', (select count(*)::int from public.room_members rm where rm.room_id = v_room.id),
      -- Whether someone can start playing here as a guest, without an account.
      'guests_welcome', v_room.allow_guests and (
        select count(*) filter (where p.is_guest) < ceil(v_room.member_limit / 2.0)
          and count(*) < v_room.member_limit
        from public.room_members rm
        join public.players p on p.id = rm.player_id
        where rm.room_id = v_room.id
      )
    ),
    'series', case when v_series.id is null then null else json_build_object(
      'title', v_series.title,
      'status', v_series.status
    ) end,
    'questions', coalesce((
      select json_agg(
        json_build_object(
          'id', q.id,
          'title', q.title,
          'description', q.description,
          'status', q.status,
          'deadline', q.deadline,
          'resolved_at', q.resolved_at,
          'series_prediction_number', q.series_prediction_number,
          -- The result, once there is one.
          'winning_option_id', case when q.status in ('revealed', 'no_result') then q.winning_option_id end,
          'no_result_reason', case when q.status in ('no_result', 'cancelled') then q.no_result_reason end,
          'options', (
            select coalesce(json_agg(
              json_build_object('id', o.id, 'label', o.label, 'display_order', o.display_order)
              order by o.display_order, o.created_at
            ), '[]'::json)
            from public.prediction_options o
            where o.prediction_id = q.id
          ),
          -- How many picks and points, never who picked what.
          'picks', (select count(*)::int from public.bets b where b.prediction_id = q.id),
          'points_in_play', (select coalesce(sum(b.amount), 0)::int from public.bets b where b.prediction_id = q.id)
        )
        order by q.section, q.sort_at desc
      )
      from (
        -- Open and locked questions, soonest deadline first...
        (
          select p.*, 1 as section, -extract(epoch from p.deadline) as sort_at
          from public.predictions p
          where p.room_id = v_room.id
            and p.series_id is not distinct from v_series.id
            and p.status in ('draft', 'locked')
          order by p.deadline
          limit 30
        )
        union all
        -- ...then the ten most recent results.
        (
          select p.*, 2 as section, extract(epoch from coalesce(p.resolved_at, p.deadline)) as sort_at
          from public.predictions p
          where p.room_id = v_room.id
            and p.series_id is not distinct from v_series.id
            and p.status in ('revealed', 'no_result', 'cancelled')
          order by coalesce(p.resolved_at, p.deadline) desc
          limit 10
        )
      ) q
    ), '[]'::json),
    'standings', v_standings
  );
end;
$$;

-- Room lookup by invite code. Members get the full room; anyone else holding the
-- code gets enough to show the join screen, since table reads are member-only.
create or replace function public.get_room_by_code(
  p_room_code text
)
returns json
language plpgsql
stable
security definer
set search_path = public, private
as $$
declare
  v_player_id uuid;
  v_room      public.rooms%rowtype;
begin
  v_player_id := private.get_player_id_from_auth();

  if v_player_id is null then
    raise exception 'Player profile not found. Please complete registration.' using errcode = 'P0004';
  end if;

  select * into v_room
  from public.rooms
  where room_code = upper(trim(p_room_code));

  if not found then
    raise exception 'Room not found' using errcode = 'P0002';
  end if;

  return json_build_object(
    'id',                v_room.id,
    'room_code',         v_room.room_code,
    'name',              v_room.name,
    'description',       v_room.description,
    'status',            v_room.status,
    'created_at',        v_room.created_at,
    'result_reminder_hours', v_room.result_reminder_hours,
    'listed',            v_room.listed,
    'join_policy',       v_room.join_policy,
    'member_limit',      v_room.member_limit,
    -- Whether guests (no account) can join; the join screen tells a guest.
    'allow_guests',      v_room.allow_guests,
    'is_full',           private.room_is_full(v_room.id),
    -- The caller's own pending request, for the join screen.
    'has_pending_request', exists (
      select 1 from public.room_join_requests q
      where q.room_id = v_room.id
        and q.player_id = v_player_id
        and q.status = 'pending'
    ),
    'is_member',         private.is_room_member(v_room.id),
    -- Removed by the owner: the join screen explains instead of offering Join.
    'is_removed', exists (
      select 1 from public.room_former_members f
      where f.room_id = v_room.id
        and f.player_id = v_player_id
        and f.status in ('removed', 'deleted')
    ),
    'member_count', (
      select count(*)::int
      from public.room_members rm
      where rm.room_id = v_room.id
    ),
    'active_prediction_count', (
      select count(*)::int
      from public.predictions p
      where p.room_id = v_room.id
        and p.status in ('draft', 'locked')
    ),
    -- For the join screen: what's open for picks now and when the first
    -- closes, and the series being played (everyone starts on its points).
    'open_prediction_count', (
      select count(*)::int
      from public.predictions p
      where p.room_id = v_room.id
        and p.status = 'draft'
    ),
    'next_deadline', (
      select min(p.deadline)
      from public.predictions p
      where p.room_id = v_room.id
        and p.status = 'draft'
        and p.deadline > now()
    ),
    'active_series', (
      select json_build_object('title', s.title, 'starting_stack', s.starting_stack)
      from public.series s
      where s.room_id = v_room.id
        and s.status = 'active'
      order by s.created_at desc
      limit 1
    ),
    'organizer_username', (
      select pl.username
      from public.room_members rm
      join public.players pl on pl.id = rm.player_id
      where rm.room_id = v_room.id
        and rm.role = 'owner'
      order by rm.joined_at
      limit 1
    )
  );
end;
$$;

-- Records one product event (public.app_events). The only function signed-out
-- visitors may call, so the landing page can count visits: names come from a
-- fixed list, text is trimmed and capped, and repeats from one visitor are
-- dropped (a landing view counts once per 30 minutes, anything else once per
-- 10 seconds). Never raises: analytics must not break the page.
create or replace function public.log_app_event(
  p_name text,
  p_visitor_id uuid,
  p_source text default null,
  p_path text default null
)
returns void
language plpgsql
security definer
set search_path = public, private
as $$
declare
  v_window interval := case when p_name = 'landing_view' then interval '30 minutes' else interval '10 seconds' end;
begin
  if p_visitor_id is null or p_name not in (
    'landing_view', 'landing_start_room', 'landing_join', 'landing_demo_pick',
    'landing_video_sound', 'account_created', 'guest_created', 'guest_saved'
  ) then
    return;
  end if;

  if exists (
    select 1 from public.app_events
    where visitor_id = p_visitor_id and name = p_name and created_at > now() - v_window
  ) then
    return;
  end if;

  insert into public.app_events (name, visitor_id, player_id, source, path)
  values (
    p_name,
    p_visitor_id,
    private.get_player_id_from_auth(),
    nullif(left(lower(btrim(coalesce(p_source, ''))), 64), ''),
    nullif(left(btrim(coalesce(p_path, '')), 200), '')
  );
exception when others then
  return;
end;
$$;

revoke execute on function private.is_guest() from public, anon, authenticated;
revoke execute on function private.player_is_guest(uuid) from public, anon, authenticated;
revoke execute on function private.check_guest_can_join(uuid, uuid) from public, anon, authenticated;
revoke execute on function private.room_members_guests_stay_players() from public, anon, authenticated;
revoke execute on function public.set_room_allow_guests(uuid, boolean) from public, anon, authenticated;
grant execute on function public.set_room_allow_guests(uuid, boolean) to authenticated;
