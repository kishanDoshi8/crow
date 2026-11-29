---
name: new-feature
description: Scaffold or extend a feature module in apps/web/src/features following Crow's engineering standards. Covers the folder layout, the public index.ts API, RPC wrappers in shared/lib/api.ts, TanStack Query hooks and keys, lazy routes and the mobile-first page. Use when creating a new feature folder, or when adding a page, hook or component to a feature, so imports, barrels and routes follow the standards and pass lint (import/no-cycle, no-restricted-imports in src/app).
argument-hint: <feature-name> [what it does]
---

# new-feature

Build: **$ARGUMENTS**

Read these first. They're the source of truth if this file disagrees:

- `docs/engineering-standards.md`, sections 1–6;
- `apps/web/PRODUCT.md`;
- `apps/web/DESIGN.md`, in particular section 6, "Layout and Breakpoints";
- `apps/web/VOICE.md` before writing any copy.

## 0. Decide where it lives

- Run `ls apps/web/src/features`. If an existing feature already owns this
  area (`rooms`, `predictions`, `series`, `home`, `talk`, `profile`, ...),
  **extend it** rather than starting a new folder.
- Use a new folder only for a separate area of the app. Name it in
  lowercase, one word where you can (`talk`, `share`, `account`). The folder
  name may use the backend term; the UI copy uses VOICE.md terms.
- Read one similar feature before writing anything. `features/account` is
  the smallest complete example (`index.ts`, `hooks/`, `pages/`), and
  `features/talk` shows a feature with components.

## 1. Layout

Create only the folders you need:

```text
apps/web/src/features/<feature>/
  index.ts             public API: hooks, components and types other features use
  pages/<Name>Page.tsx route entry points, default export, never in index.ts
  components/          UI used inside this feature (or exported via index.ts)
  hooks/<area>.ts      TanStack Query hooks
  types/types.ts       feature types
  lib/                 pure helpers, no React
```

## 2. Data: RPC wrapper, then hook

The app never writes tables directly (`docs/database-security.md`). Reads
and writes go through RPCs. If the RPC doesn't exist yet, build it first
with the `/db-change` skill, then regenerate the types.

**RPC wrapper.** Add it to `apps/web/src/shared/lib/api.ts`, next to related
functions, following the existing pattern:

```ts
export async function getMyThing(roomId: string): Promise<Thing | null> {
  const { data, error } = await supabase.rpc('get_my_thing', { p_room_id: roomId })
  if (error) throw error
  return (data ?? null) as Thing | null
}
```

**Query keys:**

- Room-scoped data goes in `roomKeys` in
  `apps/web/src/shared/constants/queryKeys.ts`, under
  `roomKeys.detail(roomId)`, so that invalidating a room refreshes it. Add a
  comment if the nesting is deliberate.
- Data that belongs only to this feature can use a local `as const` key in
  the hook file, like `accountDeletionKey` in `features/account`.

**Hooks** (`hooks/<area>.ts`):

```ts
import { getMyThing, saveThing } from "@/shared/lib/api";
import { roomKeys } from "@/shared/constants/queryKeys";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";

// What it returns, in one line.
export const useThing = (roomId: string | undefined) =>
	useQuery({
		queryKey: roomKeys.thing(roomId ?? ""),
		queryFn: () => getMyThing(roomId!),
		enabled: !!roomId,
	});

export const useSaveThing = (roomId: string) => {
	const queryClient = useQueryClient();
	return useMutation({
		mutationFn: saveThing,
		onSuccess: () =>
			queryClient.invalidateQueries({ queryKey: roomKeys.thing(roomId) }),
	});
};
```

If a mutation changes points, picks or questions, also call the helpers in
`shared/lib/roomCache.ts` so every view that depends on them refreshes.

## 3. Public API (`index.ts`)

```ts
export { useThing, useSaveThing } from "./hooks/thing";
export { ThingCard } from "./components/ThingCard";
export type { Thing } from "./types/types";
```

