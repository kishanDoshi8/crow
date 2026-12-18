-- The caller's head-to-head record against everyone they share a room with
-- right now, in one go: for the record chips on the standings, the rivals
-- list on their own player card, the nemesis, and recap lines. Same rule as
-- get_head_to_head: questions with a result that both picked, in rooms you
-- both belong to now; you / them = the ones only that player called.
-- Only players you've met on at least one question, most meetings first.
-- Callers: any signed-in player, for themselves.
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
