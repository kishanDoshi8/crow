# Board brief: Crow

(Everything a stranger needs. Facts are from the founder's repository docs, November 2026.)

## The idea
See below, copied from founder/idea.md.

# Crow (playcrow.app)

- What it is: a free, private prediction game for friend groups. Someone asks a question ("Who wins the derby on Sunday?"), everyone makes a call before the deadline using play points (no real money), and Crow keeps score across a series/season with weekly standings, awards and share cards.
- Who it is for: friend groups, office groups and family chats that already argue about sport (Premier League, Champions League, IPL, World Cup, ICC cricket) and currently run predictions on WhatsApp, spreadsheets or a generic sports-predictor app. The person who matters most is the room host/organiser who sets things up and keeps it going each week.
- What it sells, at what price: nothing yet (free, no ads). Monetisation ideas being considered: a ~$4.99 paid tier for hosts covering automation (questions auto-added for every match, results filled in automatically) and premium "event packs" (more competitions, curated per-match extra questions, suggestions); possibly per-season or per-tournament passes.
- Where and how: installable web app (PWA) at playcrow.app, mobile first, push notifications. Players join a room through an invite link/code from a friend. Growth today is word of mouth from the founder's own circle.
- Budget and constraints: built and run by one developer (plus a second admin) as a side project. Runs on Supabase + a small DigitalOcean droplet; sports data from free tiers (football-data.org, CricketData.org) whose commercial-use terms need paid plans (~€12-30/month per sport) once Crow charges. Brand rule: must never look or sound like gambling (no odds, no "bets", no real-money stakes).

## What exists today (built and live)
- Rooms (private by default, public ones listed in Explore), up to 50 members; join by invite link, code or join request.
- Series (a season or a month): each player gets a points wallet, puts points on picks, weekly top-up; standings by net points; weekly "Top crow", awards, podium, share cards.
- Question types: multiple choice with options; host writes them or adds them from **event packs**: follow a competition (Premier League, Champions League; cricket with admin-confirmed results) and add ready-made questions per match in a tap ("Who wins (90 minutes)?", "Both teams to score?", "Three or more goals?", "Who goes through?"). Crow reveals results for pack questions after a platform admin confirms the score.
- Push notifications (new question, 1 hour left, result in, weekly standings), Room talk (reactions and preset phrases, no free chat), player profiles with head-to-head, offline-capable PWA, desktop layout.
- Built solo; the database enforces all game rules (security rules tested in CI).

## Traction
- About 15 regular players, essentially the founder's own friends, running weekly series on Premier League, Champions League, World Cup, IPL and ICC fixtures.
- Current goal ("phase 0"): 3 to 5 rooms owned by people outside the Crow team, each with 4+ players and a revealed result every week for 4 weeks. Not yet reached; the team has not decided how to find those first outside rooms.
- Targets they track: 40%+ of new rooms activated in week 1, 40%+ still playing in week 4, 60%+ of new players pick within a day.

## Costs
- Supabase, a small droplet, a domain. Sports data on free tiers today; paid plans (~€12-30/month per sport) needed before charging money. One founder's evenings.

## The founder's question
"We are not charging anyone yet. What does product-market fit look like for this, and how could we charge? e.g. $4.99 for automation (API), or premium event packs and suggestions. Challenge the idea."
