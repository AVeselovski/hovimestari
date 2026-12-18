---
name: Edit batch fix round
description: Gotchas from the fix batch on Edit batch (December 2026)
---

- A description object that holds catalog keys (`label: "editBatch"`) and renders `t(label)` fails the orphan-key test: the sweep only sees literal `t("...")` calls. Hold the rendered string (`label: t("editBatch")`) instead. Caught only by the whole web suite, not the file's own tests.
- `useCookSheet`'s guard for a batch read that answers nothing cannot be reached through real reads today: offline the recipe read also answers null. Its red-first test mocks `readRecipeForForm` (via `jest.requireActual`) to answer a recipe offline, and sets offline through both `useAuth` and `useOptionalAuth` (`useKnownOffline` reads the latter).
- The fake `PUT /cooks` must compare lines as the request carries them (food by id), not with the food's current values, or a date-only save recomputes in the fake while the server would not.
- While a ui-validator measures in parallel, run your own backend and production web on other ports and a fresh UTF8 database; stop only your own `next-server` by its PWD in `/proc/<pid>/environ`, since `next start` leaves it running after the parent dies.
- Owner-decided copy can fail a measured wrap check: "Saving changes the figures of every serving listed here." takes 2 lines at 320 and 375 where the old line took 1. Report it with measured alternatives rather than rewording a decided string.

## Last fix batch (2026-12-18)

- **A footer note lives in the refusal's own `<p role="alert">`** (`FormSheet footerNote`, `FormError note`). Decided over a second slot: one element keeps the box and the buttons still, and Save's `aria-describedby` follows whatever stands there. Trade-off: the note is announced when the sheet opens and again when a refusal clears on the next press.
- **"Saving changes every serving from this batch." is two lines at 320 in the footer**, so the fallback "Saving changes all its servings." ships. At 1280 both read as "2 lines" only because `md:min-h-10` reserves the room. Divide by line height with that in mind.
- **A two-line refusal still raises a phone footer's top by 20 px** (buttons fixed). That is the shared slot's behaviour, not the note's. Reserving room in edit mode only would be the one-mode special case the brief forbade.
- **`git commit -- <paths>` commits the whole working-tree file**, so a test file holding hunks of two items went into one commit. Split by restoring the other item's hunk first.
- **"Opening…" is 0.6 px wider than "Edit batch"** (77.1 vs 76.5 at 390), so StableLabel grows the button once, for every state.
