-- ============================================================
-- Migration: public_room_preview
-- Description: Lets visitors who aren't signed in look around public rooms,
-- read only. get_explore_rooms can now be called by anon (no my_status for
-- them), and the new get_public_room returns one public room's questions and
-- standings with only the fields the read-only view shows. The series
-- standings move into private.series_leaderboard so get_series_leaderboard
-- (members) and get_public_room rank players the same way.
-- ============================================================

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

-- A series' standings for the room's members (Standings tab, Home).
create or replace function public.get_series_leaderboard(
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
  v_caller_id uuid;
begin
  v_caller_id := private.get_player_id_from_auth();
  if v_caller_id is null then
    raise exception 'Not authenticated' using errcode = 'P0004';
  end if;

  if not exists (
    select 1 from public.room_members
    where room_id = p_room_id and player_id = v_caller_id
  ) then
    raise exception 'You are not a member of this room' using errcode = 'P0011';
  end if;

  return private.series_leaderboard(p_room_id, p_series_id, p_sort_by);
end;
$$;

-- Explore: active public rooms, busiest first, optionally matching a search.
-- Only what a room's public card shows; nothing about its members. Visitors
-- who aren't signed in (anon) may call it too: they get the same cards with
-- no my_status.
create or replace function public.get_explore_rooms(
  p_search text default null,
  p_limit integer default 30,
  p_offset integer default 0
)
returns json
language plpgsql
stable
security definer
set search_path = public, private
as $$
declare
  v_player_id uuid := private.get_player_id_from_auth();
  -- Capped, since visitors who aren't signed in can call this too.
  v_search text := left(nullif(btrim(coalesce(p_search, '')), ''), 60);
begin
  -- Signed in but no player yet: finish registration first.
  if v_player_id is null and auth.uid() is not null then
    raise exception 'Player profile not found. Please complete registration.' using errcode = 'P0004';
  end if;

  return coalesce(
    (
      select json_agg(row_to_json(x) order by x.last_activity_at desc nulls last, x.member_count desc, x.name)
      from (
        select * from (
        select
          r.id,
          r.room_code,
          r.name,
          r.description,
          r.join_policy,
          r.member_limit,
          (select count(*)::int from public.room_members rm where rm.room_id = r.id) as member_count,
          (
            select s.title from public.series s
            where s.room_id = r.id and s.status = 'active'
            order by s.created_at desc
            limit 1
          ) as series_title,
          (
            select count(*)::int from public.predictions p
            where p.room_id = r.id and p.status = 'draft'
          ) as open_prediction_count,
          (
            select max(a.created_at) from public.room_activities a where a.room_id = r.id
          ) as last_activity_at,
          case
            when exists (
              select 1 from public.room_members rm
              where rm.room_id = r.id and rm.player_id = v_player_id
            ) then 'member'
            when exists (
              select 1 from public.room_former_members f
              where f.room_id = r.id and f.player_id = v_player_id and f.status in ('removed', 'deleted')
            ) then 'removed'
            when exists (
              select 1 from public.room_join_requests q
              where q.room_id = r.id and q.player_id = v_player_id and q.status = 'pending'
            ) then 'requested'
          end as my_status
        from public.rooms r
        where r.listed
          and r.status = 'active'
          and (v_search is null or r.name ilike '%' || replace(replace(v_search, '%', '\%'), '_', '\_') || '%')
        ) c
        -- Busiest first: most recent activity, then the most members.
        order by c.last_activity_at desc nulls last, c.member_count desc, c.name
        limit least(greatest(coalesce(p_limit, 30), 1), 50)
        offset least(greatest(coalesce(p_offset, 0), 0), 1000)
      ) x
    ),
    '[]'::json
  );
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
      'member_count', (select count(*)::int from public.room_members rm where rm.room_id = v_room.id)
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

revoke execute on function private.series_leaderboard(uuid, uuid, text) from public, anon, authenticated;
revoke execute on function public.get_series_leaderboard(uuid, uuid, text) from public, anon, authenticated;
grant execute on function public.get_series_leaderboard(uuid, uuid, text) to authenticated;
revoke execute on function public.get_explore_rooms(text, integer, integer) from public, anon, authenticated;
grant execute on function public.get_explore_rooms(text, integer, integer) to anon, authenticated;
revoke execute on function public.get_public_room(text) from public, anon, authenticated;
grant execute on function public.get_public_room(text) to anon;
