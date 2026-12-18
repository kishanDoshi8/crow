-- ============================================================
-- Migration: missed_week
-- Description: Adds get_my_missed_week, last week in a series for a player
-- who sat it out: what settled, the long shots, and what's open now. For
-- the recap's "what you missed" card. Read-only.
-- ============================================================

-- Last week in a series for a player who sat it out, for the recap's "what
-- you missed" card. The week is the one the top crow covers: the 7 days
-- before this week's Monday, while that Monday's snapshot exists.
--
--   settled:   questions with a winner revealed that week
--   picked:    how many of those the caller picked
--   open_now:  questions in the room open for picks the caller hasn't picked
--   questions: up to 3 they didn't pick, long shots first: the winner, how
--              many picked and called it, and the ×multiple callers got
--
-- Null when the caller isn't in the room or nothing settled that week. Only
-- what members already see on each question once it's revealed.
-- Callers: any signed-in player, for series in their own rooms.
create or replace function public.get_my_missed_week(p_series_id uuid)
returns json
language plpgsql
stable
security definer
set search_path = public, private
as $$
declare
  v_player_id uuid;
  v_room_id uuid;
  v_week_key text := private.current_week_key();
  v_week_end timestamptz;
  v_week_start timestamptz;
  v_settled integer;
  v_picked integer;
  v_open integer;
  v_questions json;
begin
  v_player_id := private.get_player_id_from_auth();
  if v_player_id is null then
    return null;
  end if;

  select s.room_id into v_room_id
  from public.series s
  join public.room_members rm on rm.room_id = s.room_id and rm.player_id = v_player_id
  where s.id = p_series_id
    and exists (
      select 1 from public.series_standing_snapshots ss
      where ss.series_id = s.id and ss.week_key = v_week_key
    );
  if v_room_id is null then
    return null;
  end if;

  v_week_end := to_date(v_week_key, 'IYYY"-W"IW')::timestamp at time zone 'UTC';
  v_week_start := v_week_end - interval '7 days';

  select
    count(*)::int,
    count(*) filter (where exists (
      select 1 from public.bets b where b.prediction_id = p.id and b.player_id = v_player_id
    ))::int
  into v_settled, v_picked
  from public.predictions p
  where p.series_id = p_series_id
    and p.status = 'revealed'
    and p.resolved_at >= v_week_start
    and p.resolved_at < v_week_end;

  if v_settled = 0 then
    return null;
  end if;

  select count(*)::int into v_open
  from public.predictions p
  where p.room_id = v_room_id
    and p.status = 'draft'
    and p.deadline > now()
    and not exists (
      select 1 from public.bets b where b.prediction_id = p.id and b.player_id = v_player_id
    );

  select coalesce(json_agg(json_build_object(
      'title', q.title, 'winning_label', q.winning_label, 'pickers', q.pickers,
      'called', q.called, 'multiple', q.multiple
    ) order by q.rn), '[]'::json)
  into v_questions
  from (
    select
      p.title,
      o.label as winning_label,
      count(b.id)::int as pickers,
      count(b.id) filter (where b.option_id = p.winning_option_id)::int as called,
      round(avg(b.payout::numeric / nullif(b.amount, 0)) filter (where b.option_id = p.winning_option_id), 1) as multiple,
      row_number() over (
        order by
          count(b.id) filter (where b.option_id = p.winning_option_id) > 0 desc,
          avg(b.payout::numeric / nullif(b.amount, 0)) filter (where b.option_id = p.winning_option_id) desc nulls last,
          count(b.id) desc,
          p.resolved_at,
          p.id
      ) as rn
    from public.predictions p
    join public.prediction_options o on o.id = p.winning_option_id
    left join public.bets b on b.prediction_id = p.id
    where p.series_id = p_series_id
      and p.status = 'revealed'
      and p.resolved_at >= v_week_start
      and p.resolved_at < v_week_end
      and not exists (
        select 1 from public.bets mine where mine.prediction_id = p.id and mine.player_id = v_player_id
      )
    group by p.id, p.title, o.label, p.resolved_at
    order by rn
    limit 3
  ) q;

  return json_build_object(
    'series_id', p_series_id,
    'week_key', v_week_key,
    'settled', v_settled,
    'picked', v_picked,
    'open_now', v_open,
    'questions', v_questions
  );
end;
$$;

revoke execute on function public.get_my_missed_week(uuid) from public, anon, authenticated;
grant execute on function public.get_my_missed_week(uuid) to authenticated;
