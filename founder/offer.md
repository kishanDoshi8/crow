# Offer: a league that runs itself (free)

Crow isn't charging, so the "buyer" is a **host deciding to start a room for their group**, and the price is their effort and their friends' patience. Built from `panel-v1/results.md` (the 20 hosts who turned down the paid tier), `competitors.md` and `board.md`. Method: the Offers lens (a summary of a published framework, not anyone's words).

Status key: ✅ built · ✅* committed by the founder (Dec 2026), counted as done for this exercise · 🔧 needs building · ❓ decision

## 1. The problem list (in the hosts' words where we have them)

**Before starting a room**
1. "My mates won't sign up for another app."
2. Every friend has to make an account before they can do anything.
3. "A WhatsApp poll is free and does the job", and it's where the group already is.
4. "The FPL mini-league already scratches this itch."
5. "Sounds like a betting app, my group isn't into that."
6. "We only bother during big tournaments."
7. "I'm already juggling three sports apps."
8. Setting up a room, a series and the questions feels like work.
9. No idea if the group will stick with it.

**Week to week**
10. "I'm the one chasing people to set teams / make picks."
11. Writing questions every week.
12. Waiting for results, or entering them yourself.
13. Points you put on picks, a wallet and a weekly top-up take explaining.
14. The competitions we care about (IPL, World Cup) aren't always there.
15. Friends spread across two countries and time zones.
16. The banter lives in WhatsApp, not in the app.
17. People forget the deadline.

**Over a season**
18. It fizzles after a few weeks.
19. One person runs away with it and the rest give up.
20. Latecomers can't catch up.
21. Nothing to show for it at the end.
22. Starting again next season is work.
23. Office groups are big and need more than one organiser.

## 2. Solutions, scored (value to host 1-5 · cost to deliver 1-5, lower is cheaper)

| # | solution | answers | value | cost | status |
| --- | --- | --- | ---: | ---: | --- |
| A | **Follow a competition and questions add themselves** for every match | 8, 11, 18, 22 | 5 | 3 | 🔧 auto-add (event packs phase 4, parked) |
| B | **Results reveal themselves**, auto-confirmed for football | 12, 18 | 5 | 2 | ✅ reveal after admin confirm · ✅* auto-confirm (committed) |
| C | **Pick first, sign in after**: a friend taps the WhatsApp link, sees this week's questions and makes a call, then saves it with Google | 1, 2, 3, 7 | 5 | 4 | 🔧 partly: ✅* public rooms viewable without an account (committed); sign-up still required to pick |
| D | 1-hour-left reminder and a "picks are in" nudge, so the host stops chasing | 10, 17 | 4 | 1 | ✅ 1-hour reminder |
| E | Weekly top crow and weekly standings, so anyone can win a week | 19, 20 | 4 | 1 | ✅ |
| F | **A Monday standings card made for the group chat** (one tap to post) | 3, 16 | 4 | 1 | ✅ share cards · 🔧 make it the Monday default |
| G | One-tap tournament room (IPL, the next World Cup / Euros, CL knockouts) | 6, 14 | 4 | 2 | ✅ fixtures + cricket · 🔧 "start a tournament room" shortcut |
| H | Plain, no-money language everywhere | 5 | 4 | 1 | ✅ VOICE.md · ✅* voice sweep (committed) |
| I | Simple scoring option: one call per question, right or wrong | 13, 5 | 3 | 3 | ❓ board question on the wallet |
| J | Season recap and awards card | 21 | 3 | 1 | ✅ |
| K | Run it back next season in one tap | 22 | 3 | 1 | ✅ Up next |
| L | Co-hosts | 23 | 3 | 1 | ✅ hosts |
| M | Pick deadlines shown in each player's own time zone | 15 | 2 | 1 | ✅ (browser time); check |
| — | Run inside WhatsApp (bot) | 1, 3 | 5 | 5 | ✗ dropped: too costly and it breaks the product |
| — | FPL integration | 4 | 2 | 5 | ✗ dropped: position Crow *next to* FPL instead (FPL = season-long team, Crow = this weekend's calls) |

## 3. The stack

**The core: "A league that runs itself."** Follow the Premier League (or IPL, or the Champions League). Every match lands in your room with questions ready. Picks close at kickoff, results come in by themselves, and Monday's standings are ready to drop in the group chat. You set it up once.

**Three bonuses, each killing one objection**
1. **No sign-up to play** (C). Friends tap the link and make a call; they save it with one tap later. Kills "my mates won't sign up."
2. **The Monday card** (F). Crow does the banter starter: who climbed, who's top crow, who ate crow. Kills "the group lives in WhatsApp."
3. **Anyone can win this week** (E). Weekly top crow keeps the bottom half playing. Kills "it fizzles."

**The promise** (instead of a money-back guarantee): *"You'll never type a fixture or a score for a competition you follow."* If a result is wrong, a host fixes it in one tap and every pick is re-scored (✅ Fix result).

**Real urgency only:** the next competition's real first kickoff ("IPL starts on <date>, get your room ready"). No countdown timers.

**The name:** "A league that runs itself" as the line. Check the wording against `apps/web/VOICE.md` before it ships.

## 4. Value equation (host's view, judgement 1-10)

| element | before (Crow today) | after (this stack) | moved by |
| --- | ---: | ---: | --- |
| Dream outcome: "my group's still at it in May" | 6 | 7 | E, F, J |
| Perceived likelihood it works for *my* group | 3 | 6 | C (no sign-up), B, H |
| Time to the result (first questions in the room) | 5 | 8 | A, G |
| Effort and sacrifice (weekly chores, chasing) | 3 | 8 | A, B, D |

Effort and likelihood move most, and they're what the panel complained about. The build list that matters, in order: **C (pick before sign-in), A (auto-add), B (auto-confirm football), F (Monday card default).**

## 5. Re-tests

Pitch v2 (`pitch.md`, v1 kept as `pitch-v1.md`) on the same 20 cards, seed 7. Results below.

### Result: 4 of 20 would set up a room (20%)

Same 20 host cards (seed 7). v1 asked "would you pay $4.99/month?" (0/20). v2 asks "would you set up a free room this month?". These are different questions, so this isn't a clean before/after; there's no baseline for the free product as it is today.

- **Who says yes:** hosts already doing the chore by hand. WhatsApp scorekeepers 2/5, office sweepstake runners 1/3, people who've paid for a tool 1/2. Every yes gave the same reason: **"it scores itself and friends join from a link without signing up."**
- **Who still says no:** FPL commissioners (0/4) and tournament-only organisers (0/4).
  - **Habit (12):** "Even free, I'd be the one chasing everyone onto another app."
  - **Timing (3):** "I only run something for the World Cup or Euros."
- **What would flip a no:**
  - Seeing a group like theirs still playing after a few weeks, or a friend already running it (social proof, which only real rooms can give).
  - Picks and standings living inside WhatsApp.
  - A tournament mode for the big events.
- **Wording flag:** one host read "Both teams to score?" as betting language, and three more still said "sounds like a betting app". Worth a look against VOICE.md.

**What it means:** the offer works on hosts who already feel the weekly chore. It doesn't convert people who are happy with FPL or only play at tournaments, and no feature fixes that; proof from real rooms does. Aim phase 0 at **WhatsApp scorekeepers and office organisers who run Premier League or Champions League picks by hand.** Build C (pick before sign-in) and A (auto-add) first: every yes depended on them.

Simulated hosts lean agreeable; treat 20% as an upper bound and confirm with real ones.

### Re-test 2 (honest pitch v3): 0 of 20 would set up a room

Pitch v3 (`pitch.md`; v2 kept as `pitch-v2.md`, its answers in `panel-v2/`) describes Crow as it will be once the founder's committed items ship:
- auto-confirmed results and the voice sweep;
- public rooms viewable without an account;
- friends sign up once (Google or email) before their first pick;
- questions added a week at a time, not automatically for every match.

Same 20 cards, seed 7.

- **0 of 20.** All 4 hosts who said yes in v2 (P003, P005, P019, P020) now say no.
- **All 20 mention sign-up** in their objection or in what would change their mind. Typical: "Getting everyone to sign up for another app so I can save ten minutes of table updating isn't worth the nagging" (P020).
- **What would flip a no:** almost every answer is the same, "friends join and pick straight from the invite link, no sign-up", sometimes with "a group like mine already playing" or "a tournament mode".

**Read it carefully:**
- **Two things changed at once.** v3 also dropped "questions add themselves for every match" (auto-add, parked).
- **Wording.** The pitch spelled out the sign-up step, and one dealt objection was "my mates won't sign up for another app". Both make sign-up the obvious thing to object to.
- **Even so,** the direction matches every earlier signal: the yes votes in v2 all named "no sign-up to play" as the reason.

**Conclusion:** for an outside host, **sign-up before the first pick is the deciding blocker**. A read-only Explore page doesn't remove it, because the host's friends arrive by invite link, not by browsing. Highest-value build after the committed items: **let an invited friend make their first pick before creating an account, then keep their picks when they sign up.** Supabase has anonymous sign-ins that can be upgraded to a full account, which fits this. It would touch RLS and join rules, so it needs a security review. Second: auto-add questions for followed competitions.
