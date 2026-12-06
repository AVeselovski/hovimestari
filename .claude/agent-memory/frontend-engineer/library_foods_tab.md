---
name: Library Foods tab (S2)
description: Gotchas from building the Library's Foods segment, its food view and the split search
type: project
---

- **A reset query loses its rows under keepPreviousData.** `resetQueries` empties the query's data, and `keepPreviousData` reads the same query, so a reset search unmounts its rows (and the opener a sheet returns focus to). The Library's split searches are left out of `afterOwnFoodSaved`'s reset and refreshed by its `invalidateQueries(foods())`. A reset also restarts `dataUpdateCount` at 0, so a test that waits for "2 answers" on a reset query never finishes: wait on the query function's calls instead.
- **A barcode-opened view's opener is a selector, not an element.** `onPick` gets the barcode block's row as a selector before that row is drawn, so `querySelector` at open time is null and Back lands on the search field. `useLibraryFoods` keeps the selector and resolves it as the page renders, and a copy saved from the view swaps it for the copy's row (`ownSheetHandlers.onSavedFood` returns it).
- **ListsGuard: wait until it is armed before a row press in jsdom.** `[data-lists-guard="armed"]`, via `listsInPlace()` from foods/**tests**/support. A press while it settles is swallowed, and the view simply never opens.
- **A finder inside a BottomSheet takes focus whatever `autoFocus` says**, because the sheet focuses its first field. Test `autoFocus: false` with a page host, not a sheet host.
- **Offline star copy.** The design said "You are offline."; the code (log sheet too) shows errors.server_unreachable for a failed mark. Filed in TODO; tests assert the code's line.
- **Browser kit.** scratchpad/lib-s2: seed.mjs (own foods, OFF products with staggered `food_lookups.looked_up_at`, a kept product to look up), seed2.mjs (a recipe and a meal, so Recipes and Meals show Clear search), measure.mjs/measure2.mjs (f.9 3 to 7, 9, 11). A made-up EAN must pass its check digit, or the block says wrong_digits and nothing is looked up. Set OFF_BASE_URL to a dead port.

## Copy as my food before the detail (follow-up batch, 2026-12-06)

- Design f.9 #5 said "absent before the detail". As built (and on master for the log sheet) it is present with aria-disabled and the press is a no-op until `detail` lands; the form opens on `copyStartOf(detail)` only. Kept, and corrected in the design's "As built, S2" note. Do not "fix" it to absent: the shared button is what keeps Per 100 g still.
- In the view, `getByRole("region", { name: "Per 100 g" })` finds nothing in jsdom; query `[aria-labelledby="food-per-100g"]` / `"food-portions"` instead.
- Offline in a Library test: `act(() => onlineManager.setOnline(false))` after the lists are in, restore in `finally`.
