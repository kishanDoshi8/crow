-- ============================================================
-- Migration: results_recap
-- Description: The app opens with a recap of how the player's picks turned
--   out in all their rooms at once. get_my_results_recap returns the unseen
--   results from every room (same 14 days and seen list as the Home results
--   card), with the room, the series and how many players made the same pick.
-- ============================================================

-- The recap shown when the app opens: how the caller's picks turned out in
-- every room they're in, settled in the last 14 days and not yet seen, oldest
-- first so the recap tells them in order. At most 30 (the newest).
-- Each result also says how many players picked and how many picked the
-- same as the caller, so a lone call can be celebrated ("only 2 of 9").
-- Callers: any signed-in player, for their own picks. Seen results are
-- dismissed with mark_results_seen, the same as the Home results card.
create or replace function public.get_my_results_recap()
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
  -- The app asks on every open, even before the player has a profile
  -- (signup, guest start): nothing to show yet rather than an error.
  if v_player_id is null then
    return '[]'::json;
  end if;

  select coalesce(json_agg(row_to_json(r) order by r.resolved_at, r.prediction_id), '[]'::json)
  into v_result
  from (
    select
      p.id as prediction_id,
      p.title,
      p.status,
      coalesce(p.resolved_at, p.created_at) as resolved_at,
      picked.label as my_pick,
      winner.label as winning_label,
      b.amount,
      coalesce(b.payout, 0) as payout,
      coalesce(b.payout, 0) - b.amount as net,
      ro.id as room_id,
      ro.room_code,
      ro.name as room_name,
      s.id as series_id,
      s.title as series_title,
      (select count(*) from public.bets ab where ab.prediction_id = p.id)::int as pickers,
      (select count(*) from public.bets sb
        where sb.prediction_id = p.id and sb.option_id = b.option_id)::int as same_pick
    from public.bets b
    join public.predictions p on p.id = b.prediction_id
    join public.rooms ro on ro.id = p.room_id
    join public.room_members rm on rm.room_id = p.room_id and rm.player_id = v_player_id
    left join public.series s on s.id = p.series_id
    join public.prediction_options picked on picked.id = b.option_id
    left join public.prediction_options winner on winner.id = p.winning_option_id
    where b.player_id = v_player_id
      and p.status in ('revealed', 'no_result')
      and coalesce(p.resolved_at, p.created_at) >= now() - interval '14 days'
      and not exists (
        select 1 from public.result_seen rs
        where rs.player_id = v_player_id and rs.prediction_id = p.id
      )
    order by coalesce(p.resolved_at, p.created_at) desc, p.id
    limit 30
  ) r;

  return v_result;
end;
$$;

revoke execute on function public.get_my_results_recap() from public, anon, authenticated;
grant execute on function public.get_my_results_recap() to authenticated;
