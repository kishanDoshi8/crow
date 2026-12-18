-- ============================================================
-- Migration: series_topups
-- Description: Records each weekly top-up paid into a wallet in a new
-- series_topups table, so the app can show the player a points card for it.
-- pay_one_series_topup now writes a row per payment, and get_my_topups
-- returns this week's top-ups for the caller. The table is read only
-- through that function.
-- ============================================================

-- One row per weekly top-up paid into a wallet, so the app can show the
-- player a card for it. Written only by private.pay_one_series_topup.
create table if not exists public.series_topups (
  series_id uuid not null references public.series(id) on delete cascade,
  player_id uuid not null references public.players(id) on delete cascade,
  week_key text not null,
  amount integer not null check (amount > 0),
  paid_at timestamptz not null default now(),
  primary key (series_id, player_id, week_key)
);

create index if not exists idx_series_topups_player_week on public.series_topups(player_id, week_key);

-- Read only through public.get_my_topups(); nobody reads or writes it directly.
alter table public.series_topups enable row level security;
revoke all on public.series_topups from anon, authenticated;
drop policy if exists "series_topups_no_direct_write" on public.series_topups;
create policy "series_topups_no_direct_write" on public.series_topups for insert with check (false);
drop policy if exists "series_topups_no_direct_update" on public.series_topups;
create policy "series_topups_no_direct_update" on public.series_topups for update using (false);
drop policy if exists "series_topups_no_direct_delete" on public.series_topups;
create policy "series_topups_no_direct_delete" on public.series_topups for delete using (false);

-- Pays one series' weekly top-up, at most once per ISO week, to the players
-- who bet in the series during the week that just ended. Players with nothing
-- left to bet with are topped up too, so going broke never locks anyone out of
-- a series. Each payment is recorded in public.series_topups. Returns
-- whether this call paid the week's round.
create or replace function private.pay_one_series_topup(p_series_id uuid, p_week_key text)
returns boolean
language plpgsql
security definer
set search_path = public, private
as $$
declare
  v_this_week  timestamptz := date_trunc('week', now() at time zone 'UTC') at time zone 'UTC';
  v_last_week  timestamptz := v_this_week - interval '7 days';
  v_series     public.series%rowtype;
  v_paid       integer;
begin
  select * into v_series
  from public.series s
  where s.id = p_series_id
    and s.status = 'active'
    and s.weekly_topup > 0
    and s.last_topup_week is distinct from p_week_key
  for update;

  if not found then
    return false;
  end if;

  -- Pay, and record each payment for the player's points card. The record's
  -- key also stops a second payment for the same week.
  with paid as (
    update public.series_wallets w
    set balance = w.balance + v_series.weekly_topup,
        granted = w.granted + v_series.weekly_topup,
        updated_at = now()
    where w.series_id = v_series.id
      and (
        w.balance - w.escrow <= 0
        or exists (
          select 1
          from public.bets b
          join public.predictions p on p.id = b.prediction_id
          where p.series_id = v_series.id
            and b.player_id = w.player_id
            and greatest(b.placed_at, b.updated_at) >= v_last_week
            and greatest(b.placed_at, b.updated_at) < v_this_week
        )
      )
    returning w.player_id
  )
  insert into public.series_topups (series_id, player_id, week_key, amount)
  select v_series.id, paid.player_id, p_week_key, v_series.weekly_topup
  from paid;
  get diagnostics v_paid = row_count;

  -- Counts every week a top-up round ran; caps what a late joiner can start with.
  update public.series
  set topups_paid = topups_paid + 1,
      last_topup_week = p_week_key,
      last_topup_recipients = v_paid
  where id = v_series.id;

  -- The Monday push goes out from private.notify_one_series_weekly_recap.
  return true;
end;
$$;

revoke execute on function private.pay_one_series_topup(uuid, text) from public, anon, authenticated;

-- This week's weekly top-ups paid to the caller, for a points card when the
-- app opens: one row per series, in rooms the caller is still in, newest
-- first, with the wallet's balance now. Callers: any signed-in player, for
-- their own top-ups only.
create or replace function public.get_my_topups()
returns json
language plpgsql
stable
security definer
set search_path = public, private
as $$
declare
  v_player_id uuid;
  v_result json;
begin
  v_player_id := private.get_player_id_from_auth();
  if v_player_id is null then
    return '[]'::json;
  end if;

  select coalesce(json_agg(json_build_object(
    'series_id', t.series_id,
    'series_title', s.title,
    'room_name', ro.name,
    'room_code', ro.room_code,
    'week_key', t.week_key,
    'amount', t.amount,
    'balance', w.balance,
    'paid_at', t.paid_at
  ) order by t.paid_at desc, s.title), '[]'::json)
  into v_result
  from public.series_topups t
  join public.series s on s.id = t.series_id
  join public.rooms ro on ro.id = s.room_id
  join public.room_members rm on rm.room_id = s.room_id and rm.player_id = v_player_id
  left join public.series_wallets w on w.series_id = t.series_id and w.player_id = v_player_id
  where t.player_id = v_player_id
    and t.week_key = private.current_week_key();

  return v_result;
end;
$$;

revoke execute on function public.get_my_topups() from public, anon, authenticated;
grant execute on function public.get_my_topups() to authenticated;
