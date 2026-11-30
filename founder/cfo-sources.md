# CFO sources

| item | monthly | source |
| --- | ---: | --- |
| Supabase Pro | $25 | [supabase.com/docs/pricing](https://supabase.com/docs/pricing): Pro $25/month incl. 100K MAU, 8 GB disk, 250 GB egress. **Which plan Crow is on is not in the repo: confirm.** |
| Supabase Free | $0 | Third-party 2026 guides ([activepieces](https://www.activepieces.com/blog/supabase-pricing-free-tier-limits-pro-costs-egress), [dev.to](https://dev.to/mahdi_benrhouma_fe1c6005/supabase-free-tier-limits-in-2026-what-you-actually-get-and-when-you-will-hit-them-4mhe)): 500 MB database, ~5 GB egress, pauses after 1 week idle, no backups. Sources conflict on MAU and egress: verify. |
| DigitalOcean Basic 1 GB droplet | $6 | [digitalocean.com/pricing/droplets](https://digitalocean.com/pricing/droplets), via a 2026 review ([activepieces](https://www.activepieces.com/blog/digitalocean-pricing-plans-and-real-costs-in-2026)); `docs/server-setup.md` says the smallest regular size. Backups add 20-30%. |
| playcrow.app domain | ~$1.25 | Estimate: ~$15/yr at Cloudflare's at-cost renewal (`docs/crow-launch.md` picks Cloudflare Registrar). Check the invoice. |
| football-data.org, CricketData.org | $0 | Free tiers in use (`docs/event-packs.md`). Paid: ~€12/month and $5.99/month if needed. |
| Sentry | $0 | Estimate: assumes the free Developer plan (`@sentry/react` in apps/web). Check the account. |
