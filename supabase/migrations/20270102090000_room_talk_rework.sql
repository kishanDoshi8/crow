-- ============================================================
-- Migration: room_talk_rework
-- Description: Room talk catches up with how a question plays now. Phrases
-- can target where a player stands: alone on their pick, with the crowd or
-- without a pick once picks lock, and called it alone at the result
-- (private.talk_audiences). One squawk per stage instead of three per
-- question, so the flip and the result each get a say. Once the result is
-- in, squawks posted before it carry a receipt: aged well or aged badly.
-- Refreshes the phrases: a set for people who missed it, sets for each
-- stance, Bold call moves to after the flip, the winners' Eat crow retires.
-- Posts now record their stage.
-- ============================================================

-- Each post keeps the stage it was posted at, so the one-per-stage limit and
-- receipts don't shift when a phrase moves (as Bold call does below).
alter table public.prediction_posts add column if not exists stage text
  check (stage in ('open', 'locked', 'result', 'void'));
update public.prediction_posts p set stage = ph.stage
from public.talk_phrases ph
where ph.id = p.phrase_id and p.stage is null;
alter table public.prediction_posts alter column stage set not null;

-- Who a phrase is for: the new stances join any, winner and loser.
alter table public.talk_phrases drop constraint if exists talk_phrases_audience_check;
alter table public.talk_phrases add constraint talk_phrases_audience_check
  check (audience in ('any', 'winner', 'loser', 'alone', 'crowd', 'sideline', 'called_alone'));

-- Which Room talk phrase audiences a player is in on a prediction right now
-- (see talk_phrases.audience). Internal: called by get_prediction_talk and
-- post_prediction_phrase, which check the caller can see the prediction.
-- Everyone is in 'any'. Once picks lock: 'sideline' without a pick, 'alone'
-- when nobody else picked the same option, 'crowd' when their option has
-- the most picks (tied counts too). Once revealed: 'winner' or 'loser', and
-- 'called_alone' for the only one who called it; 'sideline' without a pick.
create or replace function private.talk_audiences(
  p_prediction_id uuid,
  p_player_id uuid
)
returns text[]
language plpgsql
stable
security definer
set search_path = public, private
as $$
declare
  v_prediction public.predictions%rowtype;
  v_my_option uuid;
  v_mine int;
  v_most int;
  v_audiences text[] := array['any'];
begin
  select * into v_prediction from public.predictions where id = p_prediction_id;
  if not found or v_prediction.status not in ('locked', 'revealed') then
    return v_audiences;
  end if;

  select b.option_id into v_my_option
  from public.bets b
  where b.prediction_id = p_prediction_id and b.player_id = p_player_id;

  if v_my_option is null then
    return array_append(v_audiences, 'sideline');
  end if;

  select count(*)::int into v_mine
  from public.bets b
  where b.prediction_id = p_prediction_id and b.option_id = v_my_option;

  select max(t.n) into v_most
  from (
    select count(*)::int as n
    from public.bets b
    where b.prediction_id = p_prediction_id
    group by b.option_id
  ) t;

  if v_prediction.status = 'locked' then
    if v_mine = 1 then
      v_audiences := array_append(v_audiences, 'alone');
    elsif v_mine = v_most then
      v_audiences := array_append(v_audiences, 'crowd');
    end if;
  elsif v_my_option = v_prediction.winning_option_id then
    v_audiences := array_append(v_audiences, 'winner');
    if v_mine = 1 then
      v_audiences := array_append(v_audiences, 'called_alone');
    end if;
  else
    v_audiences := array_append(v_audiences, 'loser');
  end if;

  return v_audiences;
end;
$$;

revoke execute on function private.talk_audiences(uuid, uuid) from public, anon, authenticated;

