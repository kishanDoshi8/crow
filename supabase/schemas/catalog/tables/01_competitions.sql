-- A real competition rooms can follow, e.g. the Premier League. One row per
-- competition, not per season: a room that follows it keeps following it
-- into the next season. Only active ones are synced and offered to rooms.
create table if not exists catalog.competitions (
  id uuid primary key default gen_random_uuid(),
  sport text not null check (sport in ('soccer', 'cricket')),
  name text not null check (char_length(btrim(name)) between 1 and 40),
  format text not null check (format in ('league', 'knockout', 'mixed')),
  -- How hosts browse it: a league, a cup, a tour between two countries, or a
  -- season of events with no home side (Formula 1).
  kind text not null default 'league' check (kind in ('league', 'cup', 'tour', 'season')),
  -- Where it's played, for grouping and search: "England", "Europe", or
  -- both countries of a tour ("New Zealand and India"). Null for none.
  region text,
  -- Where fixtures come from: the adapter in supabase/functions/sync-fixtures
  -- and that provider's id for the competition.
  provider text not null,
  provider_ref text not null,
  -- The season the provider is on now, e.g. "2026/27".
  current_season text,
  -- When it runs, where the provider says (tours and cups end; leagues
  -- roll into the next season). It drops out of Browse and the sync a week
  -- after it ends.
  starts_on date,
  ends_on date,
  active boolean not null default false,
  display_order smallint not null default 0,
  synced_at timestamptz,
  -- The last sync that failed for it, cleared by the next one that works.
  last_sync_error text,
  last_sync_error_at timestamptz,
  -- When Crow admins got a push about the current sync error, so a
  -- competition that keeps failing alerts once. Cleared with the error.
  sync_error_alerted_at timestamptz,
  created_at timestamptz not null default now(),
  -- The tag questions from it get in rooms, set by a platform admin (e.g.
  -- "Asia Cup" for a long tour name). Null: the name when it fits, else the
  -- sport (private.competition_tag).
  tag text check (tag is null or (tag = btrim(tag) and length(tag) between 1 and 24)),
  -- Filed away by a platform admin (and switched off): /admin lists it under
  -- Finished with the ones that have ended.
  archived_at timestamptz,
  -- Football only: Crow confirms a match's result itself once the feed's
  -- final score has held for 30 minutes and every question has a clear
  -- answer (private.auto_confirm_fixtures). A platform admin switches it
  -- off if the feed misbehaves; results then wait in /admin. Cricket is
  -- always confirmed by hand.
  auto_confirm_results boolean not null default true,
  unique (provider, provider_ref)
);