- Export only what other features or `src/app` use. Keep it small.
- **Never export pages**, or page-level views that compose other features'
  UI. That pulls whole features into every importer and creates cycles.
- Inside the feature, import the defining file
  (`@/features/<feature>/hooks/thing`), **never** the feature's own barrel
  `@/features/<feature>`.
- Other features import from `@/features/<feature>` only. `src/app` may also
  use `@/features/<feature>/pages/*`. Lint enforces this only for `src/app`
  (`no-restricted-imports`), so in other features it's up to you: don't add
  new deep imports.
- Use `@/…` alias imports and `import type` for type-only imports.

## 4. Page and route

**Page** (`pages/ThingPage.tsx`, default export). Start it with a comment
saying what the page is and how players reach it.

- Build from `@/shared/ui` (`Button`, `Field`, `Alert`, `Loading`,
  `Skeleton`, `StatStrip`, ...) before writing new primitives. Use
  `/shadcn` for components that are missing.
- Inside a room, read the room with `useRoomContext()` from
  `@/shared/lib/roomContext`, never from `src/app`.
- **Mobile first.** Unprefixed classes are the phone design, and `md:`/`lg:`
  only add to it. Forms use `max-w-md`; lists and feeds use `lg:max-w-2xl`.
  Use `useIsDesktop()` only when the desktop layout needs a different
  structure. Never change the phone view to suit a bigger screen.
- Colours come only from the theme tokens. Load `/tailwind-theming` before
  styling.
- Handle the loading, empty and error states. Errors read "Couldn't [verb]
  [thing]. Try again.", and a raw server message is never shown as the main
  text.

**Route** (`apps/web/src/app/router/index.tsx`):

- Top-level page: `const ThingPage = lazy(() =>
  import("@/features/<feature>/pages/ThingPage"));`, then add
  `{ path: "/thing", element: withSuspense(<ThingPage />) }` under the
  matching parent. That's `AppShell` for signed-in pages, or a top-level
  entry with `errorElement: <RouteErrorBoundary />` for public ones.
- Page inside a room: add a loader to `roomPageLoaders` in
  `app/router/roomPages.ts`, so it's prefetched once the room loads, then
  `lazy(roomPageLoaders.thing)` and a child route under `/rooms/:roomCode`.
- Link to it from wherever players need it. Desktop navigation lives in
  `app/layouts/RoomSidebar.tsx`, and must match the phone's menus.

## 5. Check

```bash
npm run typecheck && npm run lint
```

```bash
npm run unused   # knip: nothing new should be unused
```

- Lint catches `import/no-cycle`, and deep imports from `src/app`. Fix any cycle by
  importing the defining module, never by adding an `index.ts` re-export.
- If the feature adds user-facing copy, run the `voice-reviewer` agent on
  the diff. If it added or changed RPCs or SQL, run `rls-reviewer`.
- If the app can run (`npm run dev`, at http://localhost:5173) and the
  Playwright MCP server is connected (`mcp__playwright__*`), check the page:
  1. It opens at phone size (390×844). Use `browser_navigate` to open the
     page, then `browser_snapshot` to check its structure and copy, and
     `browser_take_screenshot` to see the layout.
  2. Exercise the loading, empty and error states, and the main action.
     Check `browser_console_messages` for errors.
  3. `browser_resize` to 1280×800 for the desktop layout (sidebar, wider
     lists), then back to 390×844, and confirm the phone view hasn't
     changed.

  Signed-in pages need an account on the local Supabase stack. If you can't
  sign in or start the app, say which checks you skipped.
- If you created a feature folder, update the folder list in section 2 of
  `docs/engineering-standards.md`.

## 6. Report

Finish with a short summary listing:

- the files created and changed;
- the new exports in `index.ts`;
- the route, and where it's linked from;
- the RPCs used, and whether they needed `/db-change`;
- the check results, and anything you couldn't verify.
