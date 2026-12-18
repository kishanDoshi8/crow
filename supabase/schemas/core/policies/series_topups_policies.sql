-- Read only through public.get_my_topups(); nobody reads or writes it directly.
alter table public.series_topups enable row level security;
revoke all on public.series_topups from anon, authenticated;
drop policy if exists "series_topups_no_direct_write" on public.series_topups;
create policy "series_topups_no_direct_write" on public.series_topups for insert with check (false);
drop policy if exists "series_topups_no_direct_update" on public.series_topups;
create policy "series_topups_no_direct_update" on public.series_topups for update using (false);
drop policy if exists "series_topups_no_direct_delete" on public.series_topups;
create policy "series_topups_no_direct_delete" on public.series_topups for delete using (false);
