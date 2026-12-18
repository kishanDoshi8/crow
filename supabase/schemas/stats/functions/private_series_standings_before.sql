-- A series' standings as they stood just before p_before: the same rule as
-- private.series_standings (net points, then winning picks, then who joined
-- first; ranked once a player has made the required picks), counting only
-- questions settled before then. Used for "Up to 2nd" on the recap. Keep it
-- in step with private.series_standings (a test compares the two). An
-- approximation of the past: it uses today's members and any corrected
-- results, which is fine for a recap line.
-- Internal: not callable by the app.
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
