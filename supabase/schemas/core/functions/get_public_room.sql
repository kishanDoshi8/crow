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
