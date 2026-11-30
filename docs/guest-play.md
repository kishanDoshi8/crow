# Guest play

People can play Crow without an account: they pick a name and play as a
guest, then save the account (Google or email) when they want to keep it. In
research, signing up before seeing anything was the top reason new groups
didn't try Crow.

## How it works

- **Starting:** a guest starts only when they act. The read-only public room
  (`/explore/:code`) offers "Play as a guest" on Join and Call it, and the
  sign-in page offers it to anyone who opened an invite link. Looking around
  never creates a guest.
- **Who they are:** a guest is a Supabase anonymous sign-in: a real user and
  session, marked `is_anonymous`. They pick a name like anyone else
  (`/create-player`), and their player has `players.is_guest`.
- **What they can do:** join rooms that allow guests, pick, react, get
  notifications, see standings and profiles. They can't start, host, ref or
  own a room, or invite people. The database enforces it; see "Guests" in
  [database-security.md](database-security.md).
- **Rooms:** owners can turn guests off (Room settings, "Let guests play").
  Guests fill at most half a room's places, so nobody can fill a public room
  with throwaway players. The standings mark guests.
- **Saving:** "Save your account" links Google (`linkIdentity`) or an email
  (`updateUser`, then a link to set a password) to the same user. Same user
  id, so every pick and point stays. A guest whose Google account already
  has a Crow account can keep playing as a guest or switch to that account,
  leaving the guest's picks behind (the two aren't merged).
- **Losing it:** a guest lives in that browser. Clearing site data, a private
  window or a new phone loses it, and it can't be recovered. The app says so
  (the guest card, the save sheet, and a warning before a guest signs out).
- **Analytics:** `guest_created` (a guest picked a name) and `guest_saved`
  (a guest saved their account) in `public.app_events`.

## Production setup

Apply the `guest_play` migration first: it marks anyone already playing
through an anonymous sign-in as a guest. Then, in the Supabase dashboard,
before the release that ships it:

1. Authentication > Sign In / Providers: turn on **Allow anonymous sign-ins**
   and **Allow manual linking** (manual linking may already be on for
   "Connect Google").
2. Authentication > Rate Limits: check the limit for anonymous sign-ins per
   IP (local default here: 30 an hour).
3. Optional, later: CAPTCHA (Cloudflare Turnstile) on sign-ins. Turning it on
   applies to every sign-in and sign-up, so the app must send a token for
   email and password sign-ins too before it's enabled.

## Not done yet

- Cleaning up abandoned guests (for example, never saved and inactive for 60
  days): anonymise them through the account deletion path, which frees their
  names.
- More reminders to save at the moments that matter (first result, getting
  ranked, before a series ends).
- Merging a guest into an existing account.
