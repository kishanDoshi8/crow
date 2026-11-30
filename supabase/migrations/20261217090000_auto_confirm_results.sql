-- ============================================================
-- Migration: auto_confirm_results
-- Description: Football results confirm and reveal themselves. The fixture
-- sync records when the feed first gave a match's final score and when it
-- last gave the same score again; once the two are 30 minutes apart and
-- every question rooms have on the match has a clear answer, the 15-minute
-- results job confirms it as Crow, through the same path as an admin's
-- confirm (admin_confirm_fixture now calls private.confirm_fixture).
-- Confirmed-by-Crow is recorded (result_auto_confirmed, no
-- result_confirmed_by) and shown in /admin, where an admin can still fix
-- it. Cricket, typed scores, called-off matches, extras and unclear answers
-- stay with an admin. Each competition has a switch
-- (auto_confirm_results, on by default; admin_set_competition_auto_confirm).
-- Admin alerts no longer fire for results Crow is about to confirm.
-- ============================================================

alter table catalog.competitions
  add column if not exists auto_confirm_results boolean not null default true;

alter table catalog.fixtures
  add column if not exists result_final_at timestamptz,
  add column if not exists result_final_read_at timestamptz,
  add column if not exists result_auto_confirmed boolean not null default false;

-- Whether to ask the provider how a played match stands: rooms have
-- questions on it, it isn't confirmed or finished with a score (football
-- Crow confirms itself: a score that has held for 30 minutes), it should
-- be over by now (a T20 runs about 3.5 hours, an ODI 8, a Test up to five
-- days), and it wasn't checked too recently. Cricket costs one call per
-- match, so its checks are spaced out.
create or replace function private.fixture_result_due(p_fixture_id uuid)
returns boolean
language sql
stable
security definer
set search_path = public, private
as $$
  select exists (
    select 1
    from catalog.fixtures f
    join catalog.competitions c on c.id = f.competition_id
    cross join lateral (
      select
        case f.match_format
          when 't20' then interval '3 hours'
          when 'odi' then interval '7 hours'
          when 'test' then interval '60 hours'
          else interval '105 minutes'
        end as earliest,
        case f.match_format
          when 'test' then interval '7 days'
          when 'odi' then interval '3 days'
          when 't20' then interval '3 days'
          else interval '6 hours'
        end as latest,
        case f.match_format
          when 'test' then interval '6 hours'
          when 'odi' then interval '1 hour'
          when 't20' then interval '45 minutes'
          else interval '10 minutes'
        end as every
    ) w
    where f.id = p_fixture_id
      and f.result_confirmed_at is null
      -- Settled: football once it has a final score (one Crow confirms
      -- itself needs a second read of it 30 minutes on); cricket once the
      -- match's own page (match_info) has been read after it ended, since
      -- the series list carries the winner but not the toss or innings.
      and not (
        case
          when f.match_format is null then f.status = 'finished' and f.result is not null
            and (
              f.result_source is distinct from 'provider'
              or c.sport <> 'soccer'
              or not c.auto_confirm_results
              -- No first read recorded yet: not held.
              or coalesce(f.result_final_read_at >= f.result_final_at + interval '30 minutes', false)
            )
          else f.status in ('finished', 'abandoned', 'cancelled', 'postponed')
            and coalesce((f.result->>'detailed')::boolean, false)
        end
      )
      and f.kickoff_at between now() - w.latest and now() - w.earliest
      and (f.result_checked_at is null or f.result_checked_at < now() - w.every)
      and exists (
        select 1 from catalog.fixture_questions q
        join public.predictions p on p.fixture_question_id = q.id
        where q.fixture_id = f.id and p.status <> 'cancelled'
      )
  );
$$;

