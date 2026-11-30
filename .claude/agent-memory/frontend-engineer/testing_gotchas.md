---
name: Web test and browser-run gotchas
description: Traps in apps/web tests and local browser runs that each cost a round trip in PR 2 of the scaffold
type: gotcha
---

- **StrictMode does not double effects under Jest here** (React 19.3, RTL 16, jsdom env). A test that wraps a provider in `<StrictMode>` to prove a once-only effect passes with or without the guard. Drive the real concurrency instead, e.g. call the injected `renewSession` while the launch renewal is still pending (see `contexts/__tests__/AuthContext.test.tsx`). Found by mutation testing, not by reading.
- **`next start` relays nothing without `LOCAL_PRODUCTION_RELAY=1`.** Production mode demands `x-real-ip`, which only Vercel sets. Every sign-in answered 500 until the flag existed.
- **Repeated browser runs trip the backend's sign-up limiter** (all requests come from 127.0.0.1). Restart the backend (`node dist/index.js`) to reset the in-memory budget before another sweep.
- **Screenshots right after a theme click catch the 150ms colour transition.** Wait ~400ms before capturing.
- **`pnpm docs:check` reads "4.5:1" as a file and line number.** Write contrast as "4.5 to 1" in docs.
- **jsdom 20 has no `Response`/`Request`/`Headers`.** The default env `src/__tests__/environments/jsdom.ts` adds Node's. Route handler suites need `/** @jest-environment node */`.
- **A stale `tsconfig.tsbuildinfo` or `messages/en.d.json.ts` makes `tsc` reject new catalog keys.** `next typegen` does not rewrite the catalog declaration, and the incremental cache kept the old types. Delete both locally. A fresh clone has neither.
- **Never judge a redirect target by its raw text.** The URL parser strips tabs and newlines, so `/<tab>/evil.com` becomes `//evil.com`. Resolve with `new URL` and compare origins (`lib/redirect.ts`).
- **A fake worker fetch must answer `type: "basic"`.** `new Response` cannot set it, and the service worker caches only basic answers. Fake `cache.add` must fetch and reject on failure, as the real one does.
- **`drizzle-kit migrate` fails silently on a SQL_ASCII database.** The agent container's Postgres defaults to SQL_ASCII and the search migration refuses it with no output from drizzle-kit. Create the dev database with `createdb -E UTF8 -T template0 --locale=C.UTF-8 <name>`. Applying the files with `psql -v ON_ERROR_STOP=1` shows the real error.
- **Servers started with `nohup ... &` die with the Bash call.** Start the backend and `next start` with the tool's `run_in_background` and stop them with TaskStop by task id. A broad `pkill -f` is refused by the permission classifier.
- **`next build` type-checks test files, `jest` does not.** Run `tsc --noEmit` after writing tests, before committing, or the production build fails on a test.
- **Two quick full navigations lost a refresh answer** before the lost-refresh fix (PR #31): the second page load sent the spent cookie and landed on sign-in. If it shows again after that fix, it is a regression. Waiting for `networkidle` between navigations avoids it in scripts.
- **`getByLabel('Password')` also matches the Settings method row** (a group labelled "Password"). Scope to `getByRole('dialog')`, and use `exact: true` for "New password" beside "Repeat the new password".
- **Jest reads a path argument as a regex**, so `src/app/(app)/settings/...` matches nothing. Pass a fragment such as `'settings/__tests__/methods'`.
- **The full gate needs `TEST_DATABASE_URL=postgresql://postgres@localhost:5432/postgres`.** Without it the backend's database suites default to port 5433 and fail under `CI=true`.
- **A page region is aria-hidden while a modal sheet is open.** `getByRole("region")` behind an open dialog fails slowly (a 5s timeout, not a clear error). Close the dialog first.
- **Forcing a renewal in a real browser:** run the backend with `JWT_ACCESS_EXPIRES_IN=75s` (renewal 15s after each session), and hold `**/api/auth/refresh` with `page.route`. The held request has already captured the cookie of the moment. Playwright lives at `/opt/node22/lib/node_modules/playwright/index.js`; import it by path.
- **`void act(...)` leaves an act scope open** and the next test in the file hangs to its 5 s timeout while passing alone. Always `await act(async () => { void promise })`.
- **A stub of `Intl.DateTimeFormat` must be a `function`, not an arrow.** Code elsewhere calls it with `new`, which throws on an arrow, and the render dies silently behind a `findBy` timeout.
- **`tsc` in apps/web reads `packages/types/dist`.** A new error code in the types source fails web typecheck until `pnpm --filter @hovimestari/types build`.
- **Deleting `.next` under a running `next start` breaks it.** Stop the server, rebuild, start again.
- **Emulating a keyboard by overriding `visualViewport.height` works for sheets** (Base UI sets `--drawer-keyboard-inset`), but on a full page it cannot pan the visual viewport as a phone does, so a button at the page's end measures "under the keyboard". Report it as unverified, not as a defect.
- **`invalidateQueries` joins a running read when the query has no data yet** (TanStack Query 5: `cancelRefetch` only applies with data). A write that answers while the first read is out leaves the pre-write answer. `lib/invalidation.ts` cancels first, then sets data, then invalidates; a cancel reverts to the pre-fetch state, so `setQueryData` before it is lost. Reproduce in a browser by holding the first GET with `page.route` and delaying the write 300 ms, so the server reads the GET first.
- **`rerender(sameElement)` does not re-render the component**: React bails out on an identical element, so a changed `useAuth` mock is never read. Build a fresh element per render.
- **A gate test with a device-zone stub also fires the zone PATCH**, which (after the cancel fix) cancels and re-reads targets. Count reads with `toHaveBeenCalled`, not an exact number, unless the test is about that.
- **The Playwright init script that sets `hovi-theme` runs on every reload**, so it overwrote a theme switch before screenshots. Set it only when absent.
- **Measure a sheet's layout inside its scrolling body.** A submit with errors focuses the first bad field, which scrolls the body, so raw viewport y reads as a "move". Add the body's `scrollTop` for elements inside it.
- **A sheet title that switches while the sheet is open changes its height on a phone.** "Targets from {date}" is two lines at every phone width even with a short month. Check every string a title can take, not only the one on screen.
- **`getByText` does not match text split across child spans** (a rich-text catalog line). Query by element and compare `textContent`.

## Sheet keys and local production runs (go-live slice W, 2026-11-30)

- **Sibling sheets keyed by `shown.key` must never share a key.** `useSheetTarget` now uses one module-level counter. A per-instance counter let a retained closed sheet and a new sibling both hold key 1, and React then duplicated or orphaned dialogs: three Activity sheets nothing closed, a Copy sheet Escape could not close. Which orders broke was not predictable from the code (the Day tab broke only for entry then Copy), so try every order in a browser. In Jest, a passing behaviour test can still hide it: spy on `console.error` for "two children with the same key".
- **Turborepo caches a web build on git-tracked files only.** A changed `apps/web/.env.production.local` replays a stale build with the old `NEXT_PUBLIC_API_URL` (every API call went to the web origin, 404). Build with `next build` directly for local production runs.
- **A Playwright `storageState` holds a refresh token that rotates.** Reusing one file across scripts signs the session out. Sign in fresh in each context.
- `npx next start` leaves a `next-server` child that a kill of the npx PID does not stop. Find the PID by `/proc/*/cmdline` and cwd.
