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
