---
name: db-change
description: Required for every database change in Crow. Load it before editing anything under supabase/ (schemas, migrations, tests). Makes the change the way CI expects. Edits supabase/schemas, writes a matching migration, revokes and grants function access, adds a pgTAP test, then checks drift and regenerates types. Use for any new or changed table, column, function/RPC, policy, trigger, view or enum.
argument-hint: <what to change, e.g. "add a muted flag to room_members">
---

# db-change

Make this database change: **$ARGUMENTS**

The schema exists twice. `supabase/migrations/` is what actually runs.
`supabase/schemas/` is the readable copy, with one file per table, function,
policy set or trigger set. CI checks that the two match exactly, runs every
test in `supabase/tests/`, and enforces the security rules. Do every step
below; skipping one fails CI.

Before starting, read `docs/database-schema.md` and
`docs/database-security.md`. They are short, and they're the source of truth
if this file disagrees with them.

## 1. Plan the change

- Find the files that already define what you're changing:
  `grep -rn "<name>" supabase/schemas`. Schema areas are `core`, `catalog`,
  `predictions`, `talk`, `notifications`, `preferences`, `stats`,
  `activities` and `analytics`. Each has `tables/`, `functions/`,
  `policies/`, `triggers/` and `views/` as needed.
- Find the migration that last touched it (`grep -ln "<name>"
  supabase/migrations/*.sql | tail -3`) and read it, so you start from the
  current definition, not an old one.
