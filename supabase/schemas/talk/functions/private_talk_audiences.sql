-- Which Room talk phrase audiences a player is in on a prediction right now
-- (see talk_phrases.audience). Internal: called by get_prediction_talk and
-- post_prediction_phrase, which check the caller can see the prediction.
-- Everyone is in 'any'. Once picks lock: 'sideline' without a pick, 'alone'
-- when nobody else picked the same option, 'crowd' when their option has
-- the most picks (tied counts too). Once revealed: 'winner' or 'loser', and
-- 'called_alone' for the only one who called it; 'sideline' without a pick.
create or replace function private.talk_audiences(
  p_prediction_id uuid,
  p_player_id uuid
)
returns text[]
language plpgsql
stable
security definer
set search_path = public, private
as $$
declare
  v_prediction public.predictions%rowtype;
  v_my_option uuid;
  v_mine int;
  v_most int;
  v_audiences text[] := array['any'];
begin
  select * into v_prediction from public.predictions where id = p_prediction_id;
  if not found or v_prediction.status not in ('locked', 'revealed') then
    return v_audiences;
  end if;

  select b.option_id into v_my_option
  from public.bets b
  where b.prediction_id = p_prediction_id and b.player_id = p_player_id;

  if v_my_option is null then
    return array_append(v_audiences, 'sideline');
  end if;

  select count(*)::int into v_mine
  from public.bets b
  where b.prediction_id = p_prediction_id and b.option_id = v_my_option;

  select max(t.n) into v_most
  from (
    select count(*)::int as n
    from public.bets b
    where b.prediction_id = p_prediction_id
    group by b.option_id
  ) t;

  if v_prediction.status = 'locked' then
    if v_mine = 1 then
      v_audiences := array_append(v_audiences, 'alone');
    elsif v_mine = v_most then
      v_audiences := array_append(v_audiences, 'crowd');
    end if;
  elsif v_my_option = v_prediction.winning_option_id then
    v_audiences := array_append(v_audiences, 'winner');
    if v_mine = 1 then
      v_audiences := array_append(v_audiences, 'called_alone');
    end if;
  else
    v_audiences := array_append(v_audiences, 'loser');
  end if;

  return v_audiences;
end;
$$;