-- Saves one competition's fixtures from its provider. p_fixtures is an
-- array of
--   {"provider_ref": "...", "kickoff_at": "...", "status": "scheduled",
--    "matchday": 13, "round_label": "Matchweek 13", "stage_kind": "league",
--    "match_format": null, "label": null, "venue": null,
--    "home": {"provider_ref": "...", "name": "...", "short_name": "..."},
--    "away": {...}, "result": {...}}
-- (home and away null until known, result null until the end). Knockout
-- games played over two legs are told apart here: the earlier of two games
-- between the same teams in the same round is a first leg.
-- When a kickoff moves, room questions still open for picks that close at
-- the old kickoff (or their template's time before it, like a toss) move
-- with it; ones a host gave another deadline stay. A season list can carry
-- only some of a competition's matches (or one, from a result check):
-- matches left out are untouched.
-- Server only (service role).
create or replace function public.sync_competition_fixtures(
  p_provider     text,
  p_provider_ref text,
  p_season       text,
  p_fixtures     jsonb,
  -- Only a few matches (a result check): the competition's season list
  -- still needs its regular sync, so synced_at stays.
  p_partial      boolean default false
)
returns json
language plpgsql
security definer
set search_path = public, private
as $$
declare
  v_competition catalog.competitions%rowtype;
  v_item        jsonb;
  v_fixture_id  uuid;
  v_old_kickoff timestamptz;
  v_new_kickoff timestamptz;
  v_home_id     uuid;
  v_away_id     uuid;
  v_fixture_ids uuid[] := '{}';
  v_moved       int := 0;
  v_count       int;
  v_final       boolean;
begin
  select * into v_competition
  from catalog.competitions
  where provider = p_provider
    and provider_ref = p_provider_ref
  for update;

  if not found then
    raise exception 'Competition % from % not found', p_provider_ref, p_provider using errcode = 'P0002';
  end if;

  if p_fixtures is null or jsonb_typeof(p_fixtures) <> 'array' then
    raise exception 'Fixtures must be an array' using errcode = 'P0001';
  end if;

  -- Teams first, so fixtures can point at them.
  insert into catalog.teams (sport, provider, provider_ref, name, short_name)
  select distinct on (t.team->>'provider_ref')
    v_competition.sport,
    p_provider,
    t.team->>'provider_ref',
    btrim(t.team->>'name'),
    btrim(coalesce(nullif(btrim(t.team->>'short_name'), ''), t.team->>'name'))
  from (
    select f->'home' as team from jsonb_array_elements(p_fixtures) f
    union all
    select f->'away' from jsonb_array_elements(p_fixtures) f
  ) t
  where jsonb_typeof(t.team) = 'object'
    and nullif(t.team->>'provider_ref', '') is not null
    and nullif(btrim(t.team->>'name'), '') is not null
  on conflict (provider, provider_ref) do update
    set name = excluded.name,
        short_name = excluded.short_name,
        updated_at = now()
    where (catalog.teams.name, catalog.teams.short_name) is distinct from (excluded.name, excluded.short_name);

  for v_item in select f from jsonb_array_elements(p_fixtures) f
  loop
    v_new_kickoff := (v_item->>'kickoff_at')::timestamptz;
    -- A football final score from the feed: a read auto-confirm counts.
    v_final := nullif(v_item->>'match_format', '') is null
      and v_item->>'status' = 'finished'
      and jsonb_typeof(v_item->'result') = 'object';

    select id into v_home_id from catalog.teams
    where provider = p_provider and provider_ref = v_item->'home'->>'provider_ref';
    select id into v_away_id from catalog.teams
    where provider = p_provider and provider_ref = v_item->'away'->>'provider_ref';

    select id, kickoff_at into v_fixture_id, v_old_kickoff
    from catalog.fixtures
    where competition_id = v_competition.id
      and provider_ref = v_item->>'provider_ref'
    for update;

    if v_fixture_id is null then
      insert into catalog.fixtures (
        competition_id, provider_ref, season, matchday, round_label, stage_kind,
        match_format, label, venue,
        home_team_id, away_team_id, kickoff_at, status, result, result_source, synced_at,
        result_checked_at, result_final_at, result_final_read_at
      )
      values (
        v_competition.id,
        v_item->>'provider_ref',
        coalesce(nullif(v_item->>'season', ''), p_season),
        (v_item->>'matchday')::smallint,
        nullif(v_item->>'round_label', ''),
        v_item->>'stage_kind',
        nullif(v_item->>'match_format', ''),
        nullif(v_item->>'label', ''),
        nullif(v_item->>'venue', ''),
        v_home_id,
        v_away_id,
        v_new_kickoff,
        v_item->>'status',
        case when jsonb_typeof(v_item->'result') = 'object' then v_item->'result' end,
        case when jsonb_typeof(v_item->'result') = 'object' then 'provider' end,
        now(),
        -- A cricket series list isn't a result check (see below).
        case when v_new_kickoff < now() and (p_partial or nullif(v_item->>'match_format', '') is null) then now() end,
        case when v_final then now() end,
        case when v_final then now() end
      )
      returning id into v_fixture_id;
    else
      update catalog.fixtures
      set season = coalesce(nullif(v_item->>'season', ''), p_season),
          matchday = (v_item->>'matchday')::smallint,
          round_label = nullif(v_item->>'round_label', ''),
          stage_kind = v_item->>'stage_kind',
          match_format = nullif(v_item->>'match_format', ''),
          label = nullif(v_item->>'label', ''),
          venue = nullif(v_item->>'venue', ''),
          home_team_id = v_home_id,
          away_team_id = v_away_id,
          kickoff_at = v_new_kickoff,
          status = v_item->>'status',
          -- A result an admin set by hand wins over the feed. A list that
          -- carries no result (or a less detailed one, like a cricket
          -- series list without the toss) leaves a fuller one in place.
          result = case
            when result_source = 'manual' then result
            when coalesce(jsonb_typeof(v_item->'result'), '') <> 'object' then
              case when v_item->>'status' = 'scheduled' then null else result end
            when coalesce((result->>'detailed')::boolean, false)
              and not coalesce((v_item->'result'->>'detailed')::boolean, false) then result
            else v_item->'result'
          end,
          result_source = case
            when result_source = 'manual' then 'manual'
            when jsonb_typeof(v_item->'result') = 'object' then 'provider'
            when v_item->>'status' = 'scheduled' then null
            else result_source
          end,
          synced_at = now(),
          -- Football's season list carries results, so it counts as a check;
          -- a cricket series list doesn't (only match_info, a partial sync).
          result_checked_at = case
            when v_new_kickoff < now() and (p_partial or nullif(v_item->>'match_format', '') is null) then now()
            else result_checked_at
          end,
          -- Football: the first read of this final score stays while the
          -- feed keeps giving the same one; a new score starts over. Not
          -- final, or typed by an admin: nothing to count.
          result_final_at = case
            when result_source = 'manual' or not v_final then null
            when status = 'finished' and result_source = 'provider' and result = v_item->'result'
              then coalesce(result_final_at, now())
            else now()
          end,
          result_final_read_at = case
            when result_source = 'manual' or not v_final then null
            else now()
          end,
          updated_at = now()
      where id = v_fixture_id;

      if v_old_kickoff is distinct from v_new_kickoff and v_new_kickoff > now() then
        -- Picks close at kickoff: the room questions that close at the old
        -- kickoff follow it. Scheduled ones still go live before it.
        update public.predictions p
        set deadline = v_new_kickoff - m.before,
            opens_at = case
              when p.status = 'scheduled' and p.opens_at > v_new_kickoff - m.before - interval '5 minutes'
                then greatest(now(), v_new_kickoff - m.before - interval '5 minutes')
              else p.opens_at
            end,
            notified_1h = false
        from catalog.fixture_questions q
        left join catalog.question_templates t on t.id = q.template_id
        cross join lateral (select make_interval(mins => coalesce(t.close_minutes_before, 0)::int) as before) m
        where q.fixture_id = v_fixture_id
          and p.fixture_question_id = q.id
          and p.status in ('scheduled', 'draft')
          and p.deadline = v_old_kickoff - m.before
          and v_new_kickoff - m.before > now();
        get diagnostics v_count = row_count;
        v_moved := v_moved + v_count;
      end if;
    end if;

    v_fixture_ids := v_fixture_ids || v_fixture_id;
    v_fixture_id := null;
  end loop;

  -- Two-legged ties: the earlier game is a first leg (it can end in a
  -- draw and sends nobody through); the later one decides the tie.
  update catalog.fixtures f
  set stage_kind = 'first_leg'
  where f.id = any(v_fixture_ids)
    and f.stage_kind = 'knockout'
    and exists (
      select 1 from catalog.fixtures g
      where g.competition_id = f.competition_id
        and g.season = f.season
        and g.round_label is not distinct from f.round_label
        and g.home_team_id = f.away_team_id
        and g.away_team_id = f.home_team_id
        and g.kickoff_at > f.kickoff_at
    );

  -- Questions only matter for games still to come.
  perform private.refresh_fixture_questions(f.id)
  from catalog.fixtures f
  where f.id = any(v_fixture_ids)
    and f.status = 'scheduled'
    and f.kickoff_at > now();

  update catalog.competitions
  set current_season = coalesce(nullif(p_season, ''), current_season),
      synced_at = case when p_partial then synced_at else now() end,
      last_sync_error = null,
      last_sync_error_at = null,
      sync_error_alerted_at = null
  where id = v_competition.id;

  return json_build_object(
    'competition', v_competition.name,
    'fixtures', cardinality(v_fixture_ids),
    'moved_deadlines', v_moved
  );
end;
$$;

-- Confirms a match: p_outcomes gives every question rooms have from it its
-- answer, {"<fixture question id>": "<option key>" or "no_result"}. Crow
-- then reveals every linked room question that's locked. Confirming again
-- with different answers fixes the result in every room Crow revealed (a
-- room that revealed or fixed it by hand is left alone; so is one whose
-- series has finished). p_confirmed_by is the platform admin; null when
-- Crow confirms it itself (private.auto_confirm_fixtures). Called only by
-- admin_confirm_fixture and auto_confirm_fixtures, which check who's asking.
create or replace function private.confirm_fixture(
  p_fixture_id   uuid,
  p_outcomes     jsonb,
  p_confirmed_by uuid
)
returns json
language plpgsql
security definer
set search_path = public, private
as $$
declare
  v_question  record;
  v_value     text;
  v_changed   uuid[] := '{}';
  v_item      record;
  v_fixed     int := 0;
  v_not_fixed int := 0;
  v_revealed  int;
begin
  perform 1 from catalog.fixtures where id = p_fixture_id for update;
  if not found then
    raise exception 'Fixture not found' using errcode = 'P0002';
  end if;

  if p_outcomes is null or jsonb_typeof(p_outcomes) <> 'object' then
    raise exception 'Give an answer for each question' using errcode = 'P0001';
  end if;

  if exists (
    select 1 from jsonb_object_keys(p_outcomes) k
    where not exists (
      select 1 from catalog.fixture_questions q
      where q.fixture_id = p_fixture_id and q.id::text = k
    )
  ) then
    raise exception 'Those answers are for another match' using errcode = 'P0001';
  end if;

  for v_question in
    select q.id, q.title, q.options, q.outcome,
      exists (select 1 from public.predictions p where p.fixture_question_id = q.id and p.status <> 'cancelled') as in_play
    from catalog.fixture_questions q
    where q.fixture_id = p_fixture_id
    for update of q
  loop
    v_value := p_outcomes->>v_question.id::text;

    if v_value is null then
      if v_question.in_play then
        raise exception 'Give an answer for "%"', v_question.title using errcode = 'P0001';
      end if;
      continue;
    end if;

    if v_value <> 'no_result' and not exists (
      select 1 from jsonb_array_elements(v_question.options) o where o->>'key' = v_value
    ) then
      raise exception '"%" isn''t an answer to "%"', v_value, v_question.title using errcode = 'P0001';
    end if;

    if v_question.outcome is distinct from v_value then
      update catalog.fixture_questions
      set outcome = v_value, updated_at = now()
      where id = v_question.id;
      v_changed := v_changed || v_question.id;
    end if;
  end loop;

  update catalog.fixtures
  set result_confirmed_at = now(),
      result_confirmed_by = p_confirmed_by,
      result_auto_confirmed = p_confirmed_by is null,
      updated_at = now()
  where id = p_fixture_id;

  -- A changed answer: fix the rooms Crow revealed (and no host fixed since).
  for v_item in
    select p.id, p.room_id, p.status, p.winning_option_id, p.ratings_reversible, s.status as series_status, q.outcome,
      (select o.id from public.prediction_options o
       where o.prediction_id = p.id and o.option_key = q.outcome) as option_id
    from public.predictions p
    join catalog.fixture_questions q on q.id = p.fixture_question_id
    left join public.series s on s.id = p.series_id
    where q.id = any(v_changed)
      and p.status in ('revealed', 'no_result')
      and p.revealed_by_crow
      and p.corrected_by is null
    order by p.deadline, p.series_prediction_number, p.id
  loop
    if v_item.series_status is distinct from 'active'
      or (v_item.status = 'revealed' and not v_item.ratings_reversible)
      or (v_item.outcome <> 'no_result' and v_item.option_id is null)
    then
      v_not_fixed := v_not_fixed + 1;
      continue;
    end if;

    begin
      perform private.correct_prediction(
        v_item.id, v_item.room_id,
        case when v_item.outcome = 'no_result' then 'no_result' else 'win' end,
        v_item.option_id, null, null
      );
      v_fixed := v_fixed + 1;
    exception when sqlstate 'P0001' then
      -- Already that result (e.g. nobody picked the new winner either).
      null;
    end;
  end loop;

  v_revealed := private.reveal_confirmed_fixture_questions(p_fixture_id);

  return json_build_object(
    'fixture', private.admin_fixture_json(p_fixture_id),
    'revealed', v_revealed,
    'fixed', v_fixed,
    'not_fixed', v_not_fixed
  );
end;
$$;

-- Platform admins confirm a match, or fix one already confirmed (by an
-- admin or by Crow): see private.confirm_fixture.
create or replace function public.admin_confirm_fixture(
  p_fixture_id uuid,
  p_outcomes   jsonb
)
returns json
language plpgsql
security definer
set search_path = public, private
as $$
begin
  if not private.is_platform_admin() then
    raise exception 'Only platform admins can do this' using errcode = 'P0012';
  end if;

  return private.confirm_fixture(p_fixture_id, p_outcomes, private.get_player_id_from_auth());
end;
$$;

-- The answers Crow would confirm for a football match by itself, as
-- private.confirm_fixture takes them: one for every question rooms have
-- from it. Only when its competition has auto_confirm_results on, the feed
-- says it finished and gave the score (not an admin), and every one of
-- those questions' resolvers gives a clear answer. Null otherwise
-- (cricket, a typed or missing score, a called-off match, an extra or an
-- unclear question): an admin confirms it. Whether the score has held is
-- checked by the callers.
create or replace function private.fixture_auto_outcomes(p_fixture_id uuid)
returns jsonb
language plpgsql
stable
security definer
set search_path = public, private
as $$
declare
  v_question record;
  v_outcomes jsonb := '{}';
begin
  if not exists (
    select 1
    from catalog.fixtures f
    join catalog.competitions c on c.id = f.competition_id
    where f.id = p_fixture_id
      and c.sport = 'soccer'
      and c.auto_confirm_results
      and f.match_format is null
      and f.status = 'finished'
      and f.result_source = 'provider'
      and f.result is not null
  ) then
    return null;
  end if;

  for v_question in
    select q.id, q.options, private.fixture_question_outcome(q.id) as outcome
    from catalog.fixture_questions q
    where q.fixture_id = p_fixture_id
      and exists (
        select 1 from public.predictions p
        where p.fixture_question_id = q.id and p.status <> 'cancelled'
      )
  loop
    if v_question.outcome is null or not exists (
      select 1 from jsonb_array_elements(v_question.options) o where o->>'key' = v_question.outcome
    ) then
      return null;
    end if;
    v_outcomes := v_outcomes || jsonb_build_object(v_question.id::text, v_question.outcome);
  end loop;

  return nullif(v_outcomes, '{}'::jsonb);
end;
$$;

-- Whether Crow is about to confirm a match itself: it isn't confirmed,
-- Crow would (private.fixture_auto_outcomes), and the feed first gave its
-- final score under 90 minutes ago, so a second read 30 minutes on is
-- still expected. Past that, the score keeps changing or the feed stopped:
-- it's an admin's, and admin alerts include it.
create or replace function private.fixture_awaiting_auto_confirm(p_fixture_id uuid)
returns boolean
language sql
stable
security definer
set search_path = public, private
as $$
  select coalesce((
    select f.result_confirmed_at is null
      and f.result_final_at > now() - interval '90 minutes'
      and private.fixture_auto_outcomes(f.id) is not null
    from catalog.fixtures f
    where f.id = p_fixture_id
  ), false);
$$;

-- Confirms, as Crow, every football match whose final score the feed has
-- given twice, 30 minutes or more apart, and that private.
-- fixture_auto_outcomes answers in full. Same path as an admin's confirm
-- (private.confirm_fixture): one push per room, "Revealed by Crow", rooms
-- that revealed by hand and finished series left alone. An admin can still
-- fix it in /admin. Runs in the 15-minute results job. Returns how many
-- matches it confirmed.
create or replace function private.auto_confirm_fixtures()
returns integer
language plpgsql
security definer
set search_path = public, private
as $$
declare
  v_fixture  record;
  v_outcomes jsonb;
  v_count    int := 0;
begin
  for v_fixture in
    select f.id
    from catalog.fixtures f
    join catalog.competitions c on c.id = f.competition_id
    where f.result_confirmed_at is null
      and c.sport = 'soccer'
      and c.auto_confirm_results
      and f.match_format is null
      and f.status = 'finished'
      and f.result_source = 'provider'
      and f.result_final_read_at >= f.result_final_at + interval '30 minutes'
    order by f.kickoff_at
    for update of f skip locked
  loop
    v_outcomes := private.fixture_auto_outcomes(v_fixture.id);
    continue when v_outcomes is null;

    -- One match going wrong doesn't hold up the others; it stays for an
    -- admin.
    begin
      perform private.confirm_fixture(v_fixture.id, v_outcomes, null);
      v_count := v_count + 1;
    exception when others then
      raise warning 'Auto-confirm of fixture % failed: %', v_fixture.id, sqlerrm;
    end;
  end loop;

  return v_count;
end;
$$;

-- Platform admins switch auto-confirm on or off for a football competition
-- (say, its feed gives wrong scores). Off, its results wait in /admin.
create or replace function public.admin_set_competition_auto_confirm(
  p_competition_id uuid,
  p_auto_confirm   boolean
)
returns json
language plpgsql
security definer
set search_path = public, private
as $$
begin
  if not private.is_platform_admin() then
    raise exception 'Only platform admins can do this' using errcode = 'P0012';
  end if;

  if p_auto_confirm is null then
    raise exception 'Say on or off' using errcode = 'P0001';
  end if;

  update catalog.competitions
  set auto_confirm_results = p_auto_confirm
  where id = p_competition_id;
  if not found then
    raise exception 'Competition not found' using errcode = 'P0002';
  end if;

  return json_build_object('id', p_competition_id, 'auto_confirm', p_auto_confirm);
end;
$$;

-- Cron, every 15 minutes: while a match that rooms have questions on is
-- likely over but has no final score yet (or, for football Crow confirms
-- itself, no second read of it), asks for a fixture sync; confirms the
-- football results that have held; and reveals confirmed questions that
-- have locked since.
create or replace function private.run_fixture_results()
returns void
language plpgsql
security definer
set search_path = public, private
as $$
begin
  -- One request for all of them: the sync function fetches what's due
  -- (get_fixture_result_targets), and syncs season lists only as often as
  -- each provider allows.
  if exists (
    select 1
    from catalog.fixtures f
    join catalog.competitions c on c.id = f.competition_id and c.active
    where f.result_confirmed_at is null
      and f.kickoff_at between now() - interval '7 days' and now() - interval '105 minutes'
      and private.fixture_result_due(f.id)
  ) then
    perform private.request_fixture_sync();
  end if;

  perform private.auto_confirm_fixtures();

  perform private.reveal_confirmed_fixture_questions();

  -- Tell Crow admins about results that need them and syncs that failed.
  perform private.send_admin_alerts();
end;
$$;

-- A fixture as /admin shows it, with the questions rooms have from it:
-- each with its options, the suggested answer, the confirmed one, and how
-- its room questions stand.
create or replace function private.admin_fixture_json(p_fixture_id uuid)
returns json
language sql
stable
security definer
set search_path = public, private
as $$
  select json_build_object(
    'id', f.id,
    'competition_name', c.name,
    'round_label', f.round_label,
    'kickoff_at', f.kickoff_at,
    'status', f.status,
    'home', h.short_name,
    'away', a.short_name,
    'sport', c.sport,
    'format', f.match_format,
    'label', f.label,
    'result', f.result,
    'result_source', f.result_source,
    'confirmed_at', f.result_confirmed_at,
    'confirmed_by', (select username from public.players where id = f.result_confirmed_by),
    -- Confirmed by Crow from the feed, not by an admin.
    'auto_confirmed', f.result_auto_confirmed,
    -- Not confirmed yet, but Crow will once the score has held.
    'auto_confirm_pending', private.fixture_awaiting_auto_confirm(f.id),
    'questions', (
      select coalesce(json_agg(json_build_object(
        'id', q.id,
        'title', q.title,
        'options', q.options,
        'suggested', private.fixture_question_outcome(q.id),
        'outcome', q.outcome,
        'rooms', s.rooms,
        'waiting', s.waiting,
        'by_crow', s.by_crow,
        'by_hand', s.by_hand
      ) order by q.display_order, q.created_at), '[]'::json)
      from catalog.fixture_questions q
      cross join lateral (
        select
          count(distinct p.room_id)::int as rooms,
          count(*) filter (where p.status in ('draft', 'locked'))::int as waiting,
          count(*) filter (where p.status in ('revealed', 'no_result') and p.revealed_by_crow)::int as by_crow,
          count(*) filter (where p.status in ('revealed', 'no_result') and not p.revealed_by_crow)::int as by_hand
        from public.predictions p
        where p.fixture_question_id = q.id
          and p.status <> 'cancelled'
      ) s
      where q.fixture_id = f.id
        and (s.rooms > 0 or q.outcome is not null)
    )
  )
  from catalog.fixtures f
  join catalog.competitions c on c.id = f.competition_id
  left join catalog.teams h on h.id = f.home_team_id
  left join catalog.teams a on a.id = f.away_team_id
  where f.id = p_fixture_id;
$$;

-- Every competition, on or off, with how many rooms follow it.
create or replace function public.admin_get_competitions()
returns json
language plpgsql
stable
security definer
set search_path = public, private
as $$
begin
  if not private.is_platform_admin() then
    raise exception 'Only platform admins can do this' using errcode = 'P0012';
  end if;

  return (
    select coalesce(json_agg(json_build_object(
      'id', c.id,
      'name', c.name,
      -- The tag its questions get, and whether an admin set it.
      'tag', private.competition_tag(c.tag, c.name, c.sport),
      'tag_is_custom', c.tag is not null,
      'archived_at', c.archived_at,
      'sport', c.sport,
      'provider', c.provider,
      'provider_ref', c.provider_ref,
      'kind', c.kind,
      'starts_on', c.starts_on,
      'ends_on', c.ends_on,
      'region', c.region,
      'season', c.current_season,
      'active', c.active,
      -- Football: Crow confirms results whose score holds.
      'auto_confirm', c.auto_confirm_results,
      'synced_at', c.synced_at,
      'last_sync_error', c.last_sync_error,
      'last_sync_error_at', c.last_sync_error_at,
      'rooms', (select count(*)::int from public.room_competitions rc where rc.competition_id = c.id),
      'upcoming', (
        select count(*)::int from catalog.fixtures f
        where f.competition_id = c.id and f.status = 'scheduled' and f.kickoff_at > now()
      )
    -- Current first: leagues (no dates), then series newest first; then the
    -- finished ones (ended or archived), latest first.
    ) order by
      -- coalesce: no end date means not over (a null would sort last).
      (c.archived_at is not null or coalesce(c.ends_on < current_date, false)),
      c.starts_on desc nulls first,
      c.display_order,
      c.name
    ), '[]'::json)
    from catalog.competitions c
  );
end;
$$;

-- What admins haven't been told yet, without telling them: the pushes it
-- would send ('title', 'body') and what they're about. Empty arrays when
-- there's nothing new.
create or replace function private.admin_alerts()
returns json
language sql
stable
security definer
set search_path = public, private
as $$
  with ready as (
    -- Played matches rooms have questions on that an admin can confirm:
    -- there's a score, or the match didn't happen (as /admin's isReady).
    -- Not one Crow is about to confirm itself.
    select f.id, f.kickoff_at, f.admin_alerted_at, f.admin_reminded_at,
      coalesce(h.name, 'Home') || ' vs ' || coalesce(a.name, 'Away') as title
    from catalog.fixtures f
    left join catalog.teams h on h.id = f.home_team_id
    left join catalog.teams a on a.id = f.away_team_id
    where f.result_confirmed_at is null
      and f.kickoff_at < now()
      and (f.result is not null or f.status in ('postponed', 'abandoned', 'cancelled'))
      and exists (
        select 1 from catalog.fixture_questions q
        join public.predictions p on p.fixture_question_id = q.id
        where q.fixture_id = f.id and p.status <> 'cancelled'
      )
      and not private.fixture_awaiting_auto_confirm(f.id)
  ),
  fresh as (
    select * from ready where admin_alerted_at is null order by kickoff_at
  ),
  overdue as (
    select * from ready
    where admin_alerted_at < now() - interval '6 hours' and admin_reminded_at is null
    order by kickoff_at
  ),
  failing as (
    select c.id, c.name, c.last_sync_error
    from catalog.competitions c
    where c.active
      and c.last_sync_error is not null
      and c.sync_error_alerted_at is null
    order by c.name
  ),
  counts as (
    select
      (select count(*)::int from fresh) as fresh,
      (select count(*)::int from overdue) as overdue,
      (select count(*)::int from failing) as failing,
      (select title from fresh limit 1) as first_fresh,
      (select title from overdue limit 1) as first_overdue,
      (select name from failing limit 1) as first_failing,
      (select last_sync_error from failing limit 1) as first_error
  )
  select json_build_object(
    'fresh_fixture_ids', coalesce((select json_agg(id) from fresh), '[]'::json),
    'overdue_fixture_ids', coalesce((select json_agg(id) from overdue), '[]'::json),
    'failing_competition_ids', coalesce((select json_agg(id) from failing), '[]'::json),
    'pushes', (
      select coalesce(json_agg(p), '[]'::json)
      from (
        -- Results: one push for what's new, mentioning what's overdue.
        select json_build_object(
          'title', '⏳ Results to confirm',
          'body',
            case
              when c.fresh = 1 then c.first_fresh || ' is ready to confirm.'
              when c.fresh > 1 then c.first_fresh || ' and ' || (c.fresh - 1) || ' more are ready to confirm.'
              when c.overdue = 1 then c.first_overdue || ' has waited over 6 hours.'
              else c.overdue || ' results have waited over 6 hours.'
            end
            || case
              when c.fresh > 0 and c.overdue > 0
                then ' ' || c.overdue || ' older ' || case when c.overdue = 1 then 'one is' else 'ones are' end || ' still waiting.'
              else ''
            end
        ) as p
        from counts c
        where c.fresh > 0 or c.overdue > 0

        union all

        -- Sync: the error itself for one competition, the names for more.
        select json_build_object(
          'title', case when c.failing = 1 then 'Sync failed: ' || c.first_failing else c.failing || ' competitions failed to sync' end,
          'body',
            case
              when c.failing = 1 then c.first_error
              else (select string_agg(name, ', ') from failing) || '. Details in /admin.'
            end
        )
        from counts c
        where c.failing > 0
      ) x
    )
  )
  from counts;
$$;

revoke execute on function private.confirm_fixture(uuid, jsonb, uuid) from public, anon, authenticated;
revoke execute on function private.fixture_auto_outcomes(uuid) from public, anon, authenticated;
revoke execute on function private.fixture_awaiting_auto_confirm(uuid) from public, anon, authenticated;
revoke execute on function private.auto_confirm_fixtures() from public, anon, authenticated;
revoke execute on function public.admin_set_competition_auto_confirm(uuid, boolean) from public, anon, authenticated;
grant execute on function public.admin_set_competition_auto_confirm(uuid, boolean) to authenticated;
