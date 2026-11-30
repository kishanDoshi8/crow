-- ============================================================
-- Migration: player_theme
-- Description: Players can pick the app's colour theme in Settings, and it
--   follows them across devices. player_preferences gains a theme column
--   (default 'classic', limited to the themes the app ships), get_preferences
--   returns it, and the new set_theme RPC saves it. update_global_preferences
--   is unchanged, so the app that's live today keeps working.
-- ============================================================

alter table public.player_preferences
  add column if not exists theme text not null default 'classic';

alter table public.player_preferences
  drop constraint if exists player_preferences_theme_check;
alter table public.player_preferences
  add constraint player_preferences_theme_check
  check (theme in ('classic', 'harbour', 'deep_teal', 'electric_cyan', 'floodlight', 'rookery'));

create or replace function public.get_preferences(
  p_room_id uuid default null
)
returns json
language plpgsql
security definer
set search_path = public, private
as $$
declare
  v_player_id uuid;
  v_is_member boolean;
  v_global    public.player_preferences%rowtype;
  v_room      public.room_preferences%rowtype;
begin
  v_player_id := private.get_player_id_from_auth();

  if v_player_id is null then
    raise exception 'Player profile not found' using errcode = 'P0004';
  end if;

  if p_room_id is not null then
    select exists (
      select 1 from public.room_members
      where room_id = p_room_id and player_id = v_player_id
    ) into v_is_member;

    if not v_is_member then
      raise exception 'Access denied: you are not a member of this room' using errcode = 'P0011';
    end if;
  end if;

  insert into public.player_preferences (player_id)
  values (v_player_id)
  on conflict (player_id) do nothing;

  select * into v_global
  from public.player_preferences
  where player_id = v_player_id;

  if p_room_id is not null then
    select * into v_room
    from public.room_preferences
    where room_id = p_room_id and player_id = v_player_id;
  end if;

  return json_build_object(
    'room_id', p_room_id,
    'has_seen_how_to_play', v_global.has_seen_how_to_play,
    'has_seen_ratings_tip', v_global.has_seen_ratings_tip,
    'theme', v_global.theme,
    'global', json_build_object(
      'prediction_live',     v_global.prediction_live,
      'prediction_locked',   v_global.prediction_locked,
      'deadline_1h',         v_global.deadline_1h,
      'result_revealed',     v_global.result_revealed,
      'weekly_points_claim', v_global.weekly_points_claim,
      'result_needed',       v_global.result_needed,
      'dark_mode',           v_global.dark_mode,
      'sounds_enabled',      v_global.sounds_enabled
    ),
    'room_overrides', json_build_object(
      'prediction_live',     case when v_room.id is null then null else v_room.prediction_live end,
      'prediction_locked',   case when v_room.id is null then null else v_room.prediction_locked end,
      'deadline_1h',         case when v_room.id is null then null else v_room.deadline_1h end,
      'result_revealed',     case when v_room.id is null then null else v_room.result_revealed end,
      'weekly_points_claim', case when v_room.id is null then null else v_room.weekly_points_claim end,
      'result_needed',       case when v_room.id is null then null else v_room.result_needed end,
      'dark_mode',           case when v_room.id is null then null else v_room.dark_mode end,
      'sounds_enabled',      case when v_room.id is null then null else v_room.sounds_enabled end
    ),
    'effective', json_build_object(
      'prediction_live',     coalesce(v_room.prediction_live, v_global.prediction_live),
      'prediction_locked',   coalesce(v_room.prediction_locked, v_global.prediction_locked),
      'deadline_1h',         coalesce(v_room.deadline_1h, v_global.deadline_1h),
      'result_revealed',     coalesce(v_room.result_revealed, v_global.result_revealed),
      'weekly_points_claim', coalesce(v_room.weekly_points_claim, v_global.weekly_points_claim),
      'result_needed',       coalesce(v_room.result_needed, v_global.result_needed),
      'dark_mode',           coalesce(v_room.dark_mode, v_global.dark_mode),
      'sounds_enabled',      coalesce(v_room.sounds_enabled, v_global.sounds_enabled)
    )
  );
end;
$$;

-- Saves the caller's colour theme (Settings > Appearance). Any signed-in
-- player may call it for themselves; unknown theme names are refused.
-- The allowed names are also in the player_preferences theme check and in
-- apps/web/src/shared/lib/theme.ts: change all three together.
create or replace function public.set_theme(p_theme text)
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
    raise exception 'Player profile not found' using errcode = 'P0004';
  end if;

  if p_theme is null or p_theme not in (
    'classic', 'harbour', 'deep_teal', 'electric_cyan', 'floodlight', 'rookery'
  ) then
    raise exception 'Unknown theme' using errcode = '22023';
  end if;

  insert into public.player_preferences (player_id, theme)
  values (v_player_id, p_theme)
  on conflict (player_id) do update
    set theme = excluded.theme,
        updated_at = now();
end;
$$;

revoke execute on function public.get_preferences(uuid) from public, anon, authenticated;
grant execute on function public.get_preferences(uuid) to authenticated;
revoke execute on function public.set_theme(text) from public, anon, authenticated;
grant execute on function public.set_theme(text) to authenticated;
