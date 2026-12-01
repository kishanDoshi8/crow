# Brand: Crow (audit)

Crow is already named, live at playcrow.app, and has a logo (`apps/web/brand/crow.svg`), a voice (`apps/web/VOICE.md`) and a design system (`apps/web/DESIGN.md`). It has also been renamed twice (Predikt, then Verdict). So this run **audits the brand against what the pack found** instead of generating new names.

Positioning it must serve (`marketing.md`): for the friend who keeps the group's match picks in a WhatsApp chat and a spreadsheet, **Crow is the free room that scores itself.**

## 1. The name: keep "Crow"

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

## 2. Promise and tagline

- **Promise (new):** *"Every pick counted fairly. Nobody does the sums."* This is what a host can count on every week. It joins the existing trust line ("Same points for everyone") with the panel's reason to say yes ("it scores itself").
- **Taglines:**
  1. **Keep "Call it. Crow about it."** It's the brand, it's player-facing, and it's already on the landing page and the share image.
  2. *"The room that scores itself."* For hosts: invites, outreach, the Explore page.
  3. *"Free. Points only. Bragging rights."* For offices and anyone wary of betting apps. It's the approved way to say "not gambling" without banned words.

Recommendation: keep 1 as the tagline, and use 2 as the line aimed at hosts.

## 3. Voice

VOICE.md already defines it ("the friend who keeps score at the pub"). In three words:

| adjective | do | don't |
| --- | --- | --- |
| **Quick** | "Picks close at 8pm." | "Please be advised that the deadline for submissions…" |
| **Cheeky** (at the two crow moments only) | "Called it. Crow about it." / "Time to eat crow." | Puns in rules, scoring or errors |
| **Fair** | "Same points for everyone. Picks stay hidden until they lock." | "No money, no odds": even denying it, betting words put betting in people's heads |

**Before → after** (`pitch.md`, line 4):
> Before: "Play points only. No money, no odds, no ads. Free for you and your friends."
> After: "Free for you and your friends. Points only, no ads."

## 4. The look (from DESIGN.md and global.css, with contrast checked)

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

## 5. The first five touchpoints

| # | touchpoint | today | change |
| --- | --- | --- | --- |
| 1 | **Invite link preview in WhatsApp** (the real first impression) | "Join *Room* on Crow" · "4 friends playing · 3 questions open · *Series*" | ✅ Strong social proof. Fallback text could lead with the promise: "Free picks for your group chat. Crow does the scoring." |
| 2 | **Landing page** | "Call it. Crow about it." · rules list | Two lines go stale or break VOICE: "Match results are checked by the Crow team before they're revealed" (wrong once auto-confirm ships) and "No real money. Ever." ("money" is banned in UI). Both belong in today's voice sweep. |
| 3 | **Sign-in** (the blocker) | required before the first pick | Until pick-before-sign-in exists, say why in one line on the sign-in screen: "Sign in once so your picks count." Make Google the first button. |
| 4 | **First pick and first result** | "Pick locked in." → "Result in" · "Called it / Missed it" | ✅ On voice. |
| 5 | **The reply to the first complaint** (wrong result, unfair score) | Fix result exists; no written reply | Write the reply now: "You're right, that one was wrong. It's fixed and everyone's picks are re-scored." Plain, owns it, says what changed. |

Next in the pack: `/founder-ops`, then `/founder-launch`.
