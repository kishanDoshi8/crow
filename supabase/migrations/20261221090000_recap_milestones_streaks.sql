-- ============================================================
-- Migration: recap_milestones_streaks
-- Description: The recap and the in-app result cards also celebrate
--   milestones (once each: room_member_milestones.celebrated_at) and win
--   streaks (get_my_results_recap returns the room's current streak).
-- ============================================================

alter table public.room_member_milestones
  add column if not exists celebrated_at timestamptz;

-- Readable column by column, so celebrated_at (when the player saw it) stays
-- private to the RPCs.
revoke select on public.room_member_milestones from authenticated;
grant select (id, room_id, player_id, milestone_type, achieved_at, series_id, created_at)
  on public.room_member_milestones to authenticated;

-- The recap shown when the app opens: how the caller's picks turned out in
-- every room they're in, settled in the last 14 days and not yet seen, oldest
-- first so the recap tells them in order. At most 30 (the newest).
-- Each result also says how many players picked and how many picked the
-- same as the caller, so a lone call can be celebrated ("only 2 of 9"),
-- and the caller's current run of called results in that room
-- (room_streak), for streak moments.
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
      rm.current_streak as room_streak,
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

-- Milestones the caller cleared in the last 14 days and hasn't been shown
-- yet, in rooms they're still in, oldest first: the recap and the in-app
-- cards celebrate them once. Callers: any signed-in player, for their own.
create or replace function public.get_my_unseen_milestones()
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
  -- Asked on every open, even before a profile exists: nothing to show.
  if v_player_id is null then
    return '[]'::json;
  end if;

  select coalesce(json_agg(row_to_json(r) order by r.achieved_at, r.id), '[]'::json)
  into v_result
  from (
    select
      m.id,
      m.milestone_type,
      m.achieved_at,
      ro.id as room_id,
      ro.room_code,
      ro.name as room_name
    from public.room_member_milestones m
    join public.rooms ro on ro.id = m.room_id
    join public.room_members rm on rm.room_id = m.room_id and rm.player_id = v_player_id
    where m.player_id = v_player_id
      and m.celebrated_at is null
      and m.created_at >= now() - interval '14 days'
  ) r;

  return v_result;
end;
$$;

-- Marks the caller's own milestones as shown, so they're celebrated once.
create or replace function public.mark_milestones_seen(
  p_milestone_ids uuid[]
)
returns void
language plpgsql
security definer
set search_path = public, private
as $$
declare
  v_player_id uuid;
begin
  v_player_id := private.get_player_id_from_auth();
  if v_player_id is null then
    raise exception 'Not authenticated' using errcode = 'P0004';
  end if;

  update public.room_member_milestones
  set celebrated_at = now()
  where player_id = v_player_id
    and id = any(p_milestone_ids)
    and celebrated_at is null;
end;
$$;

revoke execute on function public.get_my_results_recap() from public, anon, authenticated;
grant execute on function public.get_my_results_recap() to authenticated;
revoke execute on function public.get_my_unseen_milestones() from public, anon, authenticated;
grant execute on function public.get_my_unseen_milestones() to authenticated;
revoke execute on function public.mark_milestones_seen(uuid[]) from public, anon, authenticated;
grant execute on function public.mark_milestones_seen(uuid[]) to authenticated;
