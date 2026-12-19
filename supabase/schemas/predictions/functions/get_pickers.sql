-- Who has picked some predictions, in the order they first picked: player
-- ids only, never which option or how many points. While a prediction is
-- open players can read only their own bet; this lets the room see who's in
-- (face down) without giving anything away. After lock everyone's bets are
-- readable anyway, so it answers for any status.
-- Callers: room members, for predictions they can see (can_view_prediction).
create or replace function public.get_pickers(p_prediction_ids uuid[])
returns json
language plpgsql
stable
security definer
set search_path = public, private
as $$
begin
  if private.get_player_id_from_auth() is null then
    raise exception 'Not registered' using errcode = 'P0001';
  end if;
  -- A match has a handful of questions; anything past this is not the app.
  if cardinality(p_prediction_ids) > 50 then
    raise exception 'Too many predictions' using errcode = '22023';
  end if;

  if exists (
    select 1 from unnest(p_prediction_ids) as ids(id)
    where not private.can_view_prediction(ids.id)
  ) then
    raise exception 'Prediction not found' using errcode = 'P0002';
  end if;

  return coalesce((
    select json_agg(
      json_build_object('prediction_id', b.prediction_id, 'player_id', b.player_id)
      order by b.prediction_id, b.placed_at, b.player_id
    )
    from public.bets b
    where b.prediction_id = any(p_prediction_ids)
  ), '[]'::json);
end;
$$;
