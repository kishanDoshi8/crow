# CFO: what Crow costs to run (free, no revenue)

> founder-cfo's tool needs a price above zero, and Crow is free, so there is no margin or break-even to compute. This is the cost side only, from `numbers.json` and `cfo-sources.md`. Not financial or tax advice.

## The note

- **Monthly running cost: about $32** if Supabase is on Pro ($25 + $6 droplet + ~$1.25 domain), or **about $7** on Supabase Free. That's **~$390 a year, or ~$90**. Confirm which Supabase plan you're on; it's three-quarters of the bill.
- **Cost per player is tiny and falls as you grow:** ~$2.15/player/month at today's 15 players, ~$0.65 at phase 0 (~50 players), ~$0.03 at 1,000 players. Infrastructure is not the constraint; the founder's hours are.
- **No startup cash needed.** The build is done and the costs are a hobby-sized subscription.

## What grows the bill, and when (verify limits on the providers' pages)

| trigger | roughly when | cost step |
| --- | --- | --- |
| Supabase Free pauses an idle project / no backups | already, if on Free | Pro: +$25/month. Worth it once outside rooms rely on Crow. |
| Supabase Pro quota (100K MAU, 8 GB, 250 GB egress) | far away (tens of thousands of players) | usage-based overage |
| football-data.org free: 12 competitions, 10 calls/min | more leagues (La Liga etc. are in; MLS, ISL etc. aren't) | ~€12+/month, or API-Football ~$19 |
| CricketData.org: 100 calls/day | several cricket competitions at once (admin alerts already warn when low) | $5.99/month |
| Data providers' commercial-use terms | **before any ads or charging** | read the terms; may require a paid plan |
| Results confirmed by a person in /admin | every match day, more matches = more admin minutes | founder time, not money |

Good news in the architecture: data calls scale with **matches, not rooms** (one fetch per match, shared catalog). 10 rooms or 1,000 rooms cost about the same in API calls.

## The line to watch

**Founder time on result confirmation and support**, not dollars. Every Premier League and Champions League match needs an admin to confirm the score before Crow reveals it. At ~10 PL matches a week plus CL nights, that's a weekly chore that grows with every competition you add, and it's the step the board flagged ("the weekly loop needs people"). The cheapest improvement is **auto-confirm for football** (the stable-two-reads check already designed in `docs/event-packs.md` §6), keeping manual confirmation for cricket.

## Three ways to keep costs flat

1. **Stay on Supabase Free until outside rooms exist**, *if* you accept the pause/no-backup risk. Saves $25/month (~$300/yr). Move to Pro the week phase 0 starts.
2. **Don't add competitions beyond the free data tiers** until rooms ask for them (`/admin → Up next` already collects demand). Saves €12-30/month per sport.
3. **Auto-confirm football results.** Saves founder hours every match day, which is the real cost.

## The board's money conditions

- "Data costs arrive before revenue": **resolved by not charging**, as long as the providers' terms allow free, non-commercial use. Check them.
- Everything else the board asked for is about distribution and the weekly loop. See `offer.md`.