-- Everything the Room talk section shows for one prediction: reaction counts
-- and the caller's own, the posts (newest first), and the phrases the caller
-- can post now: the stage's phrases for everyone, plus those for where the
-- caller stands (private.talk_audiences), theirs first. One post per stage:
-- my_post_count counts the caller's posts at this stage. Once revealed, posts
-- made before the result carry a receipt: 'aged_well' if the poster called
-- it, 'aged_badly' if they missed it (none for people without a pick).
create or replace function public.get_prediction_talk(
  p_prediction_id uuid
)
returns json
language plpgsql
stable
security definer
set search_path = public, private
as $$
declare
  v_player_id uuid;
  v_prediction public.predictions%rowtype;
  v_stage text;
  v_audience text;
  v_audiences text[];
  v_my_option uuid;
begin
  v_player_id := private.get_player_id_from_auth();

  select * into v_prediction from public.predictions where id = p_prediction_id;
  if not found or not private.can_view_prediction(p_prediction_id) then
    raise exception 'Prediction not found' using errcode = 'P0002';
  end if;

  v_stage := private.talk_stage(v_prediction.status);

  select b.option_id into v_my_option
  from public.bets b
  where b.prediction_id = p_prediction_id
    and b.player_id = v_player_id;

  v_audience := case
    when v_prediction.status <> 'revealed' or v_my_option is null then null
    when v_my_option = v_prediction.winning_option_id then 'winner'
    else 'loser'
  end;
  v_audiences := private.talk_audiences(p_prediction_id, v_player_id);

  return json_build_object(
    'stage', v_stage,
    'audience', v_audience,
    'audiences', to_json(v_audiences),
    'post_limit', 1,
    'my_reaction', (
      select r.reaction from public.prediction_reactions r
      where r.prediction_id = p_prediction_id and r.player_id = v_player_id
    ),
    'reactions', coalesce((
      select json_agg(json_build_object('reaction', t.reaction, 'count', t.n) order by t.n desc, t.reaction)
      from (
        select r.reaction, count(*)::int as n
        from public.prediction_reactions r
        where r.prediction_id = p_prediction_id
        group by r.reaction
      ) t
    ), '[]'::json),
    'my_post_count', (
      select count(*)::int from public.prediction_posts p
      where p.prediction_id = p_prediction_id
        and p.player_id = v_player_id
        and p.stage = v_stage
    ),
    'posts', coalesce((
      select json_agg(json_build_object(
        'id', p.id,
        'player_id', p.player_id,
        'username', pl.username,
        'kind', p.kind,
        'text', ph.text,
        'created_at', p.created_at,
        'receipt', case
          when v_prediction.status <> 'revealed'
            or p.stage not in ('open', 'locked')
            or b.option_id is null then null
          when b.option_id = v_prediction.winning_option_id then 'aged_well'
          else 'aged_badly'
        end
      ) order by p.created_at desc, p.id desc)
      from public.prediction_posts p
      join public.players pl on pl.id = p.player_id
      left join public.talk_phrases ph on ph.id = p.phrase_id
      left join public.bets b on b.prediction_id = p.prediction_id and b.player_id = p.player_id
      where p.prediction_id = p_prediction_id
    ), '[]'::json),
    'phrases', coalesce((
      select json_agg(json_build_object(
        'id', ph.id,
        'text', ph.text,
        'audience', ph.audience,
        'posted', exists (
          select 1 from public.prediction_posts p
          where p.prediction_id = p_prediction_id
            and p.player_id = v_player_id
            and p.phrase_id = ph.id
        )
      ) order by
          array_position(array['called_alone', 'winner', 'loser', 'alone', 'crowd', 'sideline', 'any'], ph.audience),
          ph.sort_order, ph.id)
      from public.talk_phrases ph
      where ph.active
        and ph.stage = v_stage
        and ph.audience = any(v_audiences)
    ), '[]'::json)
  );
end;
$$;

-- Post a preset phrase to a prediction's room talk: one that fits its stage
-- and where the caller stands (private.talk_audiences), each phrase once,
-- one per person per stage.
create or replace function public.post_prediction_phrase(
  p_prediction_id uuid,
  p_phrase_id smallint
)
returns json
language plpgsql
security definer
set search_path = public, private
as $$
declare
  v_player_id uuid;
  v_prediction public.predictions%rowtype;
  v_phrase public.talk_phrases%rowtype;
  v_post public.prediction_posts%rowtype;
