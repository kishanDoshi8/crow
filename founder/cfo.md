# CFO: what Crow costs to run (free, no revenue)

> founder-cfo's tool needs a price above zero, and Crow is free, so there is no margin or break-even to compute. This is the cost side only, from `numbers.json` and `cfo-sources.md`. Not financial or tax advice.

## The note

- **Monthly running cost: CAD 10.63 (about USD 6.90)**: a USD 6 droplet plus under USD 1 for the domain. Everything else (Supabase, sports data, error reporting) is on free plans. That's about **CAD 128 a year**.
- **Cost per player:** about USD 0.45 a month at today's 15 players, about USD 0.14 at phase 0 (~50 players), under a cent at 1,000. Infrastructure is not the constraint; the founder's hours are.
- **No startup cash needed.** The build is done.
- **Staying free keeps it this cheap.** Charging money would likely end the free sports-data tiers (their commercial-use terms) and bring paid data plans. Pricing is parked and gets its own research later (`pricing.md`).

## What grows the bill, and when (verify limits on the providers' pages)

| trigger | roughly when | cost step |
| --- | --- | --- |
| Supabase Free: pauses after ~1 week idle, no backups, 500 MB database | now (Crow is on Free) | Pro: +USD 25/month. Consider it once outside rooms rely on Crow; until then, take your own database dumps. |
| Supabase Pro quota (100K MAU, 8 GB, 250 GB egress) | far away (tens of thousands of players) | usage-based overage |
| football-data.org free: 12 competitions, 10 calls/min | more leagues (La Liga etc. are in; MLS, ISL etc. aren't) | ~€12+/month, or API-Football ~$19 |
| CricketData.org: 100 calls/day | several cricket competitions at once (admin alerts already warn when low) | $5.99/month |
| Data providers' commercial-use terms | **before any ads or charging** | read the terms; may require a paid plan |
| Results confirmed by a person in /admin | every match day, more matches = more admin minutes | founder time, not money |

Good news in the architecture: data calls scale with **matches, not rooms** (one fetch per match, shared catalog). 10 rooms or 1,000 rooms cost about the same in API calls.

## The line to watch

**Founder time on result confirmation and support**, not dollars. Every Premier League and Champions League match needs an admin to confirm the score before Crow reveals it. At ~10 PL matches a week plus CL nights, that's a weekly chore that grows with every competition you add, and it's the step the board flagged ("the weekly loop needs people"). The cheapest improvement is **auto-confirm for football** (the stable-two-reads check already designed in `docs/event-packs.md` §6), keeping manual confirmation for cricket.

## Three ways to keep costs flat

1. **Stay on Supabase Free** (as now) and run a scheduled `pg_dump` yourself, since Free has no backups. Move to Pro (USD 25/month) only when outside rooms depend on Crow.
2. **Don't add competitions beyond the free data tiers** until rooms ask for them (`/admin → Up next` already collects demand). Saves €12-30/month per sport.
3. **Auto-confirm football results** (committed by the founder, near future). Saves founder hours every match day, which is the real cost.

## The board's money conditions

- "Data costs arrive before revenue": **resolved by not charging**, as long as the providers' terms allow free, non-commercial use. Check them.
- Everything else the board asked for is about distribution and the weekly loop. See `offer.md`.
