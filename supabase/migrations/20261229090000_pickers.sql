-- ============================================================
-- Migration: pickers
-- Description: Adds get_pickers, who has picked some predictions (player
-- ids in pick order, never the option or points), so the room can see
-- who's in while picks are open. get_pick_counts stops returning the
-- points total for open questions (get_room_manage_queue too), which with
-- names alongside would give away each player's points. Read-only.
-- ============================================================

-- Who has picked some predictions, in the order they first picked: player
-- ids only, never which option or how many points. While a prediction is
-- open players can read only their own bet; this lets the room see who's in
-- (face down) without giving anything away. After lock everyone's bets are
-- readable anyway, so it answers for any status.
-- Callers: room members, for predictions they can see (can_view_prediction).
create or replace function public.get_pickers(p_prediction_ids uuid[])
returns json
language plpgsql
stable
security definer
set search_path = public, private
as $$
begin
  if private.get_player_id_from_auth() is null then
    raise exception 'Not registered' using errcode = 'P0001';
  end if;
  -- A match has a handful of questions; anything past this is not the app.
  if cardinality(p_prediction_ids) > 50 then
    raise exception 'Too many predictions' using errcode = '22023';
  end if;

  if exists (
    select 1 from unnest(p_prediction_ids) as ids(id)
    where not private.can_view_prediction(ids.id)
  ) then
    raise exception 'Prediction not found' using errcode = 'P0002';
  end if;

  return coalesce((
    select json_agg(
      json_build_object('prediction_id', b.prediction_id, 'player_id', b.player_id)
      order by b.prediction_id, b.placed_at, b.player_id
    )
    from public.bets b
    where b.prediction_id = any(p_prediction_ids)
  ), '[]'::json);
end;
$$;

revoke execute on function public.get_pickers(uuid[]) from public, anon, authenticated;
grant execute on function public.get_pickers(uuid[]) to authenticated;

-- How many picks some predictions have, the points on them and how many
-- players picked, without saying who picked what or how the points split.
-- While a prediction is open players can read only their own bet, so the
-- app shows these instead: one question, or every question in a match.
-- The points total leaves out open questions: get_pickers names who's in,
-- and watching a named pick land next to a total that jumped would give
-- away how many points they put on it.
create or replace function public.get_pick_counts(p_prediction_ids uuid[])
returns json
language plpgsql
stable
security definer
set search_path = public, private
as $$
begin
  if exists (
    select 1 from unnest(p_prediction_ids) as ids(id)
    where not private.can_view_prediction(ids.id)
  ) then
    raise exception 'Prediction not found' using errcode = 'P0002';
  end if;

  return (
    select json_build_object(
      'picks', count(*)::int,
      'pool', coalesce(sum(b.amount) filter (where p.status <> 'draft'), 0)::int,
      'players', count(distinct b.player_id)::int
    )
    from public.bets b
    join public.predictions p on p.id = b.prediction_id
    where b.prediction_id = any(p_prediction_ids)
  );
end;
$$;

-- Staff only. Everything waiting on staff across the room, oldest first:
-- locked predictions to close, predictions still open for picks, and (for
-- organizers) scheduled ones by when they go live and join requests.
create or replace function public.get_room_manage_queue(
  p_room_id uuid
)
returns json
language plpgsql
stable
security definer
set search_path = public, private
as $$
declare
  v_player_id uuid;
  v_role      text;
begin
  v_player_id := private.get_player_id_from_auth();

  if v_player_id is null then
    raise exception 'Player profile not found. Please complete registration.' using errcode = 'P0004';
  end if;

  select role into v_role
  from public.room_members
  where room_id = p_room_id
    and player_id = v_player_id;

  if v_role is null or v_role not in ('owner', 'organizer', 'resolver') then
    raise exception 'Only room staff can see the manage queue' using errcode = 'P0012';
  end if;

  return (
    with queue as (
      select
        p.id,
        p.title,
        p.status,
        p.deadline,
        p.opens_at,
        p.series_id,
        p.series_prediction_number,
        s.title as series_title,
        -- The event it was made for, to group a set together.
        p.event_id,
        e.title as event_title,
        (select count(*)::int from public.bets b where b.prediction_id = p.id) as bet_count,
        -- No total while picks are open: get_pickers names who's in, and a
        -- total that jumps as a named pick lands gives their points away.
        case when p.status = 'draft' then 0 else (
          select coalesce(sum(po.total_bet), 0)::int
          from public.prediction_options po
          where po.prediction_id = p.id
        ) end as total_pool,
        (
          select json_agg(
            json_build_object('id', po.id, 'label', po.label, 'display_order', po.display_order)
            order by po.display_order
          )
          from public.prediction_options po
          where po.prediction_id = p.id
        ) as options
      from public.predictions p
      left join public.series s on s.id = p.series_id
      left join public.prediction_events e on e.id = p.event_id
      where p.room_id = p_room_id
        and (
          p.status in ('draft', 'locked')
          -- Scheduled ones are for organizers (resolvers don't create).
          or (p.status = 'scheduled' and v_role in ('owner', 'organizer'))
        )
    )
    select json_build_object(
      'role', v_role,
      'to_resolve', coalesce(
        (select json_agg(q order by q.deadline, q.id) from queue q where q.status = 'locked'),
        '[]'::json
      ),
      'open', coalesce(
        (select json_agg(q order by q.deadline, q.id) from queue q where q.status = 'draft'),
        '[]'::json
      ),
      'scheduled', coalesce(
        (select json_agg(q order by q.opens_at, q.id) from queue q where q.status = 'scheduled'),
        '[]'::json
      ),
      -- Owners and organizers: people waiting to be let in, oldest first.
      'join_requests', case
        when v_role in ('owner', 'organizer') then public.get_room_join_requests(p_room_id)
        else '[]'::json
      end
    )
  );
end;
$$;
