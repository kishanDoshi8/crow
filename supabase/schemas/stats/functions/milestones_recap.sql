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
