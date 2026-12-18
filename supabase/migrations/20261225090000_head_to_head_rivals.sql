-- ============================================================
-- Migration: head_to_head_rivals
-- Description: Head to head becomes a rivalry. get_head_to_head also returns
-- the last 5 questions only one of you called (recent) and the current run
-- of them (run). get_my_rivals returns the caller's record against everyone
-- they share a room with, in one go, for the standings chips, the rivals
-- list on their own player card, the nemesis and recap lines.
-- ============================================================

create or replace function public.get_head_to_head(p_player_id uuid)
returns json
language plpgsql
stable
security definer
set search_path = public, private
as $$
declare
  v_caller_id uuid;
  v_result json;
begin
  v_caller_id := private.get_player_id_from_auth();

  if v_caller_id is null then
    raise exception 'Not authenticated' using errcode = 'P0004';
  end if;

  if p_player_id = v_caller_id then
    raise exception 'Head to head needs another player' using errcode = 'P0001';
  end if;

  -- Same answer as get_player_profile for anyone you can't see.
  if p_player_id is null
    or not exists (select 1 from public.players where id = p_player_id)
    or not private.shares_room_with(p_player_id)
  then
    raise exception 'Player not found' using errcode = 'P0001';
  end if;

  with shared_rooms as (
    select me.room_id, r.name
    from public.room_members me
    join public.room_members them
      on them.room_id = me.room_id and them.player_id = p_player_id
    join public.rooms r on r.id = me.room_id
    where me.player_id = v_caller_id
  ),
  meetings as (
    select pred.room_id, pred.id, pred.title,
      coalesce(pred.resolved_at, pred.created_at) as resolved_at,
      mine.option_id = pred.winning_option_id as i_called,
      theirs.option_id = pred.winning_option_id as they_called
    from public.predictions pred
    join shared_rooms sr on sr.room_id = pred.room_id
    join public.bets mine
      on mine.prediction_id = pred.id and mine.player_id = v_caller_id
    join public.bets theirs
      on theirs.prediction_id = pred.id and theirs.player_id = p_player_id
    where pred.status = 'revealed'
      and pred.winning_option_id is not null
  ),
  per_room as (
    select sr.room_id, sr.name,
      count(m.room_id)::int as questions,
      count(*) filter (where m.i_called and not m.they_called)::int as you,
      count(*) filter (where m.they_called and not m.i_called)::int as them,
      count(*) filter (where m.i_called and m.they_called)::int as both_called,
      count(*) filter (where not m.i_called and not m.they_called)::int as both_missed
    from shared_rooms sr
    left join meetings m on m.room_id = sr.room_id
    group by sr.room_id, sr.name
  ),
  decided as (
    select m.title, m.resolved_at, m.i_called as you,
      row_number() over (order by m.resolved_at desc, m.title, m.id) as n
    from meetings m
    where m.i_called <> m.they_called
  ),
  -- The newest decided questions, as long as the same player took them.
  run as (
    select d.you, count(*)::int as length
    from decided d
    where d.n < coalesce(
      (select min(x.n) from decided x where x.you <> (select y.you from decided y where y.n = 1)),
      2147483647
    )
    group by d.you
  )
  select json_build_object(
    'player_id', p_player_id,
    'questions', coalesce(sum(pr.questions), 0)::int,
    'you', coalesce(sum(pr.you), 0)::int,
    'them', coalesce(sum(pr.them), 0)::int,
    'both_called', coalesce(sum(pr.both_called), 0)::int,
    'both_missed', coalesce(sum(pr.both_missed), 0)::int,
    'recent', coalesce((
      select json_agg(json_build_object('you', d.you, 'title', d.title, 'resolved_at', d.resolved_at) order by d.n)
      from decided d where d.n <= 5
    ), '[]'::json),
    'run', (select json_build_object('you', r.you, 'length', r.length) from run r),
    -- Rooms where you've met, most meetings first.
    'rooms', coalesce(
      json_agg(row_to_json(pr) order by pr.questions desc, pr.name)
        filter (where pr.questions > 0),
      '[]'::json
    )
  )
  into v_result
  from per_room pr;

  return v_result;
end;
$$;

create or replace function public.get_my_rivals()
returns json
language plpgsql
stable
security definer
set search_path = public, private
as $$
declare
  v_caller_id uuid;
  v_result json;
begin
  v_caller_id := private.get_player_id_from_auth();
  if v_caller_id is null then
    return '[]'::json;
  end if;

  with mine as (
    select b.prediction_id, b.option_id, p.winning_option_id, p.room_id
    from public.bets b
    join public.predictions p on p.id = b.prediction_id
    join public.room_members me on me.room_id = p.room_id and me.player_id = v_caller_id
    where b.player_id = v_caller_id
      and p.status = 'revealed'
      and p.winning_option_id is not null
  ),
  meetings as (
    select
      t.player_id,
      m.option_id = m.winning_option_id as i_called,
      t.option_id = m.winning_option_id as they_called
    from mine m
    join public.bets t on t.prediction_id = m.prediction_id and t.player_id <> v_caller_id
    join public.room_members tm on tm.room_id = m.room_id and tm.player_id = t.player_id
  )
  select coalesce(json_agg(row_to_json(r) order by r.questions desc, r.username), '[]'::json)
  into v_result
  from (
    select
      mt.player_id,
      pl.username,
      count(*)::int as questions,
      count(*) filter (where mt.i_called and not mt.they_called)::int as you,
      count(*) filter (where mt.they_called and not mt.i_called)::int as them
    from meetings mt
    join public.players pl on pl.id = mt.player_id
    group by mt.player_id, pl.username
    order by count(*) desc, pl.username
    limit 200
  ) r;

  return v_result;
end;
$$;

revoke execute on function public.get_head_to_head(uuid) from public, anon, authenticated;
grant execute on function public.get_head_to_head(uuid) to authenticated;

revoke execute on function public.get_my_rivals() from public, anon, authenticated;
grant execute on function public.get_my_rivals() to authenticated;
