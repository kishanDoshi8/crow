-- ============================================================
-- Migration: week_awards
-- Description: Adds get_series_week_awards, last week's playful awards in
-- a series (sharpshooter, biggest call, lone wolf, early bird) for the
-- recap and the standings. Read-only.
-- ============================================================

-- Last week's awards in a series, for a card in the recap and badges on the
-- standings. The week is the one the top crow covers: the 7 days before this
-- week's Monday, while that Monday's snapshot exists (null otherwise).
-- Questions with a result settled that week count; winners are current
-- members. Each award needs a minimum and is left out when nobody reaches
-- it; none at all unless 3 or more players picked that week.
--
--   sharpshooter: best share called (4+ picks, at least half called)
--   big_call:     the biggest multiple called (×3 or more), on which question
--   lone_wolf:    most picks as the only one on an option (3+ picking), 2+
--   early_bird:   first to pick most often (2+ picking), 2+
--
-- Ties go to more called, then who joined first. Only what members already
-- see once a question is revealed: picks, results and who picked first.
-- Callers: room members, for series in their rooms.
create or replace function public.get_series_week_awards(p_series_id uuid)
returns json
language plpgsql
stable
security definer
set search_path = public, private
as $$
declare
  v_player_id uuid;
  v_week_key text := private.current_week_key();
  v_week_end timestamptz;
  v_week_start timestamptz;
  v_awards json;
begin
  v_player_id := private.get_player_id_from_auth();
  if v_player_id is null then
    raise exception 'Not registered' using errcode = 'P0001';
  end if;
  if p_series_id is null or not private.can_view_series(p_series_id) then
    raise exception 'Series not found' using errcode = 'P0002';
  end if;
  if not exists (
    select 1 from public.series_standing_snapshots ss
    where ss.series_id = p_series_id and ss.week_key = v_week_key
  ) then
    return null;
  end if;

  v_week_end := to_date(v_week_key, 'IYYY"-W"IW')::timestamp at time zone 'UTC';
  v_week_start := v_week_end - interval '7 days';

  with week_picks as (
    select
      b.player_id,
      p.title,
      o.label,
      b.amount,
      b.payout,
      b.option_id = p.winning_option_id as called,
      count(*) over (partition by b.prediction_id) as pickers,
      count(*) over (partition by b.prediction_id, b.option_id) as on_option,
      row_number() over (partition by b.prediction_id order by b.placed_at, b.id) as pick_order
    from public.predictions p
    join public.bets b on b.prediction_id = p.id
    join public.prediction_options o on o.id = b.option_id
    where p.series_id = p_series_id
      and p.status = 'revealed'
      and p.resolved_at >= v_week_start
      and p.resolved_at < v_week_end
  ),
  stats as (
    select
      w.player_id,
      count(*)::int as picks,
      count(*) filter (where w.called)::int as called,
      count(*) filter (where w.on_option = 1 and w.pickers >= 3)::int as solo,
      count(*) filter (where w.pick_order = 1 and w.pickers >= 2)::int as firsts,
      min(m.joined_at) as joined_at
    from week_picks w
    join public.series s on s.id = p_series_id
    join public.room_members m on m.room_id = s.room_id and m.player_id = w.player_id
    group by w.player_id
  ),
  awards as (
    (
      select 1 as ord, 'sharpshooter' as award, st.player_id,
        json_build_object('called', st.called, 'picks', st.picks) as detail
      from stats st
      where st.picks >= 4 and st.called * 2 >= st.picks
      order by st.called::numeric / st.picks desc, st.called desc, st.joined_at
      limit 1
    )
    union all
    (
      select 2, 'big_call', w.player_id,
        json_build_object(
          'multiple', round(w.payout::numeric / w.amount, 1),
          'title', w.title,
          'label', w.label
        )
      from week_picks w
      join stats st on st.player_id = w.player_id
      where w.called and w.amount > 0 and w.payout::numeric / w.amount >= 3
      order by w.payout::numeric / w.amount desc, st.called desc, st.joined_at
      limit 1
    )
    union all
    (
      select 3, 'lone_wolf', st.player_id, json_build_object('count', st.solo)
      from stats st
      where st.solo >= 2
      order by st.solo desc, st.called desc, st.joined_at
      limit 1
    )
    union all
    (
      select 4, 'early_bird', st.player_id, json_build_object('count', st.firsts)
      from stats st
      where st.firsts >= 2
      order by st.firsts desc, st.called desc, st.joined_at
      limit 1
    )
  )
  select coalesce(json_agg(json_build_object(
      'award', a.award,
      'player_id', a.player_id,
      'username', pl.username,
      'is_me', a.player_id = v_player_id,
      'detail', a.detail
    ) order by a.ord), '[]'::json)
  into v_awards
  from awards a
  join public.players pl on pl.id = a.player_id
  where (select count(*) from stats) >= 3;

  return json_build_object(
    'series_id', p_series_id,
    'week_key', v_week_key,
    'awards', v_awards
  );
end;
$$;

revoke execute on function public.get_series_week_awards(uuid) from public, anon, authenticated;
grant execute on function public.get_series_week_awards(uuid) to authenticated;
