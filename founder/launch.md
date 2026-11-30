# Launch: first outside rooms, Boxing Day 2026

**Launch day (L): Sat 26 Dec 2026**, the Boxing Day Premier League round (`marketing.md`). Today is Mon 30 Nov, so there are 26 days.
**Owners:** **F** = founder, **A** = second platform admin, **H** = a seed host.
**Times:** UK time, since that's when matches kick off, with Toronto (ET, UK −5) in brackets. Check every kickoff against the published fixtures first.

## 1. The real test (before anything else)

The panels were simulated: 4/20 hosts on the no-sign-up pitch (v2), and 0/20 on the honest one (v3). Now real hosts decide.

**The test:** 5 real hosts, named by current players, each start a room on the release with your committed items, for the festive matches.

**Success lines, written down now, before anyone plays:**
- **3 of 5 hosts** get **4+ friends** making a pick in week 1.
- **60%+ of invited friends** make a pick within a day of the invite. This tests the sign-up step directly.
- **3 rooms** still have a revealed result every week through **L+30**.

**How to read it:**
- If real hosts beat the panel (likely, since a friend's invite earns trust), the sign-up wall is survivable for warm invites, and you keep growing through hosts.
- If invited friends fall short of 60%, believe the real friends over the panel, and **pick-before-sign-in becomes the next build** (`offer.md`).

## 2. Countdown

### Week 1: Mon 30 Nov – Sun 6 Dec: foundations

| task | owner | due |
| --- | --- | --- |
| Voice sweep, including the landing lines "No real money. Ever." and "checked by the Crow team" (`brand.md`) | F | **Mon 30 Nov** |
| Weekly `pg_dump` backup plus one test restore (`ops.md`, routine E) | F | Sun 6 Dec |
| Domain auto-renew on. Free uptime check on playcrow.app and the invite preview. | F | Wed 2 Dec |
| Trademark, playcrow.com and @playcrow handle checks (`brand.md`) | F | Sun 6 Dec |
| **Auto-confirm football results**: build and test on finished fixtures ★ | F | Sun 13 Dec |
| Ask current players: "Who runs picks for your other group?" (early start on L-14) | F | Sun 6 Dec |

### Week 2: Mon 7 – Sun 13 Dec: build done, outreach starts

| task | owner | due |
| --- | --- | --- |
| **Read-only room view without an account** (Explore) ★ | F | Fri 11 Dec |
| Sign-in screen: "Sign in once so your picks count", with Google first (`brand.md`) | F | Fri 11 Dec |
| Release with the committed items. Phone flow checked (`ops.md`, routine D). | F | **Sat 12 Dec** ★ |
| Demo room following the Premier League, with the festive matches added | F | Sat 12 Dec |
| **L-14, Sat 12 Dec:** personal messages to the named hosts and 2-3 office organisers (`marketing.md`, hooks 1, 2, 6) | F | Sat 12 Dec |
| Match-day rota agreed for 19 Dec – 3 Jan | F + A | Sun 13 Dec |

### Week 3: Mon 14 – Sun 20 Dec: setup calls and soft open

| task | owner | due |
| --- | --- | --- |
| 15-minute setup calls. Hosts follow the Premier League and add the festive matches. Note every stumble. | F + H | Fri 18 Dec |
| Check each room's invite preview in WhatsApp | F | Fri 18 Dec |
| **Soft open, Sat 19 – Sun 20 Dec:** your own 15 players play the weekend's matches on the new release. Auto-confirm, pushes and standings are tested for real. | F + A | Sun 20 Dec |
| Fix what the soft open found | F | Tue 22 Dec |

### Week 4: Mon 21 – Sat 26 Dec: invites and launch

| task | owner | due |
| --- | --- | --- |
| Hosts send their invite links (hook 3, in their own words) | H | Mon 21 Dec |
| Check friends are joining. Ask hosts whose friends haven't: was it sign-in? | F | Tue 22 Dec |
| **Release freeze**: only fixes from now on | F | **Wed 23 Dec** |
| Every room has its Boxing Day questions open | F + H | Thu 24 Dec |
| **Launch: Sat 26 Dec** | F + A | |

**Critical path (anything here that slips moves the launch):**
1. The 12 Dec release.
2. Seed hosts named by 13 Dec.
3. The soft open on 19–20 Dec.

**Not on the critical path:** auto-confirm. If it slips, the admin rota confirms by hand and nothing breaks.
**Deliberately not in this launch:** pick-before-sign-in. The real test decides whether it's next.

## 3. Launch day: Sat 26 Dec

*Check the kickoff times; these are the usual Boxing Day slots. Holiday plans are real: agree on 13 Dec who covers which hours.*

| UK time (ET) | who | what |
| --- | --- | --- |
| 09:00 (04:00) | A | Every seed room has Boxing Day questions open. Fixture sync is green in `/admin`. |
| ~1 h before first kickoff | auto | 1-hour reminders go to players who haven't picked ⏰ |
| First kickoff | auto | Picks lock 🔒. Check Sentry for errors after the first lock. |
| During matches | F or A | Watch Sentry and the admin alerts. Nothing to post. |
| ~30 min after each final whistle | auto, or A | Results confirmed and revealed in every room 🏆. Spot-check one room. |
| Evening | H | Hosts drop the standings in their group chat. Collect one line from each host: what worked. |
| End of day | F | Note: rooms with 4+ pickers, and friends invited vs picked. |

**If something breaks** (from `ops.md`):
- **A wrong result:** routine B, and reply within the day.
- **A feed outage:** confirm by hand with the score from a news site.
- **Push isn't arriving:** tell hosts to post the reminder in the chat. Fix after the matches.
- **Site down:** roll back to the previous release (routine D).

## 4. The first 30 days

| review | date | questions to answer |
| --- | --- | --- |
| **L+7** | Sat 2 Jan | How many seed rooms have 4+ pickers and a revealed result (activation)? Of invited friends, how many picked within a day? Where did the setup calls stumble? |
| **L+14** | Sat 9 Jan | Rooms still picking every week? Any room started by someone who joined through an invite (the loop working)? Second-wave hosts set up? |
| **L+30** | Mon 25 Jan | **Did the real test pass** (section 1)? Phase 0 met, or on track (3 rooms in week 4)? Decide the next build: pick-before-sign-in, auto-add questions, or neither. |

**Weekly numbers** (Mondays, `docs/analytics.md`, outside rooms only):

| number | target | below target means |
| --- | --- | --- |
| Invited friends who pick within a day | 60%+ | sign-up is costing you: build pick-before-sign-in |
| Rooms activated within 7 days | 40%+ | setup or invites aren't working: sit in on the next setup call |
| Rooms still picking in week 4 | 40%+ | retention first, no more outreach |
| Founder hours per room still alive | ≤ 2 h | the product needs fixing, not more hand-holding |

Next: `/founder-plan` compiles the pack into one business plan.
