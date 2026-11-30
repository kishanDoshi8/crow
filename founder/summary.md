# Summary

**Verdict (computed by `compile.py`): Incomplete.**
- No revenue numbers. Crow is free by decision (`pricing.md`, parked), so there's no margin, break-even or year-1 profit to compute.
- The one computed check fails: **0 of 20** simulated hosts would start a room on the honest pitch (bar: 25%).

**What has to change first:** invited friends must be able to get in without the sign-up step putting them off. On the pitch where friends could pick without signing up, **4 of 20** said yes. On the honest pitch, **0 of 20**, and all 20 named sign-up. A real-host test before Boxing Day (`launch.md`) decides whether **pick before sign-in** (`offer.md`) is the next build.

**What it is:** Crow is a free, private prediction game for friend groups. Picks on Premier League, Champions League and IPL matches, play points only, weekly standings. It's for the friend who keeps the group's picks in a WhatsApp chat and a spreadsheet. Positioning: **the free room that scores itself.**

**The numbers we have:**
- Running cost **CAD 10.63/month** (about CAD 128 a year), with Supabase and the sports data on free plans.
- No startup cash needed.
- About 15 regular players, all from the founder's circle.

**Where the board and panel agreed:**
- Keep the automation free: never charge for what keeps a room alive.
- Distribution is the problem, not the product.
- Hosts who already do the weekly chore by hand (WhatsApp scorekeepers, office organisers) are the first audience.
- FPL organisers and tournament-only organisers say no.

**Where they disagreed:**
- The board split on whether to ever charge: a per-tournament pass vs paid extras vs not yet. That's parked.
- One board lens questions whether the points wallet earns its complexity. That's open.

**Biggest risk:** a lost database. Supabase Free has no backups. Fix: weekly `pg_dump` plus a monthly test restore (`ops.md`).

**What you need to start:** no money. 5 real hosts, the 12 Dec release with your committed items (auto-confirm, voice sweep, read-only rooms), and about 2 founder hours per room.

**The one thing to do this week:** message your ~15 players: *"Who runs picks for your other group chat?"*

*The panel is simulated buyers and the costs are the founder's figures plus public prices; real hosts confirm the rest. Not financial, legal or tax advice.*
