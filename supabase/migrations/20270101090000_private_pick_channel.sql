-- ============================================================
-- Migration: private_pick_channel
-- Description: A private Realtime channel per room for pick nudges
-- (topic 'picks:<room id>'). The app sends one after a pick so others'
-- "Who's in" refreshes live; only the room's members may listen or send.
-- Adds private.can_use_pick_channel and the policies on realtime.messages.
-- The room's existing public channel (database changes, which follow table
-- RLS) is unchanged, so the app that's live now keeps working.
-- The policies need realtime.messages, which the Realtime service creates;
-- where it doesn't exist yet the block skips them, so re-run this file there
-- once Realtime is set up. Check with:
--   select policyname from pg_policies
--   where schemaname = 'realtime' and tablename = 'messages';
-- ============================================================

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

revoke execute on function private.can_use_pick_channel(text) from public, anon, authenticated;
grant execute on function private.can_use_pick_channel(text) to authenticated;

-- Private Realtime channels. Broadcasts aren't rows in an app table, so
-- table RLS doesn't cover them: these policies on realtime.messages decide
-- who may join (read) and send on a private channel.
--
-- 'picks:<room id>': a room's members nudge each other that someone picked
-- (the payload is only the question's id). Only members can listen or send.
--
-- realtime.messages is made by the Realtime service, so a database without
-- it (CI's Postgres-only stack, the schema drift check) skips this.
do $$
begin
  if to_regclass('realtime.messages') is null then
    return;
  end if;

  drop policy if exists "pick_channel_read" on realtime.messages;
  create policy "pick_channel_read" on realtime.messages
    for select to authenticated
    using (
      realtime.messages.extension = 'broadcast'
      and private.can_use_pick_channel((select realtime.topic()))
    );

  drop policy if exists "pick_channel_send" on realtime.messages;
  create policy "pick_channel_send" on realtime.messages
    for insert to authenticated
    with check (
      realtime.messages.extension = 'broadcast'
      and private.can_use_pick_channel((select realtime.topic()))
    );
end $$;
