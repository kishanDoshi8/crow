# Ops: how Crow runs, week to week

Crow is software run by one founder plus a second platform admin, so this maps the ops skill onto that:
- **suppliers** are the services Crow runs on;
- **people** are the two admins;
- **routines** are match day, Monday and releases.

Costs are unchanged from `cfo.md` (CAD 10.63/month), so `numbers.json` isn't updated.

## 1. The weekly cycle (★ = a player sees it)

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

## 2. Suppliers (the services Crow runs on)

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

## 3. People

| role | who | load in phase 0 |
| --- | --- | --- |
| Founder: build, releases, outreach to hosts, Monday review | you | evenings and weekends |
| Second platform admin: confirms results, backs up support | the second admin | match days |

**Match-day cover rota** (until auto-confirm ships): agree who confirms results on each match day, mainly weekend PL afternoons, CL Tuesday/Wednesday nights and IPL evenings. The admin alerts go to both of you, so whoever is free takes it. If neither can, results wait, picks stay locked, and nothing breaks; it's just later.

## 4. Routines (one page each)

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

## 5. Tools (the smallest stack)

Already in place and enough for phase 0: Supabase, the droplet, GitHub, Sentry, `/admin`, and the analytics SQL views.
- **One addition:** a free uptime check on playcrow.app and the invite-preview function, emailing you if either is down. Most free uptime services cover this.
- **No payments, bookkeeping or support tools.** Crow is free; support is your email (`hello@playcrow.app`, `crow-launch.md`).

## 6. Licences, law and policies (checklist, not legal advice)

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

## 7. Risk register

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
