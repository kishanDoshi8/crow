-- ============================================================
-- Migration: recap_option_split
-- Description: The results recap also returns how the picks split across
-- each question's options (split: label, picks, mine, won), so a recap
-- card can show the options filling in when the result lands. Counts
-- only, no points; picks on settled questions are visible to members
-- already.
-- ============================================================

-- The recap: how the caller's picks turned out in every room they're in,
-- oldest first, at most 30 (the newest).
-- p_since null: what's new, settled in the last 14 days and not yet seen
--   (the recap when the app opens and the in-app cards).
-- p_since set: a replay, everything settled since then (at most 31 days
--   back), seen or not.
-- Each result also says how many players picked and how many picked the
-- same as the caller, who the others are and whether they picked the same
-- (others: username, same, called), so a card can say "You and Maya called
-- it"; picks on settled questions are visible to members already. How the
-- picks split across the options (split: label, picks, mine, won), in the
-- question's own order, with no points. And the caller's current run of
-- called results in that room (room_streak).
-- Callers: any signed-in player, for their own picks. Seen results are
-- dismissed with mark_results_seen, the same as the Home results card.
create or replace function public.get_my_results_recap(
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
  v_from timestamptz;
  v_result json;
begin
  v_player_id := private.get_player_id_from_auth();
  -- The app asks on every open, even before the player has a profile
  -- (signup, guest start): nothing to show yet rather than an error.
  if v_player_id is null then
    return '[]'::json;
  end if;

  v_from := case
    when p_since is null then now() - interval '14 days'
    else greatest(p_since, now() - interval '31 days')
  end;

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
      rm.current_streak as room_streak,
      (select count(*) from public.bets ab where ab.prediction_id = p.id)::int as pickers,
      (select count(*) from public.bets sb
        where sb.prediction_id = p.id and sb.option_id = b.option_id)::int as same_pick,
      (select coalesce(json_agg(json_build_object(
          'username', pl.username,
          'same', ob.option_id = b.option_id,
          'called', ob.option_id is not distinct from p.winning_option_id
        ) order by ob.amount desc, pl.username), '[]'::json)
        from public.bets ob
        join public.players pl on pl.id = ob.player_id
        where ob.prediction_id = p.id and ob.player_id <> v_player_id) as others,
      (select coalesce(json_agg(json_build_object(
          'label', po.label,
          'picks', (select count(*) from public.bets pb where pb.prediction_id = p.id and pb.option_id = po.id)::int,
          'mine', po.id = b.option_id,
          'won', po.id is not distinct from p.winning_option_id
        ) order by po.display_order, po.created_at, po.id), '[]'::json)
        from public.prediction_options po
        where po.prediction_id = p.id) as split
    from public.bets b
    join public.predictions p on p.id = b.prediction_id
    join public.rooms ro on ro.id = p.room_id
    join public.room_members rm on rm.room_id = p.room_id and rm.player_id = v_player_id
    left join public.series s on s.id = p.series_id
    join public.prediction_options picked on picked.id = b.option_id
    left join public.prediction_options winner on winner.id = p.winning_option_id
    where b.player_id = v_player_id
      and p.status in ('revealed', 'no_result')
      and coalesce(p.resolved_at, p.created_at) >= v_from
      and (
        p_since is not null
        or not exists (
          select 1 from public.result_seen rs
          where rs.player_id = v_player_id and rs.prediction_id = p.id
        )
      )
    order by coalesce(p.resolved_at, p.created_at) desc, p.id
    limit 30
  ) r;

  return v_result;
end;
$$;

revoke execute on function public.get_my_results_recap(timestamptz) from public, anon, authenticated;
grant execute on function public.get_my_results_recap(timestamptz) to authenticated;
