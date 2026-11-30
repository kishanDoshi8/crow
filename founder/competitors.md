# Crow: competitors and the gap

Researched 2026-11-30, public sources only. **Caveat:** page fetching was blocked in this session (every direct fetch, e.g. superbru.com, officepools.com, golazo.us, runyourpool.com, failed DNS). Every fact below comes from web-search result snippets of the linked pages, not from reading the pages in full. Check prices on the live pages before relying on them. Full rows: `competitors.csv`.

## 1. The table (most direct first)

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

## 2. Price range (what a host pays)

Two markets with very different prices:

- **UK/EU/India/AU football and cricket predictors are free.** Superbru, Kicktipp, footytips, Super 6, FPL and Dream11 all cost nothing to host. The only paid layer found is **ad removal** (Kicktipp €4.99/yr per user; Superbru, price unknown), plus quote-based corporate packages (Kicktipp Pro, tippevent).
- **US pool managers charge the organiser per pool**, scaled by size:
  - 10-person group: Golazo $10, Splash $20, OfficePools $25 (lowest $10, **median $20**, highest $25)
  - Across all organiser tiers found: lowest €4.99/yr (Kicktipp ad-free), median ~$40, highest $200 (OfficePools Platinum). Corporate branded games run higher (tippevent from 490).

So hosts do pay, but in the US-pool world, and mostly for **size, multiple admins and handling money**. They don't pay for fixtures being auto-loaded, because Superbru and Kicktipp do that for free.

## 3. Positioning map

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

## 4. Complaints, ranked

The evidence is thin throughout. I couldn't open the review pages, and no Reddit threads came up in search.

1. **Ads are intrusive (Superbru).** Game Brain's summary of 1,260 Play reviews names monetisation as the top complaint, including forced loud video ads: "The ads are too much and you can't close the ads" ([Game Brain](https://gamebrain.co/game/superbru-predictor-fantasy)). Superbru itself says the free tier depends on ads ([help](https://superbru.reamaze.com/kb/ads)). *1 source, aggregated.*
2. **Account, login and verification friction (Super 6).** Sky forum threads report "play paused", wiped scores and fingerprint-login failures ([1](https://helpforum.sky.com/t5/Mobile-Apps-Websites/Super-6-moibile-app-play-paused-for-routine-checks/m-p/5099814), [2](https://helpforum.sky.com/t5/Mobile-Apps-Websites/Super-6-app/m-p/5132572), [3](https://helpforum.sky.com/t5/Mobile-Apps-Websites/Super6-login-problems/m-p/5061330)), and one app review complains about a sudden age-verification request ([IE App Store](https://itunes.apple.com/ie/app/soccer-saturday-super-6/id662094510?mt=8)). *3+ threads.*
3. **Friends drift away mid-season (FPL).** One columnist writes that friends "have mostly abandoned the mini league" ([inkl](https://www.inkl.com/news/fantasy-premier-league-a-compelling-refuge-of-fatalism-and-black-humour)), and a forum thread describes 4 of 12 leaving a friends' league ([Footballguys](https://forums.footballguys.com/topic/753459-losing-up-to-4-teams-disband-or-continue/)). *Thin.*
4. **Clunky design (footytips).** One App Store review calls it clunky and poorly laid out ([App Store](https://itunes.apple.com/au/app/footytips/id335530215?mt=8)). *Thin.*
5. **Crashes (Kicktipp).** One review reports repeated hangs, and the developer replied that the bug was fixed ([App Store DE](https://apps.apple.com/de/app/kicktipp/id570703120?l=en)). *Thin.*
6. **Rigid host tools (Splash/RunYourPool).** Splash's own help pages say commissioners "cannot delete individual games or override results" and that a contest set up in the wrong format has to be deleted and recreated. Unpaid fees can lock a contest ([handbook](https://intercom.help/splashsports-helpcenter/en/articles/12415257-splash-sports-commissioner-handbook), [troubleshooting](https://intercom.help/splashsports-helpcenter/en/articles/14644226-commissioner-troubleshooting-contest-member-issues)). *Vendor docs, not user reviews.*

## 5. The gap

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

## 6. The threat

1. **WhatsApp.** Its 2026 poll update added end times that lock voting ([blog](https://blog.whatsapp.com/your-group-chats-upgraded-introducing-better-polls-all-and-more?lang=en)). One more step, tallying results across polls, would cover much of a casual group's needs, and it already lives where the group is.
2. **Superbru.** It already has private pools, cricket and football, 80+ tournaments and a per-tournament paid pass. Adding custom host questions would be a small feature for it.
3. **Dream11 in India.** It has 250M+ registered users, is now free-to-play and is pivoting to a match-time "second screen" product ([Outlook Business](https://www.outlookbusiness.com/amp/story/news/dream11-pivots-to-second-screen-sports-entertainment-after-real-money-gaming-ban)). A friends-prediction feature in that app would reach IPL groups at a scale Crow can't match.
