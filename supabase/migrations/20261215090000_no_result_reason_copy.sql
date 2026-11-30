-- ============================================================
-- Migration: no_result_reason_copy
-- Description: The default reasons saved when a question ends with no result
--   are shown to players, so they follow VOICE.md (no "bet", no "refunded"):
--     "Nobody made a pick."
--     "Only one option was picked. Everyone got their points back."
--     "Nobody picked the winning option. Everyone got their points back."
--   plan_settlement is otherwise unchanged. Questions that already ended, and
--   the room activity entries about them, get the new wording wherever the
--   saved reason is exactly one of the old defaults. Reasons a host typed are
--   left alone.
-- ============================================================

create or replace function private.plan_settlement(
  p_prediction_id uuid,
  p_outcome text,
  p_winning_option_id uuid,
  p_no_result_reason text
)
returns table (
  status text,
  winning_option_id uuid,
  no_result_reason text
)
language plpgsql
stable
set search_path = public, private
as $$
declare
  v_bet_count integer;
  v_sides integer;
  v_winner_total integer;
  v_reason text := nullif(btrim(coalesce(p_no_result_reason, '')), '');
begin
  if p_outcome in ('no_result', 'cancel') then
    return query select
      case when p_outcome = 'cancel' then 'cancelled' else 'no_result' end,
      null::uuid,
      v_reason;
    return;
  end if;

  if p_outcome <> 'win' then
    raise exception 'Invalid outcome. Must be win, no_result, or cancel.' using errcode = 'P0001';
  end if;

  if p_winning_option_id is null then
    raise exception 'p_winning_option_id is required for a win outcome' using errcode = 'P0001';
  end if;

  if not exists (
    select 1 from public.prediction_options
    where id = p_winning_option_id
      and prediction_id = p_prediction_id
  ) then
    raise exception 'Winning option does not belong to this prediction' using errcode = 'P0008';
  end if;

  select
    count(*)::int,
    count(distinct b.option_id)::int,
    coalesce(sum(b.amount) filter (where b.option_id = p_winning_option_id), 0)::int
  into v_bet_count, v_sides, v_winner_total
  from public.bets b
  where b.prediction_id = p_prediction_id;

  if v_bet_count = 0 then
    return query select 'no_result'::text, p_winning_option_id,
      coalesce(v_reason, 'Nobody made a pick.');
  elsif v_sides < 2 then
    return query select 'no_result'::text, p_winning_option_id,
      coalesce(v_reason, 'Only one option was picked. Everyone got their points back.');
  elsif v_winner_total = 0 then
    return query select 'no_result'::text, p_winning_option_id,
      coalesce(v_reason, 'Nobody picked the winning option. Everyone got their points back.');
  else
    return query select 'revealed'::text, p_winning_option_id, null::text;
  end if;
end;
$$;

create temp table no_result_reason_copy (old_text text primary key, new_text text not null);
insert into no_result_reason_copy values
  ('Nobody placed a bet', 'Nobody made a pick.'),
  ('Only one option had bets — all refunded', 'Only one option was picked. Everyone got their points back.'),
  ('Only one side had bets — all refunded', 'Only one option was picked. Everyone got their points back.'),
  ('Nobody bet on the winning option — all refunded', 'Nobody picked the winning option. Everyone got their points back.');

-- Only no_result_reason changes, so the status triggers (pushes, milestones)
-- have nothing to do.
update public.predictions p
set no_result_reason = c.new_text
from no_result_reason_copy c
where p.no_result_reason = c.old_text;

update public.room_activities a
set metadata = jsonb_set(a.metadata, '{noResultReason}', to_jsonb(c.new_text))
from no_result_reason_copy c
where a.metadata ->> 'noResultReason' = c.old_text;

drop table no_result_reason_copy;
