---
name: Library row stars (S3a)
description: Decisions and traps from the star control on recipe rows and the held membership hook.
type: project
---

# Library row stars, slice S3a (2026-12-06)

- **RowStar takes its place from the row (`place`), not a slot size prop.** Recipe rows centre a 24 px slot, food rows (S3b) top-align a 20 px one. The button's box runs from 22 px before the glyph's centre to the row's end (`w-[calc(var(--row-bleed-r)+--spacing(8.5))]` for a 24 px slot: 22 + 12). A padding-right calc from the bleed would go negative where the bleed is 0. Food rows need their own constant: 22 + 10, and a top offset (glyph top 14 px, so the 44 shape's top is 2 px).
- **Catalog key is `rowStar.name`, not the design's `items.favouriteOf`.** The orchestrator asked for an own namespace, because S4 edits `items.kind` at the same time.
- **The name stays "Favourite, X" in both states, with `aria-pressed`.** A toggle whose name changes with its state is read twice over. The brief's "name per state" was met by testing the name and pressed state in each state.
- **`useHeldMembership` records override nothing while the items hold the row.** The record is drawn only when the row has left `items`. That is what makes a failed write show the star again with Favourites on: the rollback puts the row back in the filtered list and its data wins.
- **The optimistic flip is one microtask late** (`useRecipeActions` awaits `cancelQueries` before `putRecipeFavourite`). Jest needs `waitFor` for the star's state after a click. Not visible in a browser.
- **The Library scrolls `<main>`, not the window.** A between-state sweep must measure against `main.scrollTop`, and must scroll the star into view before the "before" snapshot, or Playwright's own scroll-into-view on click reads as every row moving.
- **The recipe list read is `GET /recipes` with no query string** for the active list (`archived=false` is left off). A `waitForResponse` on `/recipes?` never fires.
- **A 500 on a write reads "Could not confirm…"** (`failureLine` treats a server fault as unknown). Use a 404 `recipe_not_found` to see a code's own line.
- **Backend in a local production web run:** start it with `NODE_ENV=development`, or it demands `SIGNUP_ALLOWED_EMAILS`.

## Fix batch (B1, S1)

- Recipe favourite writes live in `useRecipeFavourite.ts`: one mutation key, `isMutating` with a per-recipe predicate, a per-client ledger for confirmed/wanted/queue. Why: a per-row read undid another row's star mid-flight. Food favourites (`useFavourite`) still count per food and have the same cross-row risk (TODO).
- On a failed press the list re-records the row as the rollback left it (`pressed` with `back`), and `forget`s only on 404 gone. Plain `forget` on every failure lets a held row (Favourites on, pressed off then on) leave from under the finger on a 500.
- Browser sweeps: `next start` needs `LOCAL_PRODUCTION_RELAY=1` or sign-in 500s ("client address is missing"). `networkidle` does not wait for `page.route` handlers that delay; count routed writes yourself, and decide a forced failure when the request starts, not when it answers, or the 500 lands on an earlier press. Each 404 run deletes a recipe: reseed (TRUNCATE users CASCADE) before a rerun.
