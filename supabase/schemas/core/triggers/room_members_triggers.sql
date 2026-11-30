-- Guests are only ever players in a room (see private.room_members_guests_stay_players).
drop trigger if exists room_members_guests_stay_players on public.room_members;
create trigger room_members_guests_stay_players
  before insert or update of role on public.room_members
  for each row execute function private.room_members_guests_stay_players();
