-- ============================================================
-- Migration: recap_stories_replay
-- Description: Recap cards tell a short story: get_my_results_recap also
--   returns the other players on each question (who picked the same, who
--   called it). Both recap functions take an optional p_since to replay
--   the last week, seen or not. get_my_recap_standings gives the summary
--   its rival to chase and the open questions per room.
--   The old no-argument functions are replaced; calls without arguments
--   still reach the new ones (p_since defaults to null).
-- ============================================================

drop function if exists public.get_my_results_recap();
drop function if exists public.get_my_unseen_milestones();

-- The recap: how the caller's picks turned out in every room they're in,
-- oldest first, at most 30 (the newest).
-- p_since null: what's new, settled in the last 14 days and not yet seen
--   (the recap when the app opens and the in-app cards).
-- p_since set: a replay, everything settled since then (at most 31 days
--   back), seen or not.
-- Each result also says how many players picked and how many picked the
-- same as the caller, who the others are and whether they picked the same
-- (others: username, same, called), so a card can say "You and Maya called
-- it"; picks on settled questions are visible to members already. And the
-- caller's current run of called results in that room (room_streak).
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
        where ob.prediction_id = p.id and ob.player_id <> v_player_id) as others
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

-- Milestones the caller cleared in the last 14 days and hasn't been shown
-- yet, in rooms they're still in, oldest first: the recap and the in-app
-- cards celebrate them once. With p_since (a replay): every milestone
-- cleared since then (at most 31 days back), shown or not.
-- Callers: any signed-in player, for their own.
create or replace function public.get_my_unseen_milestones(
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
      and (p_since is not null or m.celebrated_at is null)
      and m.created_at >= case
        when p_since is null then now() - interval '14 days'
        else greatest(p_since, now() - interval '31 days')
      end
  ) r;

  return v_result;
end;
$$;

-- For the recap's summary, per series the caller asks about (the ones in
-- their recap) and is a member of: their place now, the player to chase
-- (just above them, or just behind if they lead, and the gap in net
-- points), and how many questions in that room are open and not yet
-- picked by them. Same standings rule as private.series_standings.
-- Callers: any signed-in player, for themselves.
create or replace function public.get_my_recap_standings(
  p_series_ids uuid[]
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

revoke execute on function public.get_my_results_recap(timestamptz) from public, anon, authenticated;
grant execute on function public.get_my_results_recap(timestamptz) to authenticated;
revoke execute on function public.get_my_unseen_milestones(timestamptz) from public, anon, authenticated;
grant execute on function public.get_my_unseen_milestones(timestamptz) to authenticated;
revoke execute on function public.get_my_recap_standings(uuid[]) from public, anon, authenticated;
grant execute on function public.get_my_recap_standings(uuid[]) to authenticated;
