---
name: Edit batch fix round
description: Gotchas from the fix batch on Edit batch (December 2026)
---

- A description object that holds catalog keys (`label: "editBatch"`) and renders `t(label)` fails the orphan-key test: the sweep only sees literal `t("...")` calls. Hold the rendered string (`label: t("editBatch")`) instead. Caught only by the whole web suite, not the file's own tests.
- `useCookSheet`'s guard for a batch read that answers nothing cannot be reached through real reads today: offline the recipe read also answers null. Its red-first test mocks `readRecipeForForm` (via `jest.requireActual`) to answer a recipe offline, and sets offline through both `useAuth` and `useOptionalAuth` (`useKnownOffline` reads the latter).
- The fake `PUT /entries/:id/cook` must compare lines as the request carries them (food by id), not with the food's current values, or a date-only save recomputes in the fake while the server would not.
- While a ui-validator measures in parallel, run your own backend and production web on other ports and a fresh UTF8 database; stop only your own `next-server` by its PWD in `/proc/<pid>/environ`, since `next start` leaves it running after the parent dies.
- Owner-decided copy can fail a measured wrap check: "Saving changes the figures of every serving listed here." takes 2 lines at 320 and 375 where the old line took 1. Report it with measured alternatives rather than rewording a decided string.

## Last fix batch (2026-12-18)

- **The footer note above Save ("Saving changes all its servings.") was built and then removed** on 2026-12-28 with `FormSheet footerNote`: Artur wants Edit batch to change one entry, so there is nothing to warn of. Do not bring it back without a request.
- **`git commit -- <paths>` commits the whole working-tree file**, so a test file holding hunks of two items went into one commit. Split by restoring the other item's hunk first.
- **"Opening…" is 0.6 px wider than "Edit batch"** (77.1 vs 76.5 at 390), so StableLabel grows the button once, for every state.

## One entry only (2026-12-28)

- **Edit batch changes the entry it was opened from and no other, ever** (Artur's word). Every web surface that opens a batch to change must name the entry.
- **An entry can move to another batch behind a stale day** (another device, an assistant's `update_cook`). `useCookSheet` refuses to open a batch that no longer lists the entry and reads the day again, or old values would be saved over the newer change.
- A local production web for a browser check needs `NEXT_PUBLIC_API_URL` at build time (`npx next build`, not turbo), or every API call goes nowhere and the script's token stays empty.
- In a suite, take the entry to open from `cook.entries`, not from the fixture given to the fake: the fixture predates the batch, so its figures and its `cook` are not the ones on screen.
