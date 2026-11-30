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
