# Running Crow locally

Crow is an npm workspaces monorepo: the web app is in `apps/web`, and the
database, Edge Functions and SQL tests are in `supabase/`.

## Prerequisites

- Node.js 24 (see `.nvmrc`) and npm
- Docker, for the local Supabase stack
- The [Supabase CLI](https://supabase.com/docs/guides/cli)

## Start it

From the repo root:

```bash
npm install
```

```bash
supabase start
```

`supabase start` runs Postgres, Auth and the API locally and applies every
migration. It prints a local API URL and anon key. Copy the env template and
put those two values in it:

```bash
cp apps/web/.env.example apps/web/.env.local
```

```bash
npm run dev
```

The other variables in `.env.example` (push notifications, Sentry, short
invite links) are optional and can stay empty locally.

## Everyday commands

| Command | What it does |
| --- | --- |
| `npm run dev` | Start the web app |
| `npm run lint` / `npm run typecheck` | What CI runs on every pull request |
| `npm run check` | Lint, typecheck and build |
| `supabase test db` | Run the SQL tests in `supabase/tests/` |
| `npm run db:reset` | Rebuild the local database from the migrations |
| `npm run db:new <name>` | Create a new migration |
| `npm run db:drift` | Check `supabase/schemas/` matches the migrations |
| `npm run db:types` | Regenerate the TypeScript types after a schema change |

## Claude Code and the production database

`.mcp.json` connects Claude Code to Supabase's hosted MCP server for the
production project, **read-only**. Claude can read tables, policies,
functions, logs and advisors, and search the Supabase docs, but it can't
change anything. Queries run as a read-only Postgres user, and the tools
that make changes (migrations, deploys, branches) are turned off.

- The first time, Claude Code asks you to approve the server, then opens a
  Supabase sign-in. Pick the organization that owns the Crow project.
- Schema changes still go through migrations (`/db-change`), never through
  the MCP server.
- Every SQL query Claude runs through it (`execute_sql`) asks for your
  approval first (`permissions.ask` in `.claude/settings.json`), including
  queries from the `rls-reviewer` agent and `/db-change`. Read the query
  before you approve it: catalog lookups are fine, but a `select` from an
  app table reads real players' data.
- Answers come from real players' data. Don't paste them into issues, pull
  requests or anything else outside the team.
- If the claude.ai Supabase connector is also turned on, turn it off for
  this project. It isn't read-only, so it could make changes that
  `.mcp.json` blocks.

## Claude Code and the browser

`.mcp.json` also runs the Playwright MCP server, so Claude can open the app
in a real browser. It can click through a page, read the console, take
screenshots, and check that a change looks right on a phone and on desktop.

- It starts headless, at phone size (390×844), because Crow is designed
  for phones first. Claude switches to desktop with `browser_resize`.
- Run `npm run dev` first. Signed-in pages need an account on your local
  Supabase stack.
- It uses Playwright's own build of Chrome (Chrome for Testing), not your
  installed Chrome. Download it once before first use:

  ```bash
  npx @playwright/mcp@0.0.85 install-browser chrome-for-testing
  ```

  If you update the version in `.mcp.json`, run this again with the new
  version.
- Screenshots and page snapshots go to `.playwright-mcp/`, which git
  ignores.
- **Claude Code on the web (cloud environments):** the container already
  has Chromium, but this version of Playwright can't find it. Add these
  environment variables to the cloud environment's settings:

  ```text
  PLAYWRIGHT_MCP_EXECUTABLE_PATH=/opt/pw-browsers/chromium
  PLAYWRIGHT_MCP_SANDBOX=false
  ```

  The container can't run Chromium's sandbox, so it has to be turned off
  there. Don't set these on your own machine.

## Where to read next

- [database-schema.md](database-schema.md): how `schemas/` and `migrations/` relate
- [database-security.md](database-security.md): the rules every new table and function follows
- [engineering-standards.md](engineering-standards.md): structure and conventions for `apps/web`
- [server-setup.md](server-setup.md): production server and releases
