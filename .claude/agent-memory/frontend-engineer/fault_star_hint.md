---
name: Fault lines, held star roll-back, barcode hint
description: Decisions and traps from the round that made one-press writes say "Could not save" for a 500, kept failed stars in place, and named the own food holding a barcode.
type: project
---

# Fault lines, held star, barcode hint (2026-12-13)

- **Owner decision: a mark and every one-press add are saves.** A 500 reads "Could not save. Try again." (toast with Try again, or the log sheet's status line). No answer keeps "could not confirm". Copy of entries, removals and clears stay `"other"`. `useFailureLine`'s places are now `"full" | "short"` (review asked to name them by what they pick); a toast caller words every branch through the hook and only decides Try again. `toast.unconfirmed` left the catalog.
- **Owner decision: a failed star turns back in place.** The three favourite kinds no longer call `releaseHeldLists` in `putBack`. The cache stays honest (a food leaves the favourites cache), and the log sheet's Favourites list draws a held row that left as unstarred (`useHeldList`'s `left`, `unstarred` in FoodSearchView). Flipping the row in the cache instead (a `keepRow` option) broke a fresh mount that showed an unstarred food under Favourites: do not go back to it.
- **The Library's lists never had the defect**: `useHeldMembership` never resorts and records the rolled-back row.
- **Browser run without Fineli data**: insert an `open_food_facts` food and a `food_lookups` row by SQL, then open it from the Library's Recently scanned. Wait ~2 s after picking the Foods segment, or the row press lands in the lists' settle and is dropped.
- **A retried mark in a sweep flips seed state**: the next run's "Mark X planned" button is gone. Pick a different entry per run.
- **A hint that comes and goes keeps its room hidden** (`Field`'s `hintShown`, `lineHeld` = `invisible`). Holding the height with a measured min-height was the other option; the hidden text is simpler and right at every width. jsdom cannot see `invisible`, so the test asserts the line's text is the same in every state, plus `aria-hidden` and the class.
- **Measure the copy form scrolled to its end**: the jump came from the scroll height shrinking, so a form at rest at the top shows 0 px and hides the bug. A fresh DB for a live run must be `encoding 'UTF8' template template0`, or the first migration refuses it.
- **Prettier strips redundant parentheses** (`(a || b) ? x : y`): write the condition so it needs none.
- **The meal and recipe star tests hold the lists' reads pending**, so `settle` (isFetching 0) hangs there: wait for `isMutating() === 0` instead.
- **A refusal must keep the held hint's room too** (`lineStack` grid, the refusal and the hidden hint both at `lineLayer`). The held hint keeps `font-normal` under the refusal's medium weight, or it wraps wider. Measure with the body scrolled to its end: at 1280 a refusal's focus scrolls a half-scrolled body and reads as a jump.
- **Kill the orphaned `next-server`** after a live run: killing the `bash web.sh` parent leaves it holding the port, and the next run silently measures the old build.