- Check how the app uses it: `grep -rn "<name>" apps/web/src`.
- **If the Supabase MCP server is connected** (`mcp__supabase__*` tools;
  it's read-only and points at production), check the live state:
  - `list_migrations`: confirm production has applied every migration in
    the repo. If it's behind, say so: your migration will run after the
    pending ones.
  - `execute_sql` with **catalog queries only**, to see the live
    definition you're changing: `pg_get_functiondef('public.f(uuid)'::regprocedure)`,
    `pg_policies`, `information_schema.columns`, or grants via
    `has_table_privilege` and `has_function_privilege`. If it differs from
    `supabase/schemas/`, stop and report the drift before changing
    anything.
  - Never select from application tables: they hold real players' data.
    For a backfill that needs to know the data's shape, use
    `count(*)`-style aggregates only.

  If the tools aren't available, carry on from the files and note it in
  the report.
- Say what you'll change in one short list before you edit anything.

## 2. Edit `supabase/schemas/`

Make the schema files describe the database **as it will be after the
change**:

- **New table:** add `schemas/<area>/tables/<name>.sql`, **and** add its path
  to `schema_paths` in `supabase/config.toml`, after every table it
  references. Also add `schemas/<area>/policies/<name>_policies.sql`, which
  enables RLS, revokes everything from `anon` and revokes writes from
  `authenticated`. Copy the pattern of an existing policies file such as
  `core/policies/players_policies.sql`.
- **New or changed function:** one file per function in
  `schemas/<area>/functions/`, beginning with a comment saying what it does
  and who may call it.
- **Called by the app (an RPC):** add the `grant execute ... to authenticated`
  line to `schemas/_final/function_execute_grants.sql`.
- **Realtime:** if the table is published, add it to
  `schemas/_final/publications.sql`.

Don't edit `apps/web/src/shared/lib/supabase.types.ts` by hand. It is
generated in step 6, and a hook blocks hand edits.

## 3. Write the migration

**Don't use `npm run db:new`.** Migrations here are dated one per day at
09:00 and run ahead of the real date, so a current timestamp would sort
before the migrations that already exist. Name the new file after the
latest one instead:

Check the latest migration on **`origin/master`** (the PR base) as well as
locally: another PR may have taken the next date since this branch was cut.
Two migrations with the same date fail CI with `duplicate key value violates
unique constraint "schema_migrations_pkey"`.

```bash
git fetch origin master
{ ls supabase/migrations; git ls-tree --name-only origin/master supabase/migrations/ | xargs -n1 basename; } | sort | tail -1
```

New file: `supabase/migrations/<latest date + 1 day>090000_<snake_name>.sql`.

Start it with the same header the other migrations use:

```sql
-- ============================================================
-- Migration: <snake_name>
-- Description: <what changes and why, in plain sentences>
-- ============================================================
```

Rules:

- **Never edit a migration git already tracks**; it may already be applied
  in production. A hook blocks it. Fix mistakes with a new migration.
- Make the same change as step 2. For functions, paste the schema file's
  text as it is (`create or replace function ...`). If the signature changes,
  `drop function if exists` the old one first.
- Make it rerunnable where you can: `if not exists`, `drop ... if exists`,
  `create or replace`.
- **Every function the migration creates must be locked down** in the same
  migration (Postgres grants new functions to `PUBLIC`, and Supabase to
  `anon` and `authenticated`):

  ```sql
  revoke execute on function public.my_fn(uuid) from public, anon, authenticated;
  grant execute on function public.my_fn(uuid) to authenticated; -- only if the app calls it
  ```

- Changing a check constraint (for example an allowed-names list): drop it
  and re-add it, and keep every value existing rows still use.
- Data backfills belong in the migration. The drift check doesn't compare
  data.

## 4. Follow the security rules

Go through each of these for the change, and fix any that fail:

- [ ] The app never writes tables directly. Writes go through a
  `security definer` RPC with `set search_path = public, private` that
  checks the caller (`private.get_player_id_from_auth()`).
- [ ] No policy allows insert, update or delete. `anon` can read nothing.
  Reads are limited to the caller's rooms through `private.is_room_member`,
  `can_view_prediction`, `can_view_series` or `shares_room_with`.
- [ ] Views are created `with (security_invoker = true)`.
- [ ] Hidden `players` columns (`player_token`, `user_id`,
  `last_visited_room_id`) are never granted or returned.
- [ ] RPCs that move points lock the `series_wallets` row (`select ... for
  update`) before checking the balance.
- [ ] A new RPC the app calls is in **both**
  `schemas/_final/function_execute_grants.sql` and the `authenticated` list in
  `supabase/tests/security_hardening.sql` (section 2, kept in alphabetical
  order). An internal helper is in neither.

## 5. Add or extend a pgTAP test

- If `supabase/tests/<area>.sql` already covers the feature, extend it.
  Otherwise add a new file named after the feature.
- Copy the setup from a nearby test (for example
  `supabase/tests/room_invites.sql`): `begin;`, `create extension if not
  exists pgtap with schema extensions;`, `select plan(N);`, fake users in
  `auth.users`, `pg_temp.login(...)` to act as a user, and
  `select * from finish(); rollback;` at the end.
- Test what the change promises: the success path, at least one refusal
  (an outsider or the wrong role), and every edge case the RPC checks.
  Update `plan(N)` to match the number of tests.

## 6. Verify

Before pushing, and again whenever you merge `master` into the branch,
re-run the date check from step 3. If `master` now has a migration with the
same date, rename yours (`git mv`) to the next free date; that's safe while
it exists only on your branch.


With a local Supabase stack running (`supabase start` or `supabase db
start`, which needs Docker), run each of these and fix anything that fails:

```bash
npm run db:reset        # applies every migration to a fresh local database
```

```bash
supabase test db        # every file in supabase/tests
```

```bash
npm run db:drift        # supabase/schemas must match what the migrations built
```

Then regenerate the TypeScript types **from the local database** (`npm run
db:types` reads the linked production project, which doesn't have this
migration yet):

```bash
supabase gen types typescript --local > apps/web/src/shared/lib/supabase.types.ts
```

```bash
npm run typecheck && npm run lint
```

Update any app code the new types break, and use the new RPC through the
feature's hooks in `apps/web/src/features/<feature>/hooks`.

Then run the `rls-reviewer` agent on the diff. If the Supabase MCP server is
connected, it also checks the change against production's grants and
Supabase's security advisors.

The MCP server is read-only. **Never** use it to apply the migration or
change production. Migrations are applied to production by hand, before
a release is tagged (see `.github/workflows/release.yml`), so the migration
must also work with the frontend that's currently live.

If Docker isn't available (as in a cloud session), say clearly which of
these commands you couldn't run. CI runs the same checks on the pull
request, so the change isn't verified until they pass there.

## 7. Report

Finish with a short summary listing:

- the schema files and the migration you added or changed;
- the functions that were granted to `authenticated`, if any;
- the tests you added and their result;
- the drift and typecheck results, or which checks you couldn't run;
- what you checked on production, if the MCP server was connected, and the
  `rls-reviewer` result.
