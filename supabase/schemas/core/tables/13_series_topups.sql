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
