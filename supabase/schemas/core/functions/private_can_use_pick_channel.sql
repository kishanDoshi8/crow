-- Whether the caller may use a room's private pick channel on Realtime
-- (topic 'picks:<room id>'): only that room's members. Called from the
-- policies on realtime.messages, as the connecting user. Any other topic,
-- or one that isn't a well-formed room id, is false rather than an error.
create or replace function private.can_use_pick_channel(p_topic text)
returns boolean
language plpgsql
stable
security definer
set search_path = public, private
as $$
begin
  if p_topic is null
    or p_topic !~* '^picks:[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$' then
    return false;
  end if;
  return coalesce(private.is_room_member(substr(p_topic, 7)::uuid), false);
end;
$$;