begin
  v_player_id := private.get_player_id_from_auth();

  select * into v_prediction from public.predictions where id = p_prediction_id;
  if not found or not private.can_view_prediction(p_prediction_id) then
    raise exception 'Prediction not found' using errcode = 'P0002';
  end if;

  if v_prediction.status = 'scheduled' then
    raise exception 'It isn''t live yet' using errcode = 'P0001';
  end if;

  select * into v_phrase from public.talk_phrases where id = p_phrase_id and active;
  if not found or v_phrase.stage <> private.talk_stage(v_prediction.status) then
    raise exception 'That phrase isn''t available now' using errcode = 'P0001';
  end if;

  if not (v_phrase.audience = any(private.talk_audiences(p_prediction_id, v_player_id))) then
    raise exception 'That phrase isn''t available now' using errcode = 'P0001';
  end if;

  -- One post at a time per person and prediction, so the limit holds.
  perform pg_advisory_xact_lock(hashtextextended(p_prediction_id::text || v_player_id::text, 0));

  if exists (
    select 1 from public.prediction_posts
    where prediction_id = p_prediction_id
      and player_id = v_player_id
      and phrase_id = p_phrase_id
  ) then
    raise exception 'You''ve already said that one' using errcode = 'P0001';
  end if;

  if exists (
    select 1 from public.prediction_posts p
    where p.prediction_id = p_prediction_id
      and p.player_id = v_player_id
      and p.stage = v_phrase.stage
  ) then
    raise exception 'You''ve had your say at this stage' using errcode = 'P0001';
  end if;

  insert into public.prediction_posts (prediction_id, room_id, player_id, kind, phrase_id, stage)
  values (p_prediction_id, v_prediction.room_id, v_player_id, 'phrase', p_phrase_id, v_phrase.stage)
  returning * into v_post;

  return json_build_object(
    'id', v_post.id,
    'text', v_phrase.text,
    'created_at', v_post.created_at
  );
end;
$$;

-- ------------------------------------------------------------
-- The phrases. Earlier posts keep their text: phrases are switched off or
-- moved, never deleted.
-- ------------------------------------------------------------

-- Picks are hidden while open, so there's nothing to call bold until the flip.
update public.talk_phrases set stage = 'locked', sort_order = 5
where stage = 'open' and audience = 'any' and text = 'Bold call';

-- "Eat crow" is for your own miss (VOICE.md), not something to tell others.
update public.talk_phrases set active = false
where stage = 'result' and audience = 'winner' and text = 'Eat crow';

-- These were everyone's, but only fit someone who missed it.
update public.talk_phrases set audience = 'loser', sort_order = 2
where stage = 'result' and audience = 'any' and text = 'Robbed';
update public.talk_phrases set audience = 'loser', sort_order = 3
where stage = 'result' and audience = 'any' and text = 'Next one''s mine';

insert into public.talk_phrases (stage, audience, text, sort_order)
select v.stage, v.audience, v.text, v.sort_order
from (values
  ('open', 'any', 'Gut feeling', 6),
  ('open', 'any', 'Could go either way', 7),
  ('locked', 'any', 'Interesting picks', 6),
  ('locked', 'alone', 'Out on my own, no regrets', 1),
  ('locked', 'alone', 'Just me then', 2),
  ('locked', 'alone', 'You''ll see', 3),
  ('locked', 'crowd', 'Safety in numbers', 1),
  ('locked', 'crowd', 'Crowd''s not wrong', 2),
  ('locked', 'sideline', 'Watching from the sidelines', 1),
  ('locked', 'sideline', 'Popcorn ready', 2),
  ('result', 'called_alone', 'Saw it alone', 1),
  ('result', 'called_alone', 'Nobody believed me', 2),
  ('result', 'loser', 'Time to eat crow', 1),
  ('result', 'loser', 'Gutted', 4),
  ('result', 'sideline', 'Glad I sat that out', 1),
  ('void', 'any', 'Next time then', 3)
) as v(stage, audience, text, sort_order)
where not exists (
  select 1 from public.talk_phrases ph
  where ph.stage = v.stage and ph.audience = v.audience and ph.text = v.text
);
