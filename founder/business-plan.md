# Crow (playcrow.app) · Business plan

**Verdict: Incomplete**

- ✗ 0 of 20 simulated buyers buy (0%, the bar is 25%).
- No numbers yet. Run /founder-cfo, then compile again.

## The idea

- What it is: a free, private prediction game for friend groups. Someone asks a question ("Who wins the derby on Sunday?"), everyone makes a call before the deadline using play points (no real money), and Crow keeps score across a series/season with weekly standings, awards and share cards.
- Who it is for: friend groups, office groups and family chats that already argue about sport (Premier League, Champions League, IPL, World Cup, ICC cricket) and currently run predictions on WhatsApp, spreadsheets or a generic sports-predictor app. The person who matters most is the room host/organiser who sets things up and keeps it going each week.
- What it sells, at what price: nothing; free, no ads. Decided 30 Nov 2026: no paid tier for now, pricing parked until there is proof of fit (`pricing.md`). (Originally considered: a ~$4.99 host tier for automation, and premium event packs.)
- Where and how: installable web app (PWA) at playcrow.app, mobile first, push notifications. Players join a room through an invite link/code from a friend. Growth today is word of mouth from the founder's own circle.
- Budget and constraints: built and run by one developer (plus a second admin) as a side project. Running cost CAD 10.63/month (DigitalOcean droplet and domain); Supabase, football-data.org and CricketData.org on free tiers. Charging money would likely mean paid data plans, another reason pricing is parked. Brand rule: must never look or sound like gambling.

## Summary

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

## What the board said

**Vote: 1 FUND IF (Product 5/10), 1 FUND IF (Offers 4/10), 1 PASS (Monopoly 3/10). Average 4.0/10.**
The vote is on charging money now, not on Crow as a product. All three think the product is well built.

### Risks more than one member raised (these first)
1. **Paywalling automation charges for the cure.** All three: automatic questions and automatic results are what keep a room alive past week 2 and what beat a WhatsApp poll. Put them in a $4.99 tier and free rooms die before anyone thinks about paying.
2. **No distribution, no outside proof.** All three: about 15 players, all the founder's friends, zero outside rooms through week 4, and no plan for finding them. The Monopoly lens: "If the first 100 outside rooms cannot be named, nothing else matters."
3. **The weekly loop depends on people.** Product and Monopoly: the host adds questions and an admin confirms every result. That's fine for friends, but it breaks for strangers and doesn't scale.
4. **Data costs arrive before revenue.** Offers and Monopoly: charging brings in paid data plans (~€12-30/month per sport).

### Where they disagree
- Offers would charge, but as a **per-tournament pass for the room** ("the league runs itself", with a refund if the room stalls by week 3), sold to office organisers. Never a monthly fee for a chore.
- Product would charge only for **extras on top of a room that already runs itself**: more competitions, curated questions, season awards.
- Monopoly says pricing is premature: it "fits a business that already has distribution; it does not create any."
- Product alone questions the **points wallet / staking system**: it's complex for a first pick and pulls toward the gambling feel the brand rules out.

### Conditions checklist
- [ ] Phase 0 met without the founder's network: 3-5 outside rooms, 4+ players, a revealed result every week for 4 weeks
- [ ] Auto-add questions + auto-reveal results become the **free** default for followed competitions
- [ ] Measure the drop-off at each step: invite → join → first pick → reveal → next week. A friend can make a first pick within a minute of tapping the link
- [ ] Measure viral spread: rooms started by players from existing rooms
- [ ] Pick one wedge (one competition, one kind of group) and one repeatable channel
- [ ] Before buying data plans, get pre-orders or deposits from outside hosts for one named upcoming competition
- [ ] Paid things improve a working room (extras, passes, awards) and never buy an edge or read as stakes
- [ ] Decide whether the points wallet earns its complexity

### The strongest version the board can see
A free league that runs itself: follow the Premier League (or IPL), and questions appear, results reveal, and standings and share cards land in the group chat every Monday without the host touching anything. It wins offices and families precisely because it isn't a betting app. Money comes later and per occasion, not per month: a World Cup / IPL / season pass for the room ("$9-15 for the tournament, the whole room gets the extras"), plus optional extras for groups that already play every week. This is different from the pitch: it moves automation from paid to free and swaps the $4.99 monthly host tier for event-sized passes.

## The competition

Researched 2026-11-30, public sources only. **Caveat:** page fetching was blocked in this session (every direct fetch, e.g. superbru.com, officepools.com, golazo.us, runyourpool.com, failed DNS). Every fact below comes from web-search result snippets of the linked pages, not from reading the pages in full. Check prices on the live pages before relying on them. Full rows: `competitors.csv`.

### 1. The table (most direct first)

