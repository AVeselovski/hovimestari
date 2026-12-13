---
name: Fill asks (upper bound wording, repeats of every kind)
description: The zero-distance wording rule and why joined lines name the macro, repeats computed on the web from rows, the app rules stamps after the commit hook, seeding the replica library live
type: project
---

- **"At the upper bound" is the only zero distance.** `positionOf` works in tenths, so below and above are at least 0.1 away. The summary says "At the upper bound" under each macro label. Lines holding both distances (fill days rows, fill results) say "Calories at the upper bound" / "Protein at the upper bound", because without a unit nothing tells the two parts apart. No full stop: the line beside it has none. Both choices, and the capital after "Planned:" in the Fill days list, are filed for Artur in `TODO.md` under Needs a decision from Artur.
- **The web never reads a proposal's `repeats` or `repeatedItems`.** `fillState.repeatDates` runs `repeatedItemsOf` over the rows on screen, so swaps and removals update it and any server answer works. Server fields exist for the assistant.
- **The pre-commit hook re-aligns markdown tables**, which changes a feature doc's hash after you stamped it. Re-run `appRules.test.ts` after committing a doc and stamp again.
- **The replica library (`gapLibrary.ts`) seeds live exactly**: recipes as one 4000 g line of an own food at per-serving/10 per 100 g with 4 servings, favourites eaten 70 days ago (outside the 56-day use window), five days with a 1030/72 planned estimate. Different proposal then puts Burrito plate and Chicken fillet on days 3 and 5. To seed it, register a user through `/auth/register` with the relay secret, set a time zone, then create the foods, recipes and saved meals over the REST routes and the old entries that make them favourites.
- **Measure the fill sheet only with no swap sheet open**: the stacked parent scales, so a snapshot taken while the swap sheet is up reads every row ~6 px off.
- **Holding the room of the longest repeat note is too costly (2026-12-13).** Reserving every other proposed date for each row's note made every row at 320 grow from 99 to 115 px with four days and to 135 with six, mostly empty. Not shipped. Options are in `TODO.md` under the fill sheet's swap movement.
- **A food entry's calories are whole numbers** (`entryFigures` rounds energy to 1 kcal), so a test that needs a day a tenth from its range puts the tenth in the bounds, not the entry.
