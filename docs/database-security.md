# Database Security Rules

The browser talks to Postgres directly with the public anon key, so the database is the only thing keeping the scoreboard honest. These rules are enforced by `supabase/tests/security_hardening.sql`, which runs in CI.

## Writes

- The app never writes tables directly. Every change goes through a `security definer` RPC that checks who is calling.
- `anon` and `authenticated` have no `insert`, `update`, `delete` or `truncate` privilege on any public table or view.
- Don't add policies that allow writes (for example `for update using (user_id = auth.uid())`). Add or extend an RPC instead.

## Reads

- Logged-out users (`anon`) can't read any table or view. They can call three functions only: `log_app_event` (landing page analytics) and, for looking around public rooms read only, `get_explore_rooms` and `get_public_room`. `get_public_room` returns a listed, active room's questions (options, status, result and how many picks: no list of picks by player, and nothing that splits an open question's picks) and its series standings as display names and points, with no player ids; private, closed and unknown rooms all raise the same `P0002`, so a code can't be probed. Anything new a signed-out visitor can see goes through a function like these, never through a table grant or a policy for `anon`.
- Logged-in users can only read rows belonging to rooms they are a member of. Policies use the helpers in `private`: `is_room_member`, `can_view_prediction`, `can_view_series` and `shares_room_with`.
- Views must be created `with (security_invoker = true)`, otherwise they run as their owner and skip RLS.
- `players` is readable column by column. `player_token`, `user_id` and `last_visited_room_id` are never granted.
- Non-members see a room only through `get_room_by_code`, which returns just what the join screen needs, or, for a public room, through `get_public_room` (above).

## Realtime

- Database changes (`postgres_changes`) follow table RLS: a subscriber only gets rows they could read. Publishing a table (`_final/publications.sql`) adds nothing they couldn't already read.
- Broadcast and presence aren't table rows, so table RLS doesn't cover them. A channel that carries them must be private (`{ config: { private: true } }`) and gated by policies on `realtime.messages` (`_final/realtime_policies.sql`), checked by a `private` helper that requires room membership, like `private.can_use_pick_channel`.
- A broadcast payload carries nothing a member couldn't already read through a checked RPC, and the app trusts it for nothing: at most it triggers a refetch through the usual calls.
- `realtime.messages` is made by the Realtime service, so those policies are created only where it exists (not in CI's Postgres-only stack). Test the helper in pgTAP.

## Guests

People can play without an account through Supabase anonymous sign-ins. A guest gets the `authenticated` role like everyone else, so every rule for guests lives in SQL (`supabase/schemas/core/functions/guests.sql`), tested in `supabase/tests/guest_play.sql`:

- `private.is_guest()` says whether the caller is a guest. It reads `auth.users.is_anonymous`, not the JWT, so a guest who just saved their account isn't held back by a token that hasn't refreshed. `players.is_guest` marks a guest's player for checks about other people (set by `register_player`, cleared by `get_player` once the account is saved).
- A guest is only ever a plain player in a room: a trigger on `room_members` refuses any other role (`P0016`). That alone stops guests creating rooms (the creator is the owner), being made host or ref, or being handed a room.
- Every way into a room goes through `private.check_guest_can_join`: the room's `allow_guests` switch (owner only, on by default, `P0015`) and a cap of half the room's places for guests (`P0017`).
- Guests can't invite people, and nobody can invite a guest to a room they couldn't join (`invite_to_room`). Account deletion never hands a room to a guest.
- A new RPC that only players with an account should use calls `private.is_guest()` and raises `P0016`. Anything a guest does through a role they can't have (host, ref, owner) is already covered.

## Functions

- Function access is an allowlist in `supabase/schemas/_final/function_execute_grants.sql`. Supabase grants new public functions to `anon` and `authenticated` by default, and Postgres grants them to `PUBLIC`, so a new migration that creates a function must also revoke it:

  ```sql
  revoke execute on function public.my_function(uuid) from public, anon, authenticated;
  grant execute on function public.my_function(uuid) to authenticated; -- only if the app calls it
  ```

- When the app starts calling a new RPC, add it to the grants file and to the allowlist in `supabase/tests/security_hardening.sql`. The test fails if the two drift apart.
- Internal functions (stats, ratings, settlement) are called from inside other RPCs and need no grant.

## Points

- Points live in `series_wallets`, one row per player per series. `players.points_balance` and `points_in_escrow` are retired and stay at 0.
- RPCs that move points lock the wallet row (`select ... for update`) before checking the balance, and lock the prediction before changing its status.
- `series_wallets_escrow_within_balance` guarantees escrowed points never exceed the balance.
- Only `private.ensure_series_wallet` creates wallets and only `private.pay_series_topups` (the Monday cron job) adds top-ups.

## Running the tests

```bash
npx supabase@2.120.0 db start
npx supabase@2.120.0 test db
```