| Competitor | Type | Price for a host | Notes |
| --- | --- | --- | --- |
| [Superbru](https://www.superbru.com/premierleague_predictor) | Direct | Free; ad-free [monthly sub or per-tournament "season ticket"](https://superbru.reamaze.com/kb/ads), price not published | EPL, UCL, [Indian T20](https://www.superbru.com/indian_t20_predictor/?p=12777770); private pools by link. 4.26 from 6.4K iOS ratings ([AppGoblin](https://appgoblin.info/apps/properties.superbru/trends)) |
| [Kicktipp](https://kicktipp.com/) | Direct | Free; [ad-free €4.99/yr](https://apps.apple.com/us/app/id570703120); [Professional is quote-only](https://kicktipp.com/info/profipaket/angebot) | Custom rules, many sports. ~4.7 from ~33.8K ratings ([unstar](https://unstar.app/it/developer/kicktipp-gmbh-ios-570703123?country=de)) |
| [ESPN footytips](https://itunes.apple.com/au/app/footytips/id335530215?mt=8) | Direct | Free | AU; AFL/NRL/EPL/T20; custom scoring, joker rounds |
| [Sky Super 6](https://apps.apple.com/gb/app/id662094510) | Direct | Free, [needs a Sky Bet account](https://www.goal.com/en-gb/betting/sky-super-6/blt76b59ae3dc196324) | 6 fixed scores, cash jackpot, private leagues |
| Small apps: [GoBet](https://apps.apple.com/app/id1643521300), [BeTeam](https://apps.apple.com/app/id6765608676), [Gameweek](https://apps.apple.com/us/app/gameweek/id6462674755), [Predict The Game](https://apps.apple.com/app/id6762246175) (IPL) | Direct | Free; several say no paywall at all | Long tail of friend-league score predictors |
| [PL Table Predictor](https://www.premierleague.com/es/games/pl-table-predictor-2025-26) | Direct (weak) | Free | Pre-season table only. I could not verify an official PL match predictor with friend leagues |
| [FPL mini-leagues](https://www.premierleague.com/en/news/2174934) | Indirect | Free | The default UK friend-group game |
| [Dream11](https://www.business-standard.com/companies/news/dream11-free-to-play-shifts-focus-ads-sponsorships-125092300787_1.html) | Indirect | Free (ads/sponsors) | Went free-to-play after India's 2025 real-money ban; 250M+ users |
| [Splash Sports / RunYourPool](https://intercom.help/entertainment-only-help-center/en/articles/15000717-self-managed-world-cup-contest-entry-fees-pricing) | Indirect | Host pays: **$20 flat up to 10 entries**, then $1.50/entry | US pools, World Cup included; members free |
| [OfficePools](https://www.officepools.com/help/article/is-there-a-fee-to-use-officepools/) | Indirect | Admin pays **$25 / $75 / $200** (50 / 150 / 400 teams) | [Soccer pick'em listed free](https://www.officepools.com/fantasy-soccer) |
| [Golazo](https://www.golazo.us/pricing) | Indirect | Free up to 5; **$10 / $40 / $90** for 10 / 25 / 50 members, one-time | US soccer pools |
| [tippevent PREMIUM](https://www.tippevent.de/en/?p=7664) | Indirect | From 490 (currency not shown), +250 domain | Branded corporate game |
| [WhatsApp polls](https://blog.whatsapp.com/your-group-chats-upgraded-introducing-better-polls-all-and-more?lang=en) | Substitute | Free | Now has end times, hidden voters |
| [Spreadsheets](https://docs.google.com/spreadsheets/d/18r08-Z5lot760c2k1B380OCnNHXLRnNH31YWagB4Oas/edit) | Substitute | Free | Hand-built grids. Paid [Etsy trackers](https://www.etsy.com/at/shop/BetweenTwoSheets) exist |

### 2. Price range (what a host pays)

Two markets with very different prices:

- **UK/EU/India/AU football and cricket predictors are free.** Superbru, Kicktipp, footytips, Super 6, FPL and Dream11 all cost nothing to host. The only paid layer found is **ad removal** (Kicktipp €4.99/yr per user; Superbru, price unknown), plus quote-based corporate packages (Kicktipp Pro, tippevent).
- **US pool managers charge the organiser per pool**, scaled by size:
  - 10-person group: Golazo $10, Splash $20, OfficePools $25 (lowest $10, **median $20**, highest $25)
  - Across all organiser tiers found: lowest €4.99/yr (Kicktipp ad-free), median ~$40, highest $200 (OfficePools Platinum). Corporate branded games run higher (tippevent from 490).

So hosts do pay, but in the US-pool world, and mostly for **size, multiple admins and handling money**. They don't pay for fixtures being auto-loaded, because Superbru and Kicktipp do that for free.

### 3. Positioning map

Axes: **question flexibility** (fixed match scores → any question) and **host effort** (automatic → manual).

```
                 automatic (fixtures + results loaded)
                              |
   Superbru, Kicktipp, Super 6|
   footytips, FPL, Dream11,   |      [empty: automatic AND
   Gameweek/GoBet etc.        |       any question + awards]
   Splash/OfficePools/Golazo  |
 fixed match ------------------+------------------ any question
 scores only                  |
                              |   WhatsApp polls
                              |   spreadsheets
                 manual (host types everything)
```

There's a second axis that matters for Crow's brand: **how much it looks like gambling.** Super 6 needs a Sky Bet account and pays cash jackpots, and Splash and OfficePools grew up around entry fees. Superbru, Kicktipp and the small apps are clean, and GoBet uses the word "bets" in its name.

### 4. Complaints, ranked

The evidence is thin throughout. I couldn't open the review pages, and no Reddit threads came up in search.

1. **Ads are intrusive (Superbru).** Game Brain's summary of 1,260 Play reviews names monetisation as the top complaint, including forced loud video ads: "The ads are too much and you can't close the ads" ([Game Brain](https://gamebrain.co/game/superbru-predictor-fantasy)). Superbru itself says the free tier depends on ads ([help](https://superbru.reamaze.com/kb/ads)). *1 source, aggregated.*
2. **Account, login and verification friction (Super 6).** Sky forum threads report "play paused", wiped scores and fingerprint-login failures ([1](https://helpforum.sky.com/t5/Mobile-Apps-Websites/Super-6-moibile-app-play-paused-for-routine-checks/m-p/5099814), [2](https://helpforum.sky.com/t5/Mobile-Apps-Websites/Super-6-app/m-p/5132572), [3](https://helpforum.sky.com/t5/Mobile-Apps-Websites/Super6-login-problems/m-p/5061330)), and one app review complains about a sudden age-verification request ([IE App Store](https://itunes.apple.com/ie/app/soccer-saturday-super-6/id662094510?mt=8)). *3+ threads.*
3. **Friends drift away mid-season (FPL).** One columnist writes that friends "have mostly abandoned the mini league" ([inkl](https://www.inkl.com/news/fantasy-premier-league-a-compelling-refuge-of-fatalism-and-black-humour)), and a forum thread describes 4 of 12 leaving a friends' league ([Footballguys](https://forums.footballguys.com/topic/753459-losing-up-to-4-teams-disband-or-continue/)). *Thin.*
4. **Clunky design (footytips).** One App Store review calls it clunky and poorly laid out ([App Store](https://itunes.apple.com/au/app/footytips/id335530215?mt=8)). *Thin.*
5. **Crashes (Kicktipp).** One review reports repeated hangs, and the developer replied that the bug was fixed ([App Store DE](https://apps.apple.com/de/app/kicktipp/id570703120?l=en)). *Thin.*
6. **Rigid host tools (Splash/RunYourPool).** Splash's own help pages say commissioners "cannot delete individual games or override results" and that a contest set up in the wrong format has to be deleted and recreated. Unpaid fees can lock a contest ([handbook](https://intercom.help/splashsports-helpcenter/en/articles/12415257-splash-sports-commissioner-handbook), [troubleshooting](https://intercom.help/splashsports-helpcenter/en/articles/14644226-commissioner-troubleshooting-contest-member-issues)). *Vendor docs, not user reviews.*

### 5. The gap

Nobody in the map combines:

- automatic match questions, and
- the host's own off-script questions ("Will X get sent off?", "Who scores first?"),
- across football and cricket together,
- in something that looks like a group game rather than a bookmaker, with season awards and share cards.

WhatsApp and spreadsheets give flexibility but no scoring. Superbru and Kicktipp give scoring but only fixed score predictions, and Superbru's free tier is ad-heavy. Crow already being ad-free fixes the top complaint above.

**A warning on the $4.99 host tier.** The thing it would sell, auto-added matches and auto-filled results, is free on Superbru, Kicktipp, footytips and FPL. Hosts who paid in this research paid for:

- group size (Golazo, OfficePools, Splash)
- more admins (OfficePools)
- branding (Kicktipp Pro, tippevent)
- no ads (Kicktipp, Superbru)

The evidence supports a free, automated core with paid extras: curated per-match question packs, bigger or office rooms, multiple admins, a branded room. A one-off per-season or per-tournament pass priced around $10–20 per group is in line with Golazo and Splash. Charging $4.99 for automation itself runs against the evidence.

### 6. The threat

1. **WhatsApp.** Its 2026 poll update added end times that lock voting ([blog](https://blog.whatsapp.com/your-group-chats-upgraded-introducing-better-polls-all-and-more?lang=en)). One more step, tallying results across polls, would cover much of a casual group's needs, and it already lives where the group is.
2. **Superbru.** It already has private pools, cricket and football, 80+ tournaments and a per-tournament paid pass. Adding custom host questions would be a small feature for it.
3. **Dream11 in India.** It has 250M+ registered users, is now free-to-play and is pivoting to a match-time "second screen" product ([Outlook Business](https://www.outlookbusiness.com/amp/story/news/dream11-pivots-to-second-screen-sports-entertainment-after-real-money-gaming-ban)). A friends-prediction feature in that app would reach IPL groups at a scale Crow can't match.

## The buyer panel

**0 buy · 20 pass** (0% buy) out of 20 simulated buyers. Seed 7, so the same cards can be dealt again.

These are simulated buyers, not customers. Use this to find objections and weak spots, then confirm the big ones with real people before you spend.

### By segment

| group | buyers | buy rate |
| --- | ---: | ---: |
| High-earning organiser (runs the office or alumni league) | 4 | 0%  (thin) |
| Mid-career professional organiser | 9 | 0% |
| Student or early-career organiser | 7 | 0%  (thin) |

### By buying behaviour

| group | buyers | buy rate |
| --- | ---: | ---: |
| FPL mini-league commissioner | 4 | 0%  (thin) |
| Never pays for apps | 2 | 0%  (thin) |
| Office sweepstake runner | 3 | 0%  (thin) |
| WhatsApp scorekeeper | 5 | 0%  (thin) |
| Already pays for a tool | 2 | 0%  (thin) |
| Tournament-only organiser | 4 | 0%  (thin) |

### By income

| group | buyers | buy rate |
| --- | ---: | ---: |
| $94,000 and up | 7 | 0%  (thin) |
| $44,000 to $94,000 | 7 | 0%  (thin) |
| under $44,000 | 6 | 0%  (thin) |

### Why they pass

| reason | buyers | in their words |
| --- | ---: | --- |
| habit | 14 | "I already run the FPL mini-league and chase people every week, and I'm juggling three sports apps. Another app means another thing I have to nag my mates to sign up for, and they'd ignore it like they ignore half of what goes in the group chat." (P001) · "My group already runs an FPL mini-league and that covers it. Getting friends across two countries to sign up for another thing is a lot of nagging for something that does the same job." (P002) |
| timing | 3 | "I only bother organising something when the World Cup or Euros is on, and it dies a few weeks in. Nothing's on this month, and my friends are split across two countries so getting them all to sign up to yet another app isn't happening." (P008) · "I only organise stuff when a World Cup or Euros is on, and it's the end of November with nothing big on. The office sweepstake already does the job for those, and I wouldn't set up a separate thing for league matches nobody in my group cares about week to week." (P012) |
| trust | 1 | "I already run the sweepstake in a spreadsheet and a WhatsApp group, and it works. Anything that makes my mates sign up for something new is more admin for me, not less, and 'prediction game' still sounds like a betting app to the people in my office." (P003) |
| convenience | 1 | "I already run our FPL mini-league and the office sweepstake, and I spend enough time chasing people as it is. Getting them to sign up for yet another app is more work for me, not less." (P004) |
| need | 1 | "My WhatsApp polls and spreadsheet already work, and the four of us watch matches together on Sundays anyway. Getting everyone to sign up for another app so I can save ten minutes of table updating isn't worth the nagging." (P020) |

### Why they buy

| reason | buyers | in their words |
| --- | ---: | --- |

### What would flip a no

- If my group's FPL league already had a one-tap way to add this with no sign-up friction, or if a couple of mates asked me to start it, I'd try one week.
- If it covered something FPL doesn't, like IPL and Champions League questions in one place for my whole group, and friends could join without a signup wall, I'd try one room.
- Letting people join and pick from the invite link with no sign-up, plus proof it handles a proper office bracket or sweepstake (a draw, a leaderboard for a whole tournament) and not just weekly match questions.
- If people could join and make picks from my link without making an account, or I saw it work for a big group like mine without me chasing anyone.
- If friends could make picks from the invite link without a sign-up, or if it did the table automatically for the office sweepstake and still worked in WhatsApp, so I could drop the spreadsheet.
- If my friends were already asking for it, or if it could run without any sign-up and I didn't have to chase anyone for picks.
- Friends could join from the invite link and pick without signing up, or I saw it already working in a group like mine that stuck with it for a few weeks.
- If a big tournament was about to start and my friends could join with one tap and no sign-up, I'd try it for that tournament.
- If friends could join and pick without making an account, or if I saw a group like mine already playing and it didn't need me to chase anyone.
- If friends could make picks straight from the invite link with no sign-up, and it was a big tournament like the World Cup happening right now.
- If friends could make picks straight from a link in WhatsApp without signing up, and it showed the table and weekly winner automatically so I could drop the spreadsheet.
- A World Cup or Euros mode I could start in one tap with no sign-up needed for friends, and clear proof that it feels like a casual game and not gambling.

20 buyers gave all four price answers. Run founder-pricing's van_westendorp.py on the answers folder.

## Pricing

**Decision (30 Nov 2026): Crow stays free. No subscription, no paid tier.** With only beta testers it's too early to price. Revisit only after phase 0 (3-5 outside rooms playing for 4+ weeks), and then start from the notes below, not from a monthly host plan.

What the research left on file for that day:
- A $4.99/month host tier: 0 of 20 simulated hosts would pay; the acceptable range topped out at ~$5/month.
- Hosts asked, unprompted, for a one-off pass per tournament or season, not a subscription.
- Competitors give automation away free; only US pool hosts charge, per pool (~$10-25 for 10 people).
- Never put a price on what keeps a room alive (auto questions, auto results).

---

<details><summary>Original analysis (kept for reference)</summary>


Inputs: `panel/results.md` (20 simulated hosts), `pricing-curve.md` (19 usable price answers), `competitors.md` (search-snippet research; verify prices on live sites).

### What buyers said
- 0 of 20 simulated hosts would pay $4.99/month or $24.99/year for Crow Plus. The main reason was "need" (12 of 20): the free tier already covers what they do.
- Acceptable monthly range (Van Westendorp): **$1.01 to $5.00**, median "getting expensive" $4.99. So $4.99 sits right at the ceiling, and only for hosts who already want it.
- Their unprompted ask, 10+ times out of 20: **a one-off tournament pass (~$5-10), no subscription.**

### What competitors charge (to verify)
- Football and cricket friend predictors (Superbru, Kicktipp, ESPN footytips, FPL) are free, automation included. The only paid layer is removing ads (Kicktipp about €4.99/yr) or a pass.
- US pool hosts charge the organiser per pool: Golazo $10 for 10 members, Splash $20 for up to 10, OfficePools $25-200 by size. Median about $20 for a 10-person group.

### Recommendation (to test, not decide)
1. **Keep automation free.** Auto-added questions and auto results are the reason to leave WhatsApp, and every competitor gives them away.
2. **The paid thing is a Room Pass per tournament or season**, bought once for the whole room. Test **$9 vs $15** per tournament for the next big event: **IPL 2027 / Euro-style events / PL 2027-28 season**. Contents: extra hand-picked questions for big matches, bigger rooms (50+, for offices), season awards and a recap card, extra admins and no Crow branding on share cards.
3. **A Crowd-fund option:** let members chip in towards the pass ("Sam covered the pass"). This answers "I'm not paying for my friends".
4. **Later, B2B:** an office or company league package (rooms of 100-500, Slack/Teams posting, a branded recap). This is the only segment in the research with a real budget.
5. **No monthly host subscription for now.**

How to test: a "Get the Room Pass" button with a pre-order (or a "notify me + price" page) shown to outside hosts only after week 3 of play. Count clicks and pre-orders. Simulated answers pick what to test; they aren't proof.

</details>

## The offer

Crow isn't charging, so the "buyer" is a **host deciding to start a room for their group**, and the price is their effort and their friends' patience. Built from `panel-v1/results.md` (the 20 hosts who turned down the paid tier), `competitors.md` and `board.md`. Method: the Offers lens (a summary of a published framework, not anyone's words).

Status key: ✅ built · ✅* committed by the founder (Dec 2026), counted as done for this exercise · 🔧 needs building · ❓ decision

### 1. The problem list (in the hosts' words where we have them)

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

### 2. Solutions, scored (value to host 1-5 · cost to deliver 1-5, lower is cheaper)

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

### 3. The stack

**The core: "A league that runs itself."** Follow the Premier League (or IPL, or the Champions League). Every match lands in your room with questions ready. Picks close at kickoff, results come in by themselves, and Monday's standings are ready to drop in the group chat. You set it up once.

**Three bonuses, each killing one objection**
1. **No sign-up to play** (C). Friends tap the link and make a call; they save it with one tap later. Kills "my mates won't sign up."
2. **The Monday card** (F). Crow does the banter starter: who climbed, who's top crow, who ate crow. Kills "the group lives in WhatsApp."
3. **Anyone can win this week** (E). Weekly top crow keeps the bottom half playing. Kills "it fizzles."

**The promise** (instead of a money-back guarantee): *"You'll never type a fixture or a score for a competition you follow."* If a result is wrong, a host fixes it in one tap and every pick is re-scored (✅ Fix result).

**Real urgency only:** the next competition's real first kickoff ("IPL starts on <date>, get your room ready"). No countdown timers.

**The name:** "A league that runs itself" as the line. Check the wording against `apps/web/VOICE.md` before it ships.

### 4. Value equation (host's view, judgement 1-10)

| element | before (Crow today) | after (this stack) | moved by |
| --- | ---: | ---: | --- |
| Dream outcome: "my group's still at it in May" | 6 | 7 | E, F, J |
| Perceived likelihood it works for *my* group | 3 | 6 | C (no sign-up), B, H |
| Time to the result (first questions in the room) | 5 | 8 | A, G |
| Effort and sacrifice (weekly chores, chasing) | 3 | 8 | A, B, D |

Effort and likelihood move most, and they're what the panel complained about. The build list that matters, in order: **C (pick before sign-in), A (auto-add), B (auto-confirm football), F (Monday card default).**

### 5. Re-tests

Pitch v2 (`pitch.md`, v1 kept as `pitch-v1.md`) on the same 20 cards, seed 7. Results below.

#### Result: 4 of 20 would set up a room (20%)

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

#### Re-test 2 (honest pitch v3): 0 of 20 would set up a room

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

## The numbers

> founder-cfo's tool needs a price above zero, and Crow is free, so there is no margin or break-even to compute. This is the cost side only, from `numbers.json` and `cfo-sources.md`. Not financial or tax advice.

### The note

- **Monthly running cost: CAD 10.63 (about USD 6.90)**: a USD 6 droplet plus under USD 1 for the domain. Everything else (Supabase, sports data, error reporting) is on free plans. That's about **CAD 128 a year**.
- **Cost per player:** about USD 0.45 a month at today's 15 players, about USD 0.14 at phase 0 (~50 players), under a cent at 1,000. Infrastructure is not the constraint; the founder's hours are.
- **No startup cash needed.** The build is done.
- **Staying free keeps it this cheap.** Charging money would likely end the free sports-data tiers (their commercial-use terms) and bring paid data plans. Pricing is parked and gets its own research later (`pricing.md`).

### What grows the bill, and when (verify limits on the providers' pages)

| trigger | roughly when | cost step |
| --- | --- | --- |
| Supabase Free: pauses after ~1 week idle, no backups, 500 MB database | now (Crow is on Free) | Pro: +USD 25/month. Consider it once outside rooms rely on Crow; until then, take your own database dumps. |
| Supabase Pro quota (100K MAU, 8 GB, 250 GB egress) | far away (tens of thousands of players) | usage-based overage |
| football-data.org free: 12 competitions, 10 calls/min | more leagues (La Liga etc. are in; MLS, ISL etc. aren't) | ~€12+/month, or API-Football ~$19 |
| CricketData.org: 100 calls/day | several cricket competitions at once (admin alerts already warn when low) | $5.99/month |
| Data providers' commercial-use terms | **before any ads or charging** | read the terms; may require a paid plan |
| Results confirmed by a person in /admin | every match day, more matches = more admin minutes | founder time, not money |

Good news in the architecture: data calls scale with **matches, not rooms** (one fetch per match, shared catalog). 10 rooms or 1,000 rooms cost about the same in API calls.

### The line to watch

**Founder time on result confirmation and support**, not dollars. Every Premier League and Champions League match needs an admin to confirm the score before Crow reveals it. At ~10 PL matches a week plus CL nights, that's a weekly chore that grows with every competition you add, and it's the step the board flagged ("the weekly loop needs people"). The cheapest improvement is **auto-confirm for football** (the stable-two-reads check already designed in `docs/event-packs.md` §6), keeping manual confirmation for cricket.

### Three ways to keep costs flat

1. **Stay on Supabase Free** (as now) and run a scheduled `pg_dump` yourself, since Free has no backups. Move to Pro (USD 25/month) only when outside rooms depend on Crow.
2. **Don't add competitions beyond the free data tiers** until rooms ask for them (`/admin → Up next` already collects demand). Saves €12-30/month per sport.
3. **Auto-confirm football results** (committed by the founder, near future). Saves founder hours every match day, which is the real cost.

### The board's money conditions

- "Data costs arrive before revenue": **resolved by not charging**, as long as the providers' terms allow free, non-commercial use. Check them.
- Everything else the board asked for is about distribution and the weekly loop. See `offer.md`.

## Marketing

**Goal:** phase 0. 3-5 rooms run by people outside the Crow team, 4+ players each, a result revealed every week for 4 weeks (`docs/roadmap.md`).
**Budget:** USD 0 cash, founder hours only (assumption: no budget was given, and Crow has no revenue).
**Evidence:** `panel/results.md` (pitch v3), `panel-v2/results.md`, `competitors.md`, `offer.md`, `cfo.md`. Panel answers are simulated research, never customer quotes.
**Copy rules:** everything follows `apps/web/VOICE.md`. Say room, series, picks, standings, host. Never use "league" (as product copy), "table", or any betting word, not even to say what Crow isn't ("no money, no odds" is out). Say "Free. Points only." instead.

### 1. What the evidence says

- **First audience (highest yes rate in v2):** hosts already doing the chore by hand.
  - WhatsApp scorekeepers (2/5) and office sweepstake runners (1/3).
  - Mid-career people (3/9 overall).
- **Not first:**
  - FPL mini-league organisers (0/4 in both runs).
  - Tournament-only organisers (0/4): wait for a big tournament.
- **The blocker:** every friend has to sign up before their first pick. All 20 hosts raised it in v3. Marketing can't remove it, so **lead with warm, trusted invites** where people will put up with one sign-in, and make that sign-in one tap (Google).
- **Other objections to answer:**
  - "A WhatsApp poll works."
  - "It'll fizzle in two weeks."
  - "Sounds like a betting app."
  - "I'll be the one chasing everyone."
- **Gap vs competitors:** automatic match questions plus the host's own questions, football and cricket in one place, no ads, and nothing that looks like a bookmaker. Superbru's ads are its top complaint, and Crow has none.

### 2. Positioning

1. **(Recommended)** For the friend who keeps the group's match picks in a WhatsApp chat and a spreadsheet, **Crow is the free room that scores itself.** A week of match questions in a tap, results filled in after the final whistle, standings ready for Monday. Unlike a poll and a spreadsheet, nobody has to add it up.
   *Evidence:* every v2 yes named "it scores itself" (P003, P005, P019, P020).
2. For office organisers who run a sweepstake every tournament, Crow is a free prediction game for colleagues. Points only, no ads, nothing HR would blink at.
   *Evidence:* "sounds like betting" came up 4 times in v2. Good second message for offices.
3. For groups split across cities, Crow is the weekly thing that keeps the chat going. It gets the least direct panel support (one host, P009), so keep it as a story, not the headline.

### 3. Channels (pick three)

| channel | why it fits | cost | it worked if |
| --- | --- | --- | --- |
| **1. Seed hosts through current players.** Ask each of the ~15 players: "Who runs picks for your *other* group (work, family, uni)?" Founder sets up the room with that host on a 15-minute call. | Warm trust gets past the sign-up step. It reaches the hand-chore hosts who said yes. | ~1-2 founder hours per room | 5+ named hosts by L-7, and 3+ rooms with 4+ players by L+7 |
| **2. Office organisers through the founder's and players' workplaces.** One message to whoever ran the last office sweepstake. | Office runners said yes, and the no-money position answers HR/betting worries. | ~30 min per office | 1-2 office rooms by L+7 |
| **3. The built-in loop: invite preview and Monday standings card.** Make sure hosts post them. | Every card in a group chat is seen by people who run their own groups. Free, and it compounds. | build time only (link preview and share cards exist) | at least one room started by someone who joined through an invite, by L+16 |

**Not doing, and why:**
- **Paid ads:** no revenue to pay for them, and the blocker is sign-up effort, not awareness. Ads would send strangers to a sign-up wall.
- **TikTok / Instagram content:** no time, and it reaches players, not hosts.
- **Reddit:** only post where a subreddit's rules allow self-promotion (read them first). Lower trust, so the sign-up step costs more. Later, maybe.
- **FPL-first targeting:** 0/8 across both runs.
- **App stores:** it's a PWA, so no app store listing is needed.

### 4. The 30-day calendar

**Launch day (L) = Sat 26 Dec 2026**, the traditional Boxing Day Premier League round, when people are home with family and friends. *Check the fixture date and kickoff times before using it.* This assumes auto-confirm, the voice sweep and read-only Explore have shipped by L-3.

| date | channel | what goes out |
| --- | --- | --- |
| Sat 12 Dec (L-14) | 1 | Message all current players: "Who runs picks for your other group chat?" Collect names. |
| Sun 13 Dec | — | Founder sets up a demo room following the Premier League, with the festive matches added, for screenshots and calls. |
| Mon 14 Dec | 1 | Personal message to each named host (hook 1 or 2) and offer a 15-min setup call. |
| Tue 15 Dec | 2 | Message last year's office sweepstake organiser at 2-3 workplaces (hook 6). |
| Wed 16 Dec | 1, 2 | Follow up with anyone who didn't reply. One follow-up only. |
| Thu 17 - Fri 18 Dec | 1, 2 | Setup calls. The host follows the Premier League and adds the festive matches. Founder watches where they stumble and notes it. |
| Sat 19 - Sun 20 Dec | 3 | Check each new room's invite preview in WhatsApp, and fix anything that looks off. |
| Mon 21 Dec (L-5) | 1 | Hosts send invite links to their groups (hook 3 in the host's own words). Founder checks how many friends joined. |
| Tue 22 Dec | — | Founder messages hosts whose friends haven't joined: is sign-in the snag? Write it down. |
| Wed 23 Dec (L-3) | — | Committed items live. Re-check one full flow on a phone: invite → sign in → pick. |
| Thu 24 - Fri 25 Dec | — | Quiet. The 1-hour reminders do the nudging; no extra posts. |
| **Sat 26 Dec (L)** | 3 | Boxing Day matches. Results come in by themselves. Hosts drop the first standings card in their chat. |
| Sun 27 - Mon 28 Dec | 3 | Monday standings card. Ask each host for one line: what worked, what didn't. |
| Tue 29 Dec | 1 | Hosts add the next round's questions. Founder checks every room has questions open. |
| Wed 30 Dec - Fri 1 Jan | — | Watch the numbers (section 6). Quiet room → a one-line check-in with its host. |
| Sat 2 Jan (L+7) | 1 | Week-1 check: rooms with 4+ players and a revealed result. Ask happy hosts: "Who else runs picks in a chat you're in?" (hook 9) |
| Mon 4 Jan | 3 | Second Monday card. Note who's climbing (it's in the card). |
| Tue 5 - Fri 8 Jan | 1, 2 | Second wave: set up rooms for hosts referred by first-wave hosts. |
| Sat 9 Jan | — | Matchday. Nothing to post; Crow runs. |
| Mon 11 Jan (L+16) | — | Review: activation, first-pick rate, rooms from invitees. Decide: keep going, or fix sign-up first. |

**When there's nothing new to say:** don't post. The product's own rhythm (new questions, 1-hour reminders, results, Monday standings) is the content. The founder's job is checking in with hosts one to one.

### 5. Ten hooks

Each hook answers one objection. They're written for a personal message or a share preview, not ads. Voice-reviewed against VOICE.md (30 Nov 2026). Hooks 5 and positioning 1 ("results filled in") hold only once auto-confirm ships with no host step for event-pack results; until then use "Final whistle, result in. Your host taps once, Crow does the rest."

1. *(scorekeeper, "a poll works")* "You still add up the picks by hand? Crow does the sums. You just ask the questions."
2. *(chore)* "Follow the Premier League and add the week's match questions in a tap."
3. *(invite, sign-up)* "Tap the link, sign in with Google, call it. Takes a minute."
4. *(fizzle)* "New week, new top crow. Bottom of the standings? Win this week anyway."
5. *(results)* "Final whistle, result in. Nobody has to type a score."
6. *(office, "sounds like betting")* "Match picks for the office. Just points and bragging rights. No ads."
7. *(group in two countries)* "Different cities, same group chat, one set of standings."
8. *(chasing)* "Friends who haven't picked get a nudge an hour before picks close. No chasing for you."
9. *(referral, from a happy host)* "Know someone else who keeps everyone's picks in a spreadsheet?"
10. *(festive timing; real deadline only)* "Boxing Day picks close at kickoff." (True for event-pack questions, which close at kickoff; not for a host's own questions.)

### 6. Budget and numbers

- **Cash:** USD 0. Running cost stays CAD 10.63/month (`cfo.md`).
- **The most to spend winning a room:** there's no revenue, so the limit is founder time. **About 2 hours per room that gets past week 4.** Phase 0 is then about 10 hours across 5 rooms. If a room needs more than that to stay alive, the product needs fixing, not more hand-holding.
- **Three numbers to watch every Monday** (`docs/analytics.md`; outside rooms only):

| number | where | change something if |
| --- | --- | --- |
| Invited players who pick within a day | `analytics.first_picks` → `picked_day_1_pct` | under 60%: sign-up is losing people. Prioritise pick-before-sign-in. |
| Rooms activated in 7 days (4+ players, a revealed result) | `analytics.room_cohorts` → `activated_pct` | under 40%: the setup call or the invite step isn't working |
| Rooms still picking in week 4 | `analytics.room_cohorts` → `playing_week_4_pct` | under 40%: retention first, no more outreach |

Next in the pack: `/founder-brand`, then `/founder-launch`.

## Brand

Crow is already named, live at playcrow.app, and has a logo (`apps/web/brand/crow.svg`), a voice (`apps/web/VOICE.md`) and a design system (`apps/web/DESIGN.md`). It has also been renamed twice (Predikt, then Verdict). So this run **audits the brand against what the pack found** instead of generating new names.

Positioning it must serve (`marketing.md`): for the friend who keeps the group's match picks in a WhatsApp chat and a spreadsheet, **Crow is the free room that scores itself.**

### 1. The name: keep "Crow"

**Why it works**
- The idiom covers both emotional moments: you **crow** when you call it, and you **eat crow** when you don't.
- It's one syllable, easy to say out loud in a group chat, and reads at 32px as a single glyph.
- It carries no gambling connotation. That matters: "sounds like a betting app" came up in both free-offer panels (4 hosts each).

**Risks**
- It's a common English word, so you can't own search results for "crow". "playcrow" is the searchable handle, and it should be the same everywhere.
- There are existing CROW-type marks near software and games. A search found these (none verified on the registers):
  - [CROWS CROWS CROWS](https://www.ipo.gov.uk/t-tmj/tm-journals/2025-026/UK00004218184.html) (UK application, classes 9/41/42, games)
  - [THE CROW](https://trademark.justia.com/972/31/n-97231074.html) (US, class 41)
  - [CREATIVE CROW](https://www.ipo.gov.uk/t-tmj/tm-journals/2026-009/UK00004337445.html) (UK application, classes 9/42)
  - a plain [CROW](https://trademark.justia.com/975/00/crow-97500225.html) US record (class not confirmed)
- **No app named "Crow" showed up among sports-prediction apps** in a 2026 store search ([example results](https://apps.apple.com/app/id6450757084)), and no competitor in `competitors.md` has a similar name.

**Checks for you to finish** (public searches only; a trademark lawyer confirms; nothing is protected until you register it). Search **CROW** and **PLAYCROW** in **class 9** (downloadable software), **class 41** (online games and entertainment) and **class 42** (software as a service):
- Canada, [CIPO](https://ised-isde.canada.ca/cipo/trademark-search/srch): your home market
- US, [USPTO](https://tmsearch.uspto.gov)
- UK, [UKIPO](https://trademarks.ipo.gov.uk/ipo-tmtext): Premier League audience
- EU, [EUIPO](https://euipo.europa.eu/eSearch)
- India, [IP India](https://tmrsearch.ipindia.gov.in): IPL audience

**Domain and handles**
- You own playcrow.app. Check whether playcrow.com is free.
- Check @playcrow on Instagram, TikTok, X and YouTube, and reserve it even if you won't post yet.

### 2. Promise and tagline

- **Promise (new):** *"Every pick counted fairly. Nobody does the sums."* This is what a host can count on every week. It joins the existing trust line ("Same points for everyone") with the panel's reason to say yes ("it scores itself").
- **Taglines:**
  1. **Keep "Call it. Crow about it."** It's the brand, it's player-facing, and it's already on the landing page and the share image.
  2. *"The room that scores itself."* For hosts: invites, outreach, the Explore page.
  3. *"Free. Points only. Bragging rights."* For offices and anyone wary of betting apps. It's the approved way to say "not gambling" without banned words.

Recommendation: keep 1 as the tagline, and use 2 as the line aimed at hosts.

### 3. Voice

VOICE.md already defines it ("the friend who keeps score at the pub"). In three words:

| adjective | do | don't |
| --- | --- | --- |
| **Quick** | "Picks close at 8pm." | "Please be advised that the deadline for submissions…" |
| **Cheeky** (at the two crow moments only) | "Called it. Crow about it." / "Time to eat crow." | Puns in rules, scoring or errors |
| **Fair** | "Same points for everyone. Picks stay hidden until they lock." | "No money, no odds": even denying it, betting words put betting in people's heads |

**Before → after** (`pitch.md`, line 4):
> Before: "Play points only. No money, no odds, no ads. Free for you and your friends."
> After: "Free for you and your friends. Points only, no ads."

### 4. The look (from DESIGN.md and global.css, with contrast checked)

| token | hex (computed from the OKLCH tokens) | job |
| --- | --- | --- |
| primary (rose) | #ff2056 | the action colour |
| accent (ember) | #fe9a00 | highlights |
| win (green) | #4fc24a | outcome: called it |
| activity (cyan) | #00b6d5 | activity feed |
| ink | #020618 | text (light mode) |
| night | #09090b | background (dark mode) |

**Contrast (WCAG 2.2 AA, which PRODUCT.md targets; 4.5:1 for normal text, 3:1 for large text and UI parts)**

| pair | ratio | verdict |
| --- | ---: | --- |
| ink on white | 20.2 | ✅ |
| muted text on white | 4.77 | ✅ |
| **white text on rose button** (54 `bg-primary` uses) | **3.59** | ❌ normal text · ✅ large text and button shape |
| **win green text on white** (55 `text-win` uses, e.g. success alert, badge) | **2.29** | ❌ |
| activity cyan on white | 2.42 | ❌ as text (OK as a fill) |
| ember on white | 2.15 | ❌ as text · ink on ember 9.40 ✅ |
| rose, ember, green on night (dark mode) | 5.3 / 9.3 / 8.7 | ✅ |

**Dark mode passes. Light mode fails for button labels and win text.** Smallest fix:
- add a darker `win` text shade for light mode only;
- either darken the rose slightly for filled buttons, or check that button labels meet the large-text size.

These are design decisions: suggested as a separate task, not changed here.

**Two brand notes**
- **Primary rose is also the loss colour** (`--loss` = `--primary`). PRODUCT.md says to keep win/loss colours "scoped to outcome semantics only", yet the main action button is the same colour as "you lost". Consider giving loss its own shade.
- **Type:** Fira Code (monospace) for everything is distinctive and on brand for a scorekeeper. Keep it, but watch long body text on phones. It's a choice to keep an eye on, not a problem.

**Logo:** keep CrowTile / CrowGlyph. Make sure the glyph works at 32px on a WhatsApp link preview image. The invite preview uses `og-image.jpg` for every room, so the glyph and tagline there carry the brand into the group chat.

### 5. The first five touchpoints

| # | touchpoint | today | change |
| --- | --- | --- | --- |
| 1 | **Invite link preview in WhatsApp** (the real first impression) | "Join *Room* on Crow" · "4 friends playing · 3 questions open · *Series*" | ✅ Strong social proof. Fallback text could lead with the promise: "Free picks for your group chat. Crow does the scoring." |
| 2 | **Landing page** | "Call it. Crow about it." · rules list | Two lines go stale or break VOICE: "Match results are checked by the Crow team before they're revealed" (wrong once auto-confirm ships) and "No real money. Ever." ("money" is banned in UI). Both belong in today's voice sweep. |
| 3 | **Sign-in** (the blocker) | required before the first pick | Until pick-before-sign-in exists, say why in one line on the sign-in screen: "Sign in once so your picks count." Make Google the first button. |
| 4 | **First pick and first result** | "Pick locked in." → "Result in" · "Called it / Missed it" | ✅ On voice. |
| 5 | **The reply to the first complaint** (wrong result, unfair score) | Fix result exists; no written reply | Write the reply now: "You're right, that one was wrong. It's fixed and everyone's picks are re-scored." Plain, owns it, says what changed. |

Next in the pack: `/founder-ops`, then `/founder-launch`.

## Operations

Crow is software run by one founder plus a second platform admin, so this maps the ops skill onto that:
- **suppliers** are the services Crow runs on;
- **people** are the two admins;
- **routines** are match day, Monday and releases.

Costs are unchanged from `cfo.md` (CAD 10.63/month), so `numbers.json` isn't updated.

### 1. The weekly cycle (★ = a player sees it)

**Automatic** (pg_cron in Supabase, from the migrations)

| job | when | what it does |
| --- | --- | --- |
| `sync-fixtures` | every 3 h | fixtures and kickoff changes from football-data.org / CricketData.org |
| `publish-scheduled-predictions` | every minute | scheduled questions go live ★, one push per set |
| `fixture-results` | every 15 min | fetches scores for matches rooms have questions on |
| `push-result-needed` | every 10 min | ⏳ nudges hosts whose own questions need a result |
| `weekly-jobs` | Mondays, hourly retries | weekly standings snapshot, top crow, standings push ★ |
| `series-weekly-topup` | Mon 00:05 UTC | weekly top-up ★ |

**By a person**

| step | who | when |
| --- | --- | --- |
| Confirm football results in `/admin → Results` | either admin | after each match ★ (until auto-confirm ships, which you've committed to) |
| Confirm cricket results | either admin | after each match ★. Stays manual (`event-packs.md`, decision 4). |
| Hosts reveal their own questions | room hosts | after the event ★ |
| Monday review: analytics, stuck rooms | founder | Monday, 10 min (`docs/analytics.md`) |
| Releases | founder | when ready: `git tag vX.Y.Z` → `release.yml` |

### 2. Suppliers (the services Crow runs on)

| service | job | plan / cost | limit to watch | fallback |
| --- | --- | --- | --- | --- |
| **Supabase** | database, auth, realtime, cron, edge functions, push pipeline | Free, $0 | 500 MB database, egress, idle pause, **no backups** (`cfo-sources.md`) | Pro, USD 25/month |
| **DigitalOcean** | droplet serving the static build (nginx) | Basic 1 GB, USD 6 | none at this size (it only serves files) | any static host. The build is plain files (`server-setup.md`). |
| **Cloudflare Registrar** | playcrow.app | < USD 1/month | renewal date: turn on auto-renew | none. Losing the domain breaks every invite link. |
| **football-data.org** | football fixtures and scores | Free | 10 calls/min, 12 competitions, **commercial-use terms** | API-Football (~USD 19/month), behind the existing adapter |
| **CricketData.org** | cricket fixtures and scores | Free | 100 calls/day (admin alerts warn when low) | USD 5.99/month plan |
| **Sentry** | error reports | Free | event quota | turn down the sample rate |
| **Google Cloud (OAuth)** | Google sign-in | Free | **brand verification** after any name/logo change (`crow-launch.md`) | email sign-in |
| **GitHub Actions** | CI and release | Free | minutes quota | build locally and rsync |

Open questions: football-data.org's and CricketData.org's commercial-use terms. They matter only if Crow ever charges or shows ads.

### 3. People

| role | who | load in phase 0 |
| --- | --- | --- |
| Founder: build, releases, outreach to hosts, Monday review | you | evenings and weekends |
| Second platform admin: confirms results, backs up support | the second admin | match days |

**Match-day cover rota** (until auto-confirm ships): agree who confirms results on each match day, mainly weekend PL afternoons, CL Tuesday/Wednesday nights and IPL evenings. The admin alerts go to both of you, so whoever is free takes it. If neither can, results wait, picks stay locked, and nothing breaks; it's just later.

### 4. Routines (one page each)

**A. Match day** (until auto-confirm)
1. An admin alert arrives: results ready to confirm.
2. Open `/admin → Results` and check each score against a second source (a news site or the league's own page).
3. Confirm. Crow reveals the answer in every room and sends one push per room.
4. Cricket, rain or DLS: check the official result before confirming. If there's no result, mark it called off and everyone gets their points back.

**B. A wrong result (the first complaint)**
1. Reply within the day: "You're right, that one was wrong. It's fixed and everyone's picks are re-scored." (`brand.md`)
2. For an event-pack question, use `/admin → Results` and confirm again with the right answer. That fixes every room Crow revealed.
3. For a host's own question, the host uses Fix result.
4. Check the room's Activity shows the fix.

**C. Monday**
1. `select * from private.weekly_job_runs` (or the admin page). Every series processed? If not, run `select private.run_weekly_jobs()`.
2. Spend 10 minutes on the analytics review (`docs/analytics.md`). Note any room with no open questions for 5+ days.
3. Send a one-line check-in to the host of any quiet room (marketing plan, channel 1).

**D. Release**
1. `npm run check` passes locally. Run the voice-reviewer on copy changes and the rls-reviewer on database changes.
2. Apply migrations first, then deploy edge functions if changed, then tag the web release.
3. Check `/version.json` and do one phone flow: open the app, see your rooms, make a pick.
4. Rollback: re-run `release.yml` for the previous tag, or point `current` back at `previous` on the droplet (`server-setup.md`).

**E. Backups** (new: Supabase Free has none)
1. Weekly, run `pg_dump` of the database into private storage you control, e.g. from a GitHub Actions scheduled job with the connection string as a secret, or by hand.
2. Once a month, restore the latest dump into a local Supabase (`supabase start`) and check a room loads. A backup you've never restored is a guess.

**F. Data feed outage**
1. An admin alert says a competition is failing to sync.
2. Nothing breaks: questions stay locked, and hosts can reveal by hand.
3. Check the provider's status or your daily limit. For results, confirm by hand in `/admin` with the score from a news source.

### 5. Tools (the smallest stack)

Already in place and enough for phase 0: Supabase, the droplet, GitHub, Sentry, `/admin`, and the analytics SQL views.
- **One addition:** a free uptime check on playcrow.app and the invite-preview function, emailing you if either is down. Most free uptime services cover this.
- **No payments, bookkeeping or support tools.** Crow is free; support is your email (`hello@playcrow.app`, `crow-launch.md`).

### 6. Licences, law and policies (checklist, not legal advice)

You're in Canada, with players in the UK and India and possibly the EU. Rules differ by place and change; confirm each with the official source or a professional.

- [ ] **Keep it a free points game.** No paid entry, no prizes with cash value, points with no cash value. That's what keeps Crow clear of lottery and gambling rules. Adding paid entry or prizes changes the legal picture, so get advice before either.
- [ ] **Privacy.** Crow stores accounts and emails and sends error reports. Check:
  - Canada: [Office of the Privacy Commissioner](https://www.priv.gc.ca) (PIPEDA; whether it applies to a free hobby app is itself a question to confirm)
  - UK: [ICO](https://ico.org.uk), the UK GDPR for UK players
  - EU: GDPR, if EU players join
  - India: the [Digital Personal Data Protection Act](https://www.meity.gov.in) for IPL players
  - What's already done: Terms, a privacy policy, account deletion, and Sentry named as a processor (`docs/error-reporting.md`).
- [ ] **Minimum age:** the Terms already require 13+ (`LEGAL_MIN_AGE` in `features/legal/lib/legal.ts`). Confirm 13 is right for each market; some set a higher age for consent to data processing.
- [ ] **Sports data terms:** attribution and commercial use, for football-data.org and CricketData.org.
- [ ] **Branding:** no club crests or league logos, team names as plain text, never "official" (already in `event-packs.md`).
- [ ] **Business registration:** not needed for a free hobby project in most places. Revisit before any revenue.
- [ ] **Trademark:** the checks in `brand.md`.

### 7. Risk register

| # | risk | likelihood | impact | plan |
| --- | --- | --- | --- | --- |
| 1 | **Database lost or corrupted, with no backup** (Free plan) | low | **severe**: every room's history | Routine E: weekly dump plus monthly restore test. Pro when outside rooms rely on Crow. |
| 2 | **A wrong result revealed in every room at once** | medium | high: trust | Auto-confirm checks the score is the same on two reads (`event-packs.md`). Routine B. Cricket stays manual. |
| 3 | **Neither admin free on a big match day** | medium | medium: late results | Rota. Auto-confirm for football removes most of it. |
| 4 | **Data provider changes its free tier or limits** | medium | medium | One adapter per provider. Fallbacks in section 2. Hosts can reveal by hand. |
| 5 | **Supabase project paused or quota hit** | low | high | Watch usage on the dashboard monthly. Pro is one click and USD 25/month. |
| 6 | **Domain or certificate expires** | low | **severe**: every invite link dies | Auto-renew on. Certificate renewal automated on the droplet (`server-setup.md`). Calendar reminder 30 days before. |
| 7 | **Push notifications stop** (key or function broken) | low | high: the weekly rhythm stops | Uptime check (section 5). Test one push after every edge-function deploy. |
| 8 | **Founder busy or burnt out** | medium | high | Keep the cycle automatic. The second admin can confirm and reply. Write routines down (this file). |
| 9 | **Abuse in a public room** (names, Room talk) | low now | medium | Room talk is preset phrases only. Host removal exists. Reporting comes before any free text (roadmap). |
| 10 | **Google sign-in breaks after a brand change** | low | high: blocks new players | Change name or logo only with time for verification (`crow-launch.md`). Email sign-in stays as a fallback. |

Next in the pack: `/founder-launch`, then `/founder-plan`.

## Launch plan

**Launch day (L): Sat 26 Dec 2026**, the Boxing Day Premier League round (`marketing.md`). Today is Mon 30 Nov, so there are 26 days.
**Owners:** **F** = founder, **A** = second platform admin, **H** = a seed host.
**Times:** UK time, since that's when matches kick off, with Toronto (ET, UK −5) in brackets. Check every kickoff against the published fixtures first.

### 1. The real test (before anything else)

The panels were simulated: 4/20 hosts on the no-sign-up pitch (v2), and 0/20 on the honest one (v3). Now real hosts decide.

**The test:** 5 real hosts, named by current players, each start a room on the release with your committed items, for the festive matches.

**Success lines, written down now, before anyone plays:**
- **3 of 5 hosts** get **4+ friends** making a pick in week 1.
- **60%+ of invited friends** make a pick within a day of the invite. This tests the sign-up step directly.
- **3 rooms** still have a revealed result every week through **L+30**.

**How to read it:**
- If real hosts beat the panel (likely, since a friend's invite earns trust), the sign-up wall is survivable for warm invites, and you keep growing through hosts.
- If invited friends fall short of 60%, believe the real friends over the panel, and **pick-before-sign-in becomes the next build** (`offer.md`).

### 2. Countdown

#### Week 1: Mon 30 Nov – Sun 6 Dec: foundations

| task | owner | due |
| --- | --- | --- |
| Voice sweep, including the landing lines "No real money. Ever." and "checked by the Crow team" (`brand.md`) | F | **Mon 30 Nov** |
| Weekly `pg_dump` backup plus one test restore (`ops.md`, routine E) | F | Sun 6 Dec |
| Domain auto-renew on. Free uptime check on playcrow.app and the invite preview. | F | Wed 2 Dec |
| Trademark, playcrow.com and @playcrow handle checks (`brand.md`) | F | Sun 6 Dec |
| **Auto-confirm football results**: build and test on finished fixtures ★ | F | Sun 13 Dec |
| Ask current players: "Who runs picks for your other group?" (early start on L-14) | F | Sun 6 Dec |

#### Week 2: Mon 7 – Sun 13 Dec: build done, outreach starts

| task | owner | due |
| --- | --- | --- |
| **Read-only room view without an account** (Explore) ★ | F | Fri 11 Dec |
| Sign-in screen: "Sign in once so your picks count", with Google first (`brand.md`) | F | Fri 11 Dec |
| Release with the committed items. Phone flow checked (`ops.md`, routine D). | F | **Sat 12 Dec** ★ |
| Demo room following the Premier League, with the festive matches added | F | Sat 12 Dec |
| **L-14, Sat 12 Dec:** personal messages to the named hosts and 2-3 office organisers (`marketing.md`, hooks 1, 2, 6) | F | Sat 12 Dec |
| Match-day rota agreed for 19 Dec – 3 Jan | F + A | Sun 13 Dec |

#### Week 3: Mon 14 – Sun 20 Dec: setup calls and soft open

| task | owner | due |
| --- | --- | --- |
| 15-minute setup calls. Hosts follow the Premier League and add the festive matches. Note every stumble. | F + H | Fri 18 Dec |
| Check each room's invite preview in WhatsApp | F | Fri 18 Dec |
| **Soft open, Sat 19 – Sun 20 Dec:** your own 15 players play the weekend's matches on the new release. Auto-confirm, pushes and standings are tested for real. | F + A | Sun 20 Dec |
| Fix what the soft open found | F | Tue 22 Dec |

#### Week 4: Mon 21 – Sat 26 Dec: invites and launch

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

### 3. Launch day: Sat 26 Dec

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

### 4. The first 30 days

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

_The panel is simulated buyers and the numbers are projections from your inputs. Confirm demand with real customers and costs with real quotes before you spend. Not financial, legal or tax advice._
