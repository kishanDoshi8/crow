-- ============================================================
-- Migration: recap_place_and_top_crow
-- Description: Two recap moments. Place changes: private.series_standings_before
-- works out a series' standings as they stood before a time (same rule as
-- private.series_standings), and get_my_recap_standings takes p_since (when
-- the recap's first result was settled) and returns rank_before, so a card
-- can say "Up to 2nd". Top crow: get_my_top_crows returns, per series in
-- the caller's rooms, who gained the most points in the week that just
-- ended, with the caller's own place that week.
-- ============================================================

drop function if exists public.get_my_recap_standings(uuid[]);

create or replace function private.series_standings_before(
  p_series_id uuid,
  p_before timestamptz
)
returns table (
  player_id uuid,
  rank integer,
  is_ranked boolean,
  net_points integer
)
language sql
stable
security definer
set search_path = public, private
as $$
  with series as (
    select
      s.id,
      s.room_id,
      least(
        s.min_bets_to_rank,
        (
          select count(*)::int
          from public.predictions p
          where p.series_id = s.id
            and p.status in ('revealed', 'no_result')
            and coalesce(p.resolved_at, p.created_at) < p_before
        )
      ) as required
    from public.series s
    where s.id = p_series_id
  ),
  stats as (
    select
      b.player_id,
      count(*) as total_bets,
      count(*) filter (
        where pred.status = 'revealed' and b.option_id = pred.winning_option_id
      ) as winning_bets,
      sum(coalesce(b.payout, 0) - b.amount) as net_profit
    from series se
    join public.predictions pred on pred.room_id = se.room_id and pred.series_id = se.id
    join public.bets b on b.prediction_id = pred.id
    where pred.status in ('revealed', 'no_result')
      and coalesce(pred.resolved_at, pred.created_at) < p_before
    group by b.player_id
  ),
  members as (
    select
      rm.player_id,
      rm.joined_at,
      coalesce(st.net_profit, 0) as net_points,
      coalesce(st.winning_bets, 0) as winning_bets,
      coalesce(st.total_bets, 0) >= se.required as is_ranked
    from series se
    join public.room_members rm on rm.room_id = se.room_id
    left join stats st on st.player_id = rm.player_id
  )
  select
    m.player_id,
    case when m.is_ranked then (rank() over (
      partition by m.is_ranked
      order by m.net_points desc, m.winning_bets desc, m.joined_at asc
    ))::int end as rank,
    m.is_ranked,
    m.net_points::int
  from members m;
$$;

create or replace function public.get_my_recap_standings(
  p_series_ids uuid[],
  p_since timestamptz default null
)
returns json
language plpgsql
stable
security definer
set search_path = public, private
as $$
declare
  v_player_id uuid;
  v_result json;
begin
  v_player_id := private.get_player_id_from_auth();
  if v_player_id is null then
    return '[]'::json;
  end if;

  select coalesce(json_agg(row_to_json(r)), '[]'::json)
  into v_result
  from (
    select
      s.id as series_id,
      s.title as series_title,
      ro.id as room_id,
      ro.room_code,
      ro.name as room_name,
      me.rank,
      -- Only once something in the series had settled before then: the
      -- first result of a series has no place to move from.
      case when p_since is not null and exists (
        select 1 from public.predictions sp
        where sp.series_id = s.id
          and sp.status in ('revealed', 'no_result')
          and coalesce(sp.resolved_at, sp.created_at) < p_since
      ) then (
        select before.rank
        from private.series_standings_before(s.id, p_since) before
        where before.player_id = v_player_id
      ) end as rank_before,
      (
        select json_build_object(
          'username', pl.username,
          'gap', abs(other.net_points - me.net_points),
          'ahead', other.rank < me.rank
        )
        from private.series_standings(s.id) other
        join public.players pl on pl.id = other.player_id
        where other.is_ranked
          and other.player_id <> v_player_id
          and other.rank = case when me.rank = 1 then 2 else me.rank - 1 end
        order by pl.username
        limit 1
      ) as rival,
      (
        select count(*)::int
        from public.predictions p
        where p.room_id = ro.id
          and p.status = 'draft'
          and p.deadline > now()
          and not exists (
            select 1 from public.bets ob
            where ob.prediction_id = p.id and ob.player_id = v_player_id
          )
      ) as open_questions
    from public.series s
    join public.rooms ro on ro.id = s.room_id
    join public.room_members rm on rm.room_id = s.room_id and rm.player_id = v_player_id
    join lateral (
      select st.rank, st.net_points
      from private.series_standings(s.id) st
      where st.player_id = v_player_id
    ) me on true
    where s.id = any(coalesce(p_series_ids, array[]::uuid[]))
    order by s.id
    limit 20
  ) r;

  return v_result;
end;
$$;

create or replace function public.get_my_top_crows()
returns json
language plpgsql
stable
security definer
set search_path = public, private
as $$
declare
  v_player_id uuid;
  v_week_key text := private.current_week_key();
  v_week_end timestamptz;
  v_week_start timestamptz;
  v_result json;
begin
  v_player_id := private.get_player_id_from_auth();
  if v_player_id is null then
    return '[]'::json;
  end if;

  -- Week keys name the week a snapshot was taken in; it closes the 7 days
  -- before that week's Monday (as private.player_week reads them).
  v_week_end := to_date(v_week_key, 'IYYY"-W"IW')::timestamp at time zone 'UTC';
  v_week_start := v_week_end - interval '7 days';

  with my_series as (
    select s.id, s.title, ro.id as room_id, ro.room_code, ro.name as room_name
    from public.series s
    join public.rooms ro on ro.id = s.room_id
    join public.room_members rm on rm.room_id = s.room_id and rm.player_id = v_player_id
    where exists (
      select 1 from public.series_standing_snapshots ss
      where ss.series_id = s.id and ss.week_key = v_week_key
    )
  ),
  week_rows as (
    select
      ms.id as series_id,
      b.player_id,
      count(*)::int as picks,
      count(*) filter (where b.option_id = p.winning_option_id)::int as called,
      sum(coalesce(b.payout, 0) - b.amount)::int as net,
      min(m.joined_at) as joined_at
    from my_series ms
    join public.predictions p on p.series_id = ms.id
    join public.bets b on b.prediction_id = p.id
    join public.room_members m on m.room_id = p.room_id and m.player_id = b.player_id
    where p.status = 'revealed'
      and p.resolved_at >= v_week_start
      and p.resolved_at < v_week_end
    group by ms.id, b.player_id
  ),
  placed as (
    select w.*,
      row_number() over (
        partition by w.series_id
        order by w.net desc, w.called desc, w.joined_at asc
      )::int as place
    from week_rows w
  )
  select coalesce(json_agg(row_to_json(r) order by r.room_name, r.series_id), '[]'::json)
  into v_result
  from (
    select
      ms.id as series_id,
      ms.title as series_title,
      ms.room_id,
      ms.room_code,
      ms.room_name,
      v_week_key as week_key,
      (
        select count(distinct ss.week_key)::int
        from public.series_standing_snapshots ss
        where ss.series_id = ms.id
      ) as week_number,
      pl.username,
      top.net,
      top.called,
      top.picks,
      top.player_id = v_player_id as is_me,
      mine.place as my_place,
      mine.net as my_net
    from my_series ms
    join placed top on top.series_id = ms.id and top.place = 1 and top.net > 0
    join public.players pl on pl.id = top.player_id
    left join placed mine on mine.series_id = ms.id and mine.player_id = v_player_id
    order by ms.id
    limit 20
  ) r;

  return v_result;
end;
$$;

revoke execute on function private.series_standings_before(uuid, timestamptz) from public, anon, authenticated;

revoke execute on function public.get_my_recap_standings(uuid[], timestamptz) from public, anon, authenticated;
grant execute on function public.get_my_recap_standings(uuid[], timestamptz) to authenticated;

revoke execute on function public.get_my_top_crows() from public, anon, authenticated;
grant execute on function public.get_my_top_crows() to authenticated;
