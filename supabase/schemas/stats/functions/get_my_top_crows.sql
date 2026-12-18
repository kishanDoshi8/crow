-- Top crow: for each series the caller plays in, who gained the most points
-- in the week that just ended, for a card in the recap. The week is the one
-- the latest Monday snapshot closed, and only while that snapshot is this
-- week's (so last week's top crow shows for a week, then goes). Counts
-- questions with a result settled that week, among current members; the top
-- crow needs more than 0 points (ties: more called, then who joined first).
-- Also the caller's own place that week (null if they picked nothing).
-- Names and points are what members already see on the standings.
-- Callers: any signed-in player, for the series in their own rooms.
create or replace function public.get_my_top_crows()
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
  v_result json;
begin
  v_player_id := private.get_player_id_from_auth();
  if v_player_id is null then
    return '[]'::json;
  end if;

  -- Week keys name the week a snapshot was taken in; it closes the 7 days
  -- before that week's Monday (as private.player_week reads them).
  v_week_end := to_date(v_week_key, 'IYYY"-W"IW')::timestamp at time zone 'UTC';
  v_week_start := v_week_end - interval '7 days';

  with my_series as (
    select s.id, s.title, ro.id as room_id, ro.room_code, ro.name as room_name
    from public.series s
    join public.rooms ro on ro.id = s.room_id
    join public.room_members rm on rm.room_id = s.room_id and rm.player_id = v_player_id
    where exists (
      select 1 from public.series_standing_snapshots ss
      where ss.series_id = s.id and ss.week_key = v_week_key
    )
  ),
  week_rows as (
    select
      ms.id as series_id,
      b.player_id,
      count(*)::int as picks,
      count(*) filter (where b.option_id = p.winning_option_id)::int as called,
      sum(coalesce(b.payout, 0) - b.amount)::int as net,
      min(m.joined_at) as joined_at
    from my_series ms
    join public.predictions p on p.series_id = ms.id
    join public.bets b on b.prediction_id = p.id
    join public.room_members m on m.room_id = p.room_id and m.player_id = b.player_id
    where p.status = 'revealed'
      and p.resolved_at >= v_week_start
      and p.resolved_at < v_week_end
    group by ms.id, b.player_id
  ),
  placed as (
    select w.*,
      row_number() over (
        partition by w.series_id
        order by w.net desc, w.called desc, w.joined_at asc
      )::int as place
    from week_rows w
  )
  select coalesce(json_agg(row_to_json(r) order by r.room_name, r.series_id), '[]'::json)
  into v_result
  from (
    select
      ms.id as series_id,
      ms.title as series_title,
      ms.room_id,
      ms.room_code,
      ms.room_name,
      v_week_key as week_key,
      (
        select count(distinct ss.week_key)::int
        from public.series_standing_snapshots ss
        where ss.series_id = ms.id
      ) as week_number,
      pl.username,
      top.net,
      top.called,
      top.picks,
      top.player_id = v_player_id as is_me,
      mine.place as my_place,
      mine.net as my_net
    from my_series ms
    join placed top on top.series_id = ms.id and top.place = 1 and top.net > 0
    join public.players pl on pl.id = top.player_id
    left join placed mine on mine.series_id = ms.id and mine.player_id = v_player_id
    order by ms.id
    limit 20
  ) r;

  return v_result;
end;
$$;
