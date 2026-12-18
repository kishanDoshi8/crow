-- For the recap's summary, per series the caller asks about (the ones in
-- their recap) and is a member of: their place now, the player to chase
-- (just above them, or just behind if they lead, and the gap in net
-- points), and how many questions in that room are open and not yet
-- picked by them. Same standings rule as private.series_standings.
-- With p_since (when the recap's first result was settled): their place
-- just before it too (rank_before, null if they weren't ranked then), so a
-- card can say "Up to 2nd".
-- Callers: any signed-in player, for themselves.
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
