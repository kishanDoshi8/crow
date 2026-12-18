-- This week's weekly top-ups paid to the caller, for a points card when the
-- app opens: one row per series, in rooms the caller is still in, newest
-- first, with the wallet's balance now. Callers: any signed-in player, for
-- their own top-ups only.
create or replace function public.get_my_topups()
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

  select coalesce(json_agg(json_build_object(
    'series_id', t.series_id,
    'series_title', s.title,
    'room_name', ro.name,
    'room_code', ro.room_code,
    'week_key', t.week_key,
    'amount', t.amount,
    'balance', w.balance,
    'paid_at', t.paid_at
  ) order by t.paid_at desc, s.title), '[]'::json)
  into v_result
  from public.series_topups t
  join public.series s on s.id = t.series_id
  join public.rooms ro on ro.id = s.room_id
  join public.room_members rm on rm.room_id = s.room_id and rm.player_id = v_player_id
  left join public.series_wallets w on w.series_id = t.series_id and w.player_id = v_player_id
  where t.player_id = v_player_id
    and t.week_key = private.current_week_key();

  return v_result;
end;
$$;
