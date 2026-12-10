# Design: the Library's Foods tab, favourites in the Library, source marks and filters

Status: revised after design review rounds 1 and 2 (see "Revision 1" and "Revision 2" at the end)
Branch: `feat/library-browse-foods` (this doc). Each slice in section j has its own branch.
Requested by: Artur, UX feedback from the live app on his iPhone, relayed by the orchestrator on 2026-12-06.

The feedback, verbatim, is in the orchestrator's brief. Its four points, as problems:

1. **Favourites cannot be managed where the person keeps things.** Today a food is starred only from its view in the log sheet, a recipe only from its own page, and a saved meal not at all.
2. **The recipe tab's filter is not on the other two tabs.** Low use today, by his own word: "Currently it's not something I would use".
3. **The catalogue cannot be browsed outside logging.** Most of all, he wants to start an own food from a catalogue food ("copy") without opening the log sheet. He also wants the last few scanned products at hand, a search that puts his own foods (**My foods**) apart from the rest (**Other matches**), a Clear search only when nothing matches, a scanned product told apart from a Fineli food when searching, "whether here or during Log food", and a Foods tab glyph that stands for all foods.
4. **"Copy to my foods" reads awkwardly.** He wants "Copy as my food".

## 0. Product decisions the owner may want to shelve

The rest of the doc assumes each recommendation. Rows marked **settled** were decided by the orchestrator after review round 1. They are still reversible, so their flip cost stays.

| #    | Fork                                                                                                             | Recommendation, and why                                                                                                                                                                                                                                                                                                                                                                                                                                      | Cost if flipped                                                                                                                                              |
| ---- | ---------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ | ------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| 0.1  | Saved meals gain favourites, or stay without them                                                                | **Gain them** (slice S5). "Any of the tabs" reads as all three. Without them the Meals tab's chip row has no Favourites chip, so with fewer than two sources it has no chip at all and either hides (the list starts higher than on the other two tabs) or shows empty: an empty-state special case. A meal favourite also sorts first in the log sheet's My meals, as a favourite recipe does in Recipes. Needs a new requirement (section 1). Question Q1. | Drop S5. S6b's Meals chip row shows sources only and hides under two sources, as the log sheet's does. No other slice changes.                               |
| 0.2  | Where Recently scanned sits at rest                                                                              | **Under My foods, as asked.** It is his stated layout and nothing forces a workaround. The trade is stated in Q2: My foods has no cap, so with 20 own foods Recently scanned starts about 1,500 px down.                                                                                                                                                                                                                                                     | Swap two sections in `LibraryFoods.tsx` and two lines in the page doc. Option (c) of Q2 is a cap and a button, half a day.                                   |
| 0.3  | What an own food's row opens in the Library: the food view (new), or the edit sheet (today)                      | **The food view, for every food row.** One row, one behaviour on the tab, whatever the source. The view adds what the Library lacks today: the star, the portions (add, edit, delete) and the source line. Editing costs one more tap: row, then **Edit food**. Question Q4.                                                                                                                                                                                 | `LibraryFoods.tsx` opens the view's `OwnFoodSheet` straight away for `source === "user"`. Page doc paragraph.                                                |
| 0.4  | **Settled.** The Library search's sections                                                                       | **Exactly the two he spelled out: My foods, then Other matches.** The near list (foods that hold all typed words but one) is appended inside Other matches, after the foods that hold every word, in the server's order, with no heading and no "No exact match for…" line. Log food and the ingredient picker keep their "Other matches" heading for the near list, unchanged. Checked against the code in f.1: it forces no workaround.                    | A third "Close matches" heading in the Library and the near rename everywhere: two catalog strings, a dozen tests, four docs.                                |
| 0.5  | **Settled.** Where source marks go                                                                               | **On food rows where a person searches or browses foods**: every `FoodRow`, which is the Library's Foods tab, Log food's search and its food lists (Recent's food rows, Favourites, My foods, the barcode answer), and the recipe ingredient picker. Day tab entries and "From your library" keep their kind marks as they are, as `TODO.md` records.                                                                                                        | Marks on entries and suggestions too: `entryKind` and `suggestionKind` answer by source. Two lines, and reopens the `TODO.md` wrap question for the Day tab. |
| 0.6  | A food row at 375 px keeps "per 100 g" on a second line, or drops it                                             | **Keep the wrap.** The mark costs 22 px. At 375 every catalogue food row's figures line then wraps "per 100 g" whole, as an own food's does today. In Log food's Recent, a catalogue food's last-amount line ("Last 2 × Medium piece · 110 g") loses the same 22 px, so some of those wrap at 375 and more at 320. From 390 every line keeps one line. Question Q3.                                                                                          | `FoodRow` lets "per 100 g" leave first where the line is too narrow, as the basis does on recipe rows. One rule in the row and its tests.                    |
| 0.7  | The Library search takes barcodes and the camera                                                                 | **Yes.** The Library uses the one food finder (`useFoodFinder`), which carries them. Scanning a product to copy it as his own is the case he called most important. Hiding them would need a flag that disables part of the finder for one host.                                                                                                                                                                                                             | A `barcodes: false` option on `useFoodFinder`: no camera button, no barcode block. Tests for both hosts.                                                     |
| 0.8  | A Library search with nothing matching offers "Add “X” as your own food", as the log sheet does                  | **No.** He spelled the empty state out exactly. **New food** is at the top of the tab, one tap away.                                                                                                                                                                                                                                                                                                                                                         | Render `AddQueryButton` in the empty state.                                                                                                                  |
| 0.9  | **Settled.** The Foods filter                                                                                    | **The Favourites chip only, no sort, no bounds for now.** He said he would not use the filters yet, and bounds per 100 g are the costliest part (a SQL predicate on four reads, a rounding parity risk, a filter in every food key). Bounds are Q5. The slices leave room for them (d.4, "Bounds later").                                                                                                                                                    | Build "Bounds later" as its own slice: schema, predicate, three reads, the Foods sheet config.                                                               |
| 0.10 | **Settled.** Logging from a food opened in the Library                                                           | **Left out.** The Library keeps things and Log food logs them.                                                                                                                                                                                                                                                                                                                                                                                               | A new slice: a log block with a date field in `FoodViewSheet`.                                                                                               |
| 0.11 | File separately: `docs/design/build-progress.md` is stale (updated 2026-11-20, lists nothing after the recipes). | File separately. This doc adds one row to it, nothing more.                                                                                                                                                                                                                                                                                                                                                                                                  | None.                                                                                                                                                        |

## 1. Requirements validation

Verdict: **aligned, with gaps.** Nothing conflicts. Five additions need wording Artur approves (below). Each is built on the stated assumption so work starts now.

| Requirement           | How this design meets it                                                                                                                                    | Note                                                                    |
| --------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------- | ----------------------------------------------------------------------- |
| FR-FOOD-03            | The Library's Foods tab searches the catalogue with the one search rule (`searchFoods`).                                                                    | Not tied to logging. Aligned.                                           |
| FR-FOOD-04            | **Copy as my food** in the Library's food view, from any Fineli or Open Food Facts food, with its portions.                                                 | Aligned.                                                                |
| FR-FOOD-06            | The Library's food view lists portions and adds, edits and deletes the user's own.                                                                          | New reach for the Library. Aligned.                                     |
| FR-FOOD-07            | A mark per source on every food row where foods are searched or browsed, a word per source for a screen reader, the source line in the view.                | Strengthened.                                                           |
| FR-FOOD-08, FR-REC-09 | A star on every active row of the Library.                                                                                                                  | Aligned.                                                                |
| FR-MEAL-04            | The Meals tab gets source chips, as the log sheet has.                                                                                                      | Closes a gap: the Library had no source filter.                         |
| FR-REC-08             | The recipes' filter becomes one shared component. No behaviour change on Recipes.                                                                           | Aligned.                                                                |
| FR-SCAN-01            | The camera opens from the Library's search too.                                                                                                             | **Drift**: the requirement says "from the logging flow". Wording below. |
| FR-SCAN-04            | Recently scanned reads `food_lookups`, the record FR-SCAN-04 already keeps.                                                                                 | No new table.                                                           |
| FR-LOG-03             | Unchanged but for My meals: a favourite meal sorts first (S5).                                                                                              | Needs FR-MEAL-05.                                                       |
| FR-GAP-02             | Unchanged: every active meal is already a candidate, favourite or not.                                                                                      |                                                                         |
| NFR-AI-02, NFR-AI-03  | Every new reach has its tool: `list_scanned_foods`, `own` and `favourites` on `search_foods`, the filter on `list_saved_meals`, `set_saved_meal_favourite`. | Tools pass through. Services filter.                                    |
| NFR-UX-03, NFR-UX-06  | The log sheet's path is unchanged. A star press moves no row. Lists never reorder under the finger.                                                         | Between-state checks in f.9.                                            |
| NFR-UX-05             | Every overlay is the existing Base UI wrapper (`BottomSheet`, `FormSheet`, `ConfirmDialog`).                                                                |                                                                         |
| NFR-ADV-01            | Filters and orders are figures as shown. No word judges a food. "Most protein" and "Fewest calories" are orders already on Recipes.                         |                                                                         |
| NFR-COPY-01           | Every new string is English, in the catalog.                                                                                                                |                                                                         |

**The problem, stripped of the proposed mechanism**, point by point:

1. Favourites: the person wants to mark and unmark favourites while looking at what he keeps. The mechanism, a star on each row, is sound. Its one risk is the row's width: a 44 px button would narrow every row's text. The design keeps the width by laying the button over the slot the static star already reserves (f.3). No workaround.
2. Filters on all tabs: sound as "one component, configured per tab". The parts that mean nothing on a tab are left out by configuration, not disabled. Foods has the Favourites chip alone (0.9).
3. Browsing: sound. Two placements were tested:
   - "Other matches" as the heading for the rest of a Library search, while Log food uses the same words for the near list. Tested in f.1 with the near list folded into Other matches: the same food sits under the same heading in both screens, so the name means "foods other than the list above" in each. No workaround.
   - Recently scanned under an unbounded list works against "quick access". Built as asked, raised as Q2. Not a forced workaround.
4. Copy wording: sound, built as asked.

**Changes proposed that were not asked for**, each also a question in section h or a settled row in section 0:

- Saved meal favourites sort first in the log sheet's My meals (Q1).
- Every Library food row opens the food view, own foods included (Q4).
- The Meals tab gains source chips, the log sheet's filter, on the Library (FR-MEAL-04 already asks for it).
- The Library's food search takes barcodes and the camera (0.7).
- Source marks also on Log food's food lists at rest (Recent's food rows, Favourites, My foods), because they are the same `FoodRow` as its search (0.5).

### Requirement gaps, with proposed wording

For Artur to approve. None is edited by this design. Five wordings.

1. **Recently scanned** (new, after FR-SCAN-06). Proposed FR-SCAN-07: "The system shall list, outside the logging flow, the Open Food Facts products a user or their connected assistant looked up by barcode most recently, scanned or typed, so they can be found again without a search."
2. **Scanning outside logging** (FR-SCAN-01 drift. The recipe ingredient picker already scans). Proposed FR-SCAN-01: "The system shall let a user scan a product barcode with the phone camera wherever they search for a food: in the logging flow, when adding a recipe ingredient, and in the library."
3. **Saved meal favourites** (new, after FR-MEAL-04). Proposed FR-MEAL-05: "The system shall let a user mark a saved meal as a favourite, and shall list favourite meals first where saved meals are offered for logging."
4. **Filters on saved meals** (new). Proposed FR-MEAL-06: "The system shall let a user narrow their saved meals to favourites, to one source, and to figures per meal within bounds, and sort them by name, by protein per meal or by calories per meal."
5. **Favourites filter on foods** (new). Proposed FR-FOOD-09: "The system shall let a user narrow the foods they browse or search in the library to their favourites." If Artur answers Q5 with bounds, the wording becomes: "The system shall let a user narrow the foods they browse or search in the library to their favourites and to figures per 100 g within bounds, such as protein at or above a value."

## a) Overview

The Library's Foods tab becomes a way into the whole catalogue. At rest it lists the person's own foods and the five products they scanned last. A search shows their own matches under **My foods**, then everything else under **Other matches**, in the order the log sheet uses. Any food opens a read-only view with its figures, portions and star, and **Copy as my food** for a Fineli or Open Food Facts food. Every active row in the Library gains a star that marks a favourite in one press and moves nothing. Every food row where foods are searched or browsed carries a mark for its source: a person, a database, or a barcode under scan corners. The recipes' chips and filter sheet become one component that Meals and Foods use too. Saved meals gain favourites. The work splits into seven independently mergeable slices, most useful first.

## b) Components and responsibilities

What exists today, with paths, is in b.1. What changes is in b.2.

### b.1 What exists today

- **Library page**: `apps/web/src/components/recipes/RecipesTab.tsx` (415 lines), route `/recipes?show=recipes|meals|foods`. Page doc `docs/app/recipes.md`, titled "Library". Segments use `KindLabel` with the recipe, meal and own-food glyphs (`Icon` names `kindRecipe`, `kindMeal`, `kindOwnFood`). One page doc covers all three segments. The search row is a `SearchField` (`autoFocus={false}`, keyed by segment) and, on Recipes only, `RecipeFilterButton` beside it.
- **Foods segment**: `OwnFoodsSection.tsx`, own foods only (`GET /foods/own`, 200 max), searched on the device by `fold`ed substring. A row opens `OwnFoodSheet` ("Edit food") at page level, with a busy ring in the row's star slot while the detail loads. No catalogue, no favourites control, no portions.
- **Meals segment**: `SavedMealsSection.tsx`, device search by `mealFilter`, no source chips, no favourites. Row: `components/log/SavedMealRow.tsx`.
- **Recipes segment**: `RecipeList.tsx` (chip row: Favourites plus tags), `RecipeRow.tsx` (a `Link`, a static 24 px star slot), `RecipeFilterButton.tsx`, `RecipeFilterSheet.tsx`, draft in `recipeListFilter.ts`. Filtering and sorting are `filterRecipes` and `sortRecipes` in `packages/types/src/recipeFilter.ts`, shared with `list_recipes`. No list holds a row whose star changed, because no row has a star control yet.
- **Favourites**: foods, `PUT|DELETE /foods/:id/favourite`, `setFavourite` in `services/writes/foods.ts`, web `useFavourite.ts` (optimistic, per-food scope, rollback to the server's state). `putFavourite` in `lib/foodCache.ts` flips the star in the detail, every search (prefix `foodSearches()`), `foodOwn()` (exact key) and `recents()`, and adds to or **removes from** `foodFavourites()` (exact key). `afterFavourite` then re-reads the detail, the favourites list and the suggestions. Recipes, `PUT|DELETE /recipes/:id/favourite`, web `useRecipeActions.setFavourite`, star on `RecipePage.tsx` only. Saved meals: none, no column. Tools: `set_favourite`, `set_recipe_favourite`. Record actions `favourite.set|unset`, `recipe.favourite_set|unset`.
- **The food search**: `useFoodFinder.tsx` (475 lines, hosts: `FoodSheet` and `IngredientPicker`), one list of foods, then the near list under the heading "Other matches" (`foods.sheet.nearTitle`), with "No food has every word" (`noneWithAll`) above it when no food holds every word. Server: `searchFoods` in `services/reads/foods.ts`, `ranked()` in `services/foodSearch.ts`, route `GET /foods/search`. The near list is read when the query has two words or more and fewer than `min(limit, NEAR_BELOW = 8)` foods hold them all. Order: the match group first, then favourites, then own foods and scanned products (`source <> 'fineli'`), then the rest. So scanned products come ahead of Fineli foods only within one match group.
- **The held lists**: `components/log/heldList.tsx`. `HeldLists`, `ListsGuard` (no rows until every list has answered or failed, then presses wait until the rows are at rest), `useHeldList` (order and set held while the list can be pressed), `releaseHeldLists`.
- **The food view**: `FoodDetailHeader` and `FoodDetailBody` in `components/foods/FoodDetail.tsx`, reused by the log sheet. `CopyToOwnButton.tsx` with `foods.detail.copyToOwn` "Copy to my foods" and `copyToOwnWithBarcode`, shown in the log sheet's food view and in the ingredient picker's.
- **A new own food in searches**: `afterOwnFoodSaved` in `lib/invalidation.ts` calls `putNewFoodInSearches` (the one search whose text is exactly the food's name, when it holds no full match, gets the food), then removes every other inactive search and resets every other active one. A reset search shows nothing until its new answer lands: `resetQueries` sets the query's own `state.data` to undefined, and `keepPreviousData` takes its placeholder from that same query (`#lastQueryWithDefinedData` in `queryObserver.js` of `@tanstack/query-core` 5.107.1), so it gets undefined too. In the log sheet that is harmless, because its search view is unmounted while a food view shows, so its searches are inactive and are removed.
- **Scans**: `lookupBarcode` in `services/writes/barcode.ts`. Every found Open Food Facts product upserts `food_lookups (user_id, food_id, looked_up_at)` with `looked_up_at = ctx.now` (`recordLookup`). Typed, scanned and assistant lookups all pass through it. A lookup that finds an own food returns before it and writes no row. No route lists lookups.
- **Kind marks**: `components/items/KindMark.tsx` (`KINDS` table), `lib/itemKind.ts` (`foodKind`: `ownFood` or `food`, used by `FoodRow`, `entryKind` and `suggestionKind`). A catalogue food has no glyph. `TODO.md`, "The kind marks on rows: three things to judge on your phone", holds three open layout questions. Its question 2 (no empty slot on unmarked rows) is the earlier choice that stands for entries and suggestions.
- **Icons**: `components/Icon.tsx`, Heroicons outline plus three Lucide kind glyphs joined into one path each.

### b.2 Changes

| Component                                                                                                         | Slice        | Change                              | Owns                                                                                                                                                                        | Depends on                                           |
| ----------------------------------------------------------------------------------------------------------------- | ------------ | ----------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ---------------------------------------------------- |
| `packages/types/src/query.ts`                                                                                     | S1           | new                                 | `queryFlag`, moved from `recipes.ts`                                                                                                                                        |                                                      |
| `packages/types/src/foods.ts`                                                                                     | S1, S6a      | modified                            | `own` on the search query and answer, `ScannedFoodsQuerySchema` (S1). `favourites` on the search query (S6a)                                                                | `query.ts`                                           |
| `packages/types/src/listFilter.ts`                                                                                | S6a          | new                                 | `FigureBoundsSchema`, `withinBounds`, `MEAL_SORTS`, `MealFilterSchema`, `filterMeals`, `sortMeals`, `FoodFilterSchema` (favourites). `recipeFilter.ts` calls `withinBounds` | `figures.ts`                                         |
| `packages/types/src/savedMeals.ts`                                                                                | S5, S6a      | modified                            | `favourite: z.boolean().default(false)` on `SavedMealSchema` (S5). The meal filter on `SavedMealsQuerySchema` (S6a)                                                         |                                                      |
| `packages/types/src/assistantChanges.ts`                                                                          | S5           | modified                            | `saved_meal.favourite_set`, `saved_meal.favourite_unset`                                                                                                                    |                                                      |
| `apps/backend/src/services/foodSearch.ts`                                                                         | S1, S6a      | modified                            | `ranked()` and `nearQuery()` take a scope (`all`, `own`, `catalogue`) (S1) and the food filter's predicate (S6a)                                                            |                                                      |
| `apps/backend/src/services/reads/foods.ts`                                                                        | S1, S6a      | modified                            | `searchFoods` with `own` (S1) and `favourites` (S6a). New `listScannedFoods` (S1)                                                                                           | `foodSearch.ts`, `foodScope.ts`                      |
| `apps/backend/src/services/foodFilter.ts`                                                                         | S6a          | new                                 | `foodFilterWhere(userId, filter)`: the one SQL form of the food filter. Favourites now, bounds later                                                                        | `foodRows.ts`                                        |
| `apps/backend/src/services/{reads,writes}/savedMeals.ts`, `writes/recorded/savedMeals.ts`                         | S5, S6a      | modified                            | `favourite` read, `setSavedMealFavourite` and its recorded wrapper (S5). The filter in `listSavedMeals` (S6a)                                                               | `listFilter.ts`                                      |
| `apps/backend/src/routes/foods.ts`                                                                                | S1, S6a      | modified                            | `GET /foods/scanned`, `own` on search (S1). `favourites` on search (S6a)                                                                                                    | services                                             |
| `apps/backend/src/routes/savedMeals.ts`                                                                           | S5, S6a      | modified                            | `PUT` and `DELETE /saved-meals/:id/favourite` (S5). The meal filter on `GET /saved-meals` (S6a)                                                                             | services                                             |
| `apps/backend/src/mcp/tools/foods.ts`, `meals.ts`, `writes/meals.ts`                                              | S1, S5, S6a  | modified                            | `list_scanned_foods`, `own` on `search_foods` (S1). `set_saved_meal_favourite` (S5). `favourites` on `search_foods`, the filter on `list_saved_meals` (S6a)                 | services, `recorded/`                                |
| `apps/backend/src/mcp/appRules.ts`                                                                                | S1, S5, S6a  | modified                            | sections 5 and 7 only (d.5). `WRITE_RULES` unchanged                                                                                                                        |                                                      |
| `apps/web/src/components/foods/FinderResults.tsx`                                                                 | S2           | new                                 | `FinderResults` and `Results` moved out of `useFoodFinder.tsx` unchanged, plus the split layout (`SplitResults`)                                                            | `foodSearchQuery`                                    |
| `apps/web/src/components/foods/useFoodFinder.tsx`                                                                 | S2           | modified                            | options `layout: "one" \| "mineFirst"` and `autoFocus`. Exports `ownSheetHandlers`, the one handler set for any `OwnFoodSheet` the host mounts (f.2)                        | `FinderResults.tsx`                                  |
| `apps/web/src/components/foods/FoodViewSheet.tsx`                                                                 | S2           | new                                 | A food in a sheet over a page: `FoodDetailHeader`, `FoodDetailBody`, and in its `stacked` slot `OwnFoodSheet` (copy, edit), `PortionSheet`, the delete confirmation         | `FoodDetail.tsx`, `useFavourite`, `useOwnFoodDelete` |
| `apps/web/src/components/recipes/LibraryFoods.tsx`                                                                | S2           | new, replaces `OwnFoodsSection.tsx` | The Foods segment's body: the rest lists under `ListsGuard`, the finder's results, the view sheet                                                                           | finder, queries, `heldList.tsx`                      |
| `apps/web/src/components/recipes/RecipesTab.tsx`                                                                  | S2, S6b      | modified                            | Foods segment wiring: the finder's field in the search row, **New food** through the finder's sheet, the Foods segment glyph (S2). Chips and Filter per segment (S6b)       |                                                      |
| `apps/web/src/lib/heldRows.ts`                                                                                    | S3a          | new                                 | `keepShownRows`: rows in the order they were shown, each with its latest data. The one row rule both hold hooks use                                                         |                                                      |
| `apps/web/src/components/log/heldList.tsx`                                                                        | S2, S3b      | modified                            | `useEveryListAnswered` takes its queries, so the Library passes its two (S2). `useHeldList` calls `keepShownRows`, behaviour unchanged (S3b)                                | `heldRows.ts`                                        |
| `apps/web/src/components/items/RowStar.tsx`, `useHeldMembership.ts`                                               | S3a          | new                                 | The star as a row's second control. Rows a star took out of a filter stay until the filter changes (f.4)                                                                    | `rows.ts`, `heldRows.ts`                             |
| `RecipeRow.tsx` (S3a), `FoodRow.tsx` (S3b), `SavedMealRow.tsx` (S5)                                               | S3a, S3b, S5 | modified                            | a `star` prop rendering `RowStar`. Meal rows reserve the star slot (S5)                                                                                                     | `RowStar`                                            |
| `apps/web/src/components/items/KindMark.tsx`, `lib/itemKind.ts`, `Icon.tsx`                                       | S4           | modified                            | kinds `fineliFood` and `offFood`, `sourceKind(food)`, glyphs `kindFineliFood`, `kindOffFood`. `FoodRow` uses `sourceKind`. `foodKind` unchanged for entries                 |                                                      |
| `apps/web/src/components/library/` (`ListChips.tsx`, `FilterButton.tsx`, `FilterSheet.tsx`, `listFilterDraft.ts`) | S6b          | new, from the recipe files          | One chip row, one Filter button, one filter sheet, configured per segment                                                                                                   | `listFilter.ts`                                      |
| `apps/web/src/lib/{api/foods.ts,queryKeys.ts,queryOptions.ts,foodCache.ts,invalidation.ts}`                       | S2, S6b      | modified                            | the new reads, the split search's key, prefix cache writes that reach Recently scanned and every filtered key (e.2)                                                         |                                                      |
| `apps/web/src/app/(app)/settings/_components/changeText.ts`                                                       | S5           | modified                            | the two meal favourite actions                                                                                                                                              |                                                      |
| `apps/web/messages/en.json`                                                                                       | all web      | modified                            | the strings in f.6. Additive except the renamed copy button                                                                                                                 |                                                      |

## c) Data model

### c.1 Recently scanned: no new table

`food_lookups` already is the per-user record of a lookup, with its time, refreshed on every repeat (`onConflictDoUpdate ... set lookedUpAt`). What it holds settles each question:

- **Per user, with a time**: yes, `(user_id, food_id)` primary key, `looked_up_at` set to the lookup's `ctx.now` on every found answer.
- **Typed barcodes count**: yes. A typed and a scanned code reach the same `lookupBarcode`. So does the person's assistant's `look_up_barcode`, which the list therefore includes. The record cannot tell them apart, and the proposed FR-SCAN-07 says so.
- **A scan that found one of his own foods**: does not count. Step 1 of the lookup returns the own food before any row is written. That food is in My foods, right above.
- **Only Open Food Facts products**: a Fineli food is never looked up by barcode.

The read joins `food_lookups` to `foods` with the same visibility rule every food read uses: `WHERE food_lookups.user_id = $1 AND visibleTo(userId) AND isNull(foods.retiredAt) ORDER BY looked_up_at DESC, food_id LIMIT $n`, with `visibleTo` and the retired check from `foodScope.ts`, as `ranked()` applies them. So a deleted food and any later visibility rule are covered in the one place that writes them. The primary key's leading `user_id` serves it. One person's rows are bounded by the 30-an-hour lookup budget, so no new index. A retired product leaves the list.

> **Assumption:** a product the person also copied as their own keeps its place in Recently scanned until newer scans push it out. Hiding it would need a barcode join against own foods for a rare case. One-line flip: add `NOT EXISTS (own food with the same padded barcode)` to the read.

### c.2 Saved meal favourites (S5)

```ts
// apps/backend/src/db/schema/savedMeals.ts, added column
favouriteAt: timestamp("favourite_at", { withTimezone: true }),
```

Nullable, as `recipes.favourite_at`. No index: a person's meals are read whole. `ALTER TABLE saved_meals ADD COLUMN favourite_at timestamptz` takes no rewrite. Rollback: drop the column. `SavedMealSchema` gains `favourite: z.boolean().default(false)`, so a new web reading an old server during a deploy parses.

### c.3 The record's actions (S5)

`ASSISTANT_CHANGE_ACTIONS` gains `saved_meal.favourite_set` and `saved_meal.favourite_unset`. `apps/backend/src/db/schema/assistantChanges.ts` builds the CHECK from that list, so the migration drops and adds `assistant_changes_action` with the full list, as 0009 and 0011 did. It is generated with `drizzle-kit generate`, never hand-appended. S5 has **one** migration: the column and the regenerated CHECK together, in the same backend deploy as the tool that writes the actions.

An old web meets the new actions safely. `getConnectionChanges` reads the Activity page as a typed `api.get` with no run-time parse, and `changeText.ts` reads an action it does not know as "Made a change" with no lines (its `default:` case). So no web guard has to deploy first.

### c.4 Migrations and the two unmerged branches

The last migration on master (`758890f`) is `0012_food_recipe_counts.sql`. Two unmerged lines of work already hold the next numbers and both regenerate the same CHECK:

| Branch                                                                                                  | Migrations                                                                                                   | Touches                                                                                |
| ------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------ | -------------------------------------------------------------------------------------- |
| `feat/grocery-list-changes` (on `grocery-list-backend`, `-screen`, `-assistant`)                        | `0013_grocery_list.sql`, `0014_grocery_owner.sql`, `0015_grocery_change_actions.sql` (regenerates the CHECK) | `ASSISTANT_CHANGE_ACTIONS`, about 70 lines of `packages/types/src/assistantChanges.ts` |
| `feat/gap-fill-screen` (Fill days, on `gap-fill-backend` and the grocery backend and assistant commits) | carries 0013 to 0015, adds `0016_entries_planned_action.sql` (regenerates the CHECK)                         | `ASSISTANT_CHANGE_ACTIONS` again                                                       |

Only S5 adds a migration in this design. The rule: **whichever lands later regenerates.** S5 generates its migration on the master it is rebased onto. If either branch above lands after S5, that branch drops its own generated migration and its journal entries, rebases, and runs `drizzle-kit generate` again, so its CHECK names S5's two actions as well. If they land first, S5 does the same over them. No one hand-edits `meta/_journal.json` or a generated CHECK. The reviewer of whichever lands last checks the generated SQL names every action in `ASSISTANT_CHANGE_ACTIONS` at that commit.

## d) API interface

All under `/api/v1`, Bearer, as today. Every change is additive: an old web never sends the new parameters and ignores the new fields.

### d.1 The search split (S1)

`GET /foods/search?q=&limit=&own=`

```ts
// packages/types/src/foods.ts
export const FoodSearchQuerySchema = z.object({
  q: /* unchanged */,
  limit: /* unchanged */,
  /** "true": the person's own foods that match come in `own`, and `foods` and `near` leave them out. */
  own: queryFlag.optional(),
});

export const FoodSearchResultSchema = z.object({
  foods: z.array(FoodSummarySchema),
  near: z.array(FoodSummarySchema),
  /** Present only when the query asked for it: the person's own foods that hold every word, in the search's order, at most `limit`. */
  own: z.array(FoodSummarySchema).optional(),
});
```

`queryFlag` is the `"true" | "false"` transform `recipes.ts` uses, not exported today. S1 moves it to `packages/types/src/query.ts` and imports it in both.

Service: `searchFoods(ctx, { q, limit, own })`. Without `own`, exactly today's query and answer. With `own`:

1. `ranked()` with scope `own` (`foods.source = 'user'`) and `limit`: the `own` list.
2. `ranked()` with scope `catalogue` (`foods.source <> 'user'`) and `limit`: the `foods` list.
3. **The near rule is today's, counted on both lists together**: when the query has two words or more and `own.length + foods.length < min(limit, NEAR_BELOW)`, `nearQuery` with scope `catalogue` gives `near`, minus the foods in `foods` (`notAmong`). Since neither list reaches its limit below `NEAR_BELOW`, the split answers the same foods holding every word that Log food answers for the same words, and reads the near list in exactly the cases Log food does.

> **Assumption:** an own food holding all words but one is left out of a split search. It is rare (the person names their own foods), and it would sit under Other matches, a heading that means "not yours". One-line flip: a scope-`own` near query, appended after the full matches in `own`.

### d.2 Recently scanned (S1)

`GET /foods/scanned?limit=` answers 200 `{ foods }` (`FoodListSchema`), newest lookup first, `limit` 1 to 20, 5 by default (`ScannedFoodsQuerySchema`). The route is declared before `GET /foods/:id`, or Express reads "scanned" as an id. Service `listScannedFoods(ctx, { limit })` in `reads/foods.ts`, selecting `summaryColumns(userId)`, so `isFavourite` and the display name follow the rules every list follows. The read is c.1's.

### d.3 Saved meal favourite (S5)

`PUT /saved-meals/:id/favourite` and `DELETE /saved-meals/:id/favourite`: 204, also when already so. 404 `saved_meal_not_found` for another user's or a deleted meal. An archived meal can be marked. Service `setSavedMealFavourite(ctx, id, favourite)` in `writes/savedMeals.ts`: one update of the meal's own row, `favourite_at = CASE WHEN $fav THEN coalesce(favourite_at, now) ELSE NULL END`, with no user lock, as archiving. It follows `setRecipeFavourite` in `writes/recipes.ts` line for line. Its recorded wrapper derives `unchanged` from the state it read before, never from the service's outcome, as every `recorded/` function does.

### d.4 Filters (S6a)

```ts
// packages/types/src/listFilter.ts
export const FigureBoundsSchema = z.object({
  minProteinG: z.number().min(0).optional(),
  maxProteinG: z.number().min(0).optional(),
  minEnergyKcal: z.number().min(0).optional(),
  maxEnergyKcal: z.number().min(0).optional(),
});
export const MEAL_SORTS = ["name", "protein", "energy"] as const;
export const MealFilterSchema = FigureBoundsSchema.extend({
  archived: z.boolean().default(false),
  q: z.string().max(100).optional(),
  source: z.string().max(40).optional(),
  favourites: z.boolean().optional(),
  sort: z.enum(MEAL_SORTS).default("name"),
});
/** The Foods tab's filter. Favourites only. Bounds per 100 g join it by `.extend(FigureBoundsSchema.shape)` if Artur asks (Q5). */
export const FoodFilterSchema = z.object({ favourites: z.boolean().optional() });
export type FoodFilter = z.infer<typeof FoodFilterSchema>;
```

- `withinBounds(figures, bounds)` is today's `within` pair from `recipeFilter.ts`, moved and exported. `filterRecipes` calls it. No recipe behaviour changes.
- `filterMeals(meals, filter)` keeps `mealFilter`'s word rule (name or source, folded), then the source compared as the log sheet compares it, favourites, bounds per meal. `sortMeals(meals, sort)`: by name in Finnish order (`byNameThenId`), most protein per meal first, fewest kcal per meal first, ties by name.
- `GET /saved-meals` takes the meal filter as query strings (`SavedMealsQuerySchema` extended, `queryFlag` for booleans). With none, it answers what it answers today. `listSavedMeals(ctx, filter)` applies `filterMeals` and `sortMeals` after the read. The web still reads the whole list once and filters on the device with the same two functions.
- `GET /foods/search` takes `favourites` (`queryFlag`). `searchFoods` adds `foodFilterWhere(userId, filter)` to the `WHERE` of each of its ranked and near queries, before their `LIMIT`, so the filter narrows the whole catalogue and never only the first 30. `foodFilterWhere` is `isFavourite(userId)` when `favourites`, else nothing.
- At rest, the Foods tab's Favourites view reads today's `GET /foods/favourites`. `/foods/own` and `/foods/scanned` take no filter, since Favourites at rest replaces them (f.7).

**Bounds later, without rework.** If Artur answers Q5 with bounds, the slice adds `FigureBoundsSchema` to `FoodFilterSchema`, one clause per bound to `foodFilterWhere` (`round(protein_g, 1) >= $min` and the same on `energy_kcal`, matching `withinBounds`, with a parity test on 22.25, 22.35 and 0.05), the filter to `/foods/own`, `/foods/scanned` and `/foods/favourites`, and a sheet to the Foods filter config. Nothing built now has to change shape for it: the predicate has one home, the filter object is already in the search key, the cache writes already reach every key by prefix (e.2), and the Foods config already has a slot for a sheet that is empty. Nothing is built for bounds until he answers.

### d.5 MCP tools and the app rules

| Tool                                    | Slice   | Service                                                  | Input                                                            | Answer                                  |
| --------------------------------------- | ------- | -------------------------------------------------------- | ---------------------------------------------------------------- | --------------------------------------- |
| `search_foods` (changed)                | S1, S6a | `searchFoods`                                            | adds `own` (S1), then `favourites` (S6a), both boolean, optional | the route's answer                      |
| `list_scanned_foods` (new, read)        | S1      | `listScannedFoods`                                       | `limit` 1 to 20, 5 by default                                    | `{ foods }`                             |
| `list_saved_meals` (changed)            | S6a     | `listSavedMeals`                                         | adds `q`, `source`, `favourites`, the four bounds, `sort`        | `{ meals }`                             |
| `set_saved_meal_favourite` (new, write) | S5      | `setSavedMealFavourite` through `recorded/savedMeals.ts` | `savedMealId`, `favourite`, `requestKey`                         | `{ outcome }` as `set_recipe_favourite` |

Descriptions, in the style of the existing ones:

- `search_foods`, appended: "With own true, own lists the person's own foods that match, and foods and near leave them out. With favourites true, every list keeps only favourites."
- `list_scanned_foods`: "The Open Food Facts products the person or their assistant looked up by barcode, the most recent first, each with its figures per 100 g."
- `set_saved_meal_favourite`: "Marks a saved meal as a favourite, or takes it off. A favourite meal is listed first where meals are offered for logging."

**App rules, against the caps.** `appRules.test.ts` caps `APP_RULES` at 12,000 characters and `WRITE_RULES` at 3,500. Measured: master 10,242 and 3,470. `feat/grocery-list-changes` 11,092 and 3,487. `feat/gap-fill-screen` 11,546 and 3,498. The two lines overlap only in the grocery backend and assistant commits (10,958), so with both landed the base is about **11,680** (11,546 plus the 134 that `feat/grocery-list-screen` and `-changes` add). Figures below take that base.

| Slice | Where                        | Sentence, appended                                                                                                       | Characters | APP_RULES after, from 11,680 |
| ----- | ---------------------------- | ------------------------------------------------------------------------------------------------------------------------ | ---------- | ---------------------------- |
| S1    | section 5 (`foods.md`)       | " list_scanned_foods lists the products looked up by barcode, newest first."                                             | 74         | 11,754                       |
| S5    | section 7 (`saved-meals.md`) | " A favourite meal comes first where meals are offered for logging."                                                     | 66         | 11,820 (180 to spare)        |
| S6a   | none                         | No sentence. Its tool parameters describe themselves (`favourites` on `search_foods`, the filter on `list_saved_meals`). | 0          | 11,820                       |

- **`WRITE_RULES` does not change: 0 characters.** Its opening sentence already says the connection can "mark favourites", which covers a saved meal as it covers a food. The sentence and the test that pins it (`appRules.test.ts` line 122) stay as they are. `set_saved_meal_favourite` is named by its own description, and section 7 says what a meal favourite does.
- With every unmerged branch and this design landed, `APP_RULES` is about 11,820 of 12,000, and `WRITE_RULES` 3,498 of 3,500. These are estimates from today's branches. Each slice's engineer measures both again at the slice's own base, after rebasing, and reports the figures in the PR. A sentence that no longer fits is shortened, never squeezed in by trimming another section without review.
- The S1 sentence leaves out who looked a product up: the `list_scanned_foods` description says "the person or their assistant".
- Re-stamp in `APP_RULES_SOURCES` every feature doc a slice changes: `foods.md` (S1, S2, S6a), `connected-ai.md` (S1, S5, S6a), `saved-meals.md` (S5, S6a), `quick-logging.md` (S5, the order of My meals. Sections 6 and 12 cite it, so both are re-read), `recipes.md` (S6a, when `withinBounds` moves).

## e) Data flow

### e.1 Reads and the finder

**Browse at rest (S2).** The Foods segment mounts. `LibraryFoods` reads `ownFoodsQuery()` (cached, the log sheet's) and `scannedFoodsQuery(5)` (`["foods", "scanned", 5]`). The two lists sit inside `ListsGuard` from `components/log/heldList.tsx`, under a `HeldLists`-style wait over these two queries, so neither shows rows until both have answered or failed, and presses wait until rows shown after a wait are at rest. A late Recently scanned never pushes My foods, and a late My foods never pushes Recently scanned under a finger. `useEveryListAnswered` takes the query list as a parameter so the Library passes its two. The log sheet passes its five, unchanged.

**Search (S2).** The field is the finder's. After 150 ms of no typing with two characters or more, `foodSearchQuery(q, { own: true })` reads `GET /foods/search?q=&own=true` under `queryKeys.foodSearch(q, { own: true })`, which normalises the text with `foodSearchKey` as the plain key does: `["foods", "search", foodSearchKey(q), "own"]`, under the `foodSearches()` prefix. The answer's `own` fills My foods. Its `foods` then `near`, one after the other, fill Other matches. The previous answer stays while the next loads (`keepPreviousData`). Clearing returns the rest lists. A barcode of 8 to 14 digits shows the finder's barcode block instead.

**A scan in the Library (S2).** The camera button or **Look up** runs `useBarcodeLookup`. A found food opens the food view sheet at once, as a row would (the finder's `canOpenFood` is `open && canPick && !stackedOpen`, f.1). `afterBarcodeFound` also marks `["foods", "scanned"]` stale on every found answer, not only on `newlyVisible`, since the order changed. The list reads again when it is next on screen, after the field is cleared.

**Open a food (S2).** A row press opens `FoodViewSheet` with the row's summary at once. The Library passes no `busy` to `FoodRow`, so no busy ring is drawn in the star slot (S3b's `RowStar` sits there). `foodDetailQuery(id)` fills the detail. The star runs `useFavourite`.

**Copy as my food (S2).** It opens the view's own `OwnFoodSheet`, filled from the detail, with the finder's carried barcode if any, and the finder's `ownSheetHandlers` (f.2). On save, `afterOwnFoodSaved` runs as today: the new food joins My foods at its place by name (`putNewOwnFood`), `putNewFoodInSearches` puts it into the search for exactly its name, now in both key forms (see e.2). Every other inactive search is removed, as today. Every other active **split** search is invalidated, not reset (`invalidateQueries` with `type: "active"`, `refetchType: "active"`): it keeps its data, so its rows and their DOM stay under the view sheet, and it reads again there. The row the view was opened from is still the same element when the view closes, so focus can return to it. Active plain searches keep today's reset, which only the log sheet and the picker use. The view switches to the new own food.

**New food saved from the finder's sheet (S2).** The page-level sheet (**New food**, "Enter it from the label" after a miss, "Add as own food" in the barcode block) closes, as the Library's does today. The new food joins My foods by name. No view opens: the person was making a food, not looking one up, and a sheet opening as another closes is two animations for one action. Focus goes to the barcode block's found row when the finder holds one (`barcode.savedOwnFood`, as in the log sheet), else to the new food's row in My foods when the tab is at rest, else to the search field.

**Star a row (S3a, S3b, S5).** `RowStar` calls `useFavourite` (food), `useRecipeActions.setFavourite` (recipe) or `useMealFavourite` (meal, S5). The flip is optimistic in every cached list (e.2). The list's membership is held (f.4). A failure puts the star back and a toast says why.

**Filter (S6b).** The page holds each segment's filter. Recipes and Meals filter on the device with `filterRecipes`/`filterMeals` and sort with `sortRecipes`/`sortMeals`. Foods with Favourites on reads `favouriteFoodsQuery()` at rest and sends `favourites=true` with the split search, which is part of its key.

### e.2 Cache writes that reach every list (S2)

`putFavourite`, `editRows` and `dropFood` in `lib/foodCache.ts` change in S2 so a flip, a rename, a delete and a gone food reach every list the Foods tab shows:

- **Recently scanned**: a new `queryKeys.foodScanned()` prefix, `["foods", "scanned"]`, written with `setQueriesData` by all three. Today none of them reaches it, so starring a scanned product from the view leaves its Recently scanned row unstarred.
- **Own foods and favourites by prefix**: the `foodOwn()` and `foodFavourites()` writes switch from `setQueryData` on the exact key to `setQueriesData` on the key as a prefix. Today these are the only keys, so nothing changes now. If bounds come (Q5), filtered keys under the same prefixes follow with no further change to the writes.
- **The split answer's `own` list**: `mapSearchRows` maps `own` too when present. `putNewFoodInSearches` writes the exact-name search in its split form as well as its plain form: when `queryKeys.foodSearch(food.name, { own: true })`, that is `["foods","search", foodSearchKey(food.name), "own"]`, is cached with an empty `own`, the food becomes its `own` list. The key is built through `queryKeys.foodSearch`, never by hand, so it is the normalised key the query was cached under. Every word of the search is in the name, so it holds every word, and an own food never appears in `foods` or `near` of a split answer. That is the narrow rule of today, applied to one more key. No other cached search is edited on the device (rejected alternative: deciding on the device which searches a new food matches).
- **Active split searches are invalidated, not reset** (`afterOwnFoodSaved`), as e.1 says. A split key is told apart by its last element, `"own"`.
- **Favourites removal stays**: `putFavourite` still takes an unstarred food out of the favourites list. The Foods tab's Favourites view keeps the row by holding its data, not by changing the cache (f.4).

## f) Frontend architecture

### f.1 The Foods tab (S2)

`LibraryFoods.tsx` replaces `OwnFoodsSection.tsx`. `RecipesTab` calls `useFoodFinder` once, at the page, so the field keeps its text when the segment changes and comes back. What the page passes:

| Option             | The Library's value                                                                                                                                                     |
| ------------------ | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `layout`           | `"mineFirst"`. The log sheet and the picker keep `"one"`, the default.                                                                                                  |
| `label`            | `t("recipes.search.foods")`, "Search foods".                                                                                                                            |
| `autoFocus`        | `false`. New option, default `!isMobile` as today. Switching segments with the keyboard on desktop never moves focus into the field, as the Library's field does today. |
| `open`             | `segment === "foods"`. A barcode answer opens the view only while the Foods segment shows.                                                                              |
| `canPick`          | `!view.isOpen`. With the view open, a barcode answer stays in the block and opens nothing over it.                                                                      |
| `inputRef`         | the page's search field ref, as today.                                                                                                                                  |
| `contentRef`       | the page's main element, which the scanner returns focus within.                                                                                                        |
| `say`              | the page's status line.                                                                                                                                                 |
| `onPick`           | opens `FoodViewSheet` on the food, with the row (or the barcode block's row) as the opener that focus returns to.                                                       |
| `onSavedOwnFood`   | focus as in e.1, "New food saved from the finder's sheet".                                                                                                              |
| `onOwnFoodDeleted` | the row leaves My foods (`afterFoodDeleted`), focus to the next row, else the one before, else **New food**.                                                            |
| `onFoodGone`       | the toast "This food is no longer available.", as the Library does today.                                                                                               |
| `onType`           | not passed.                                                                                                                                                             |

It renders `finder.field` in the search row on the Foods segment, `finder.results({ browse, notice })` as the segment's body and `finder.stacked` at the page's top level, where the page-level `OwnFoodSheet` and the scanner stack over the page alone. **New food** opens `finder.ownSheet`. `RecipesTab`'s own `OwnFoodSheet` for foods goes. On Recipes and Meals the search row keeps today's `SearchField`.

`FinderResults` and `Results` move from `useFoodFinder.tsx` into `FinderResults.tsx` unchanged (the hook is at 475 of the 500 lines the lint allows). The split layout is a sibling of `Results`, `SplitResults`, chosen by `layout`.

**At rest** (fewer than two characters): `browse` is

1. **My foods**, with the person glyph before the heading (`KindLabel kind="ownFood"`). Rows by name. Empty: "Foods you add appear here." Cannot be read: "Your foods show here once Hovimestari can reach the server."
2. **Recently scanned**, with the scan glyph before the heading (`KindLabel kind="offFood"`, from S4, which merges before S2). At most five rows, newest first. Empty: "Products you scan appear here." Cannot be read: "Your scanned products show here once Hovimestari can reach the server."

While either list loads, each keeps one line's room under its heading (`listLineFrame`), and neither shows rows until both have answered or failed (`ListsGuard`, e.1).

**Searching** (two characters or more, not a barcode). Exactly two sections, each a `section` with an `h2` styled `sectionTitle`:

| State                               | My foods                                                   | Other matches                                     | Under them             |
| ----------------------------------- | ---------------------------------------------------------- | ------------------------------------------------- | ---------------------- |
| own and the rest match              | rows                                                       | the full matches, then the near matches, one list | nothing                |
| only the rest matches               | "No food matches."                                         | rows as above                                     | nothing                |
| only near matches outside own foods | rows or "No food matches."                                 | the near matches                                  | nothing                |
| only own foods match                | rows                                                       | "No food matches."                                | nothing                |
| nothing in any list                 | "No food matches."                                         | "No food matches."                                | **Clear search** (f.7) |
| offline, no answer held             | one line in place of both: "Search needs a connection."    |                                                   |                        |
| failed, no answer held              | "Search did not work." and **Try again**, in place of both |                                                   |                        |

- **Other matches** is one `<ul>` of `[...foods, ...near]`, in the server's order. No heading, divider or line sets the near matches apart. It says "No food matches." only when both are empty. **Clear search** shows only when both sections are empty.
- **What this means next to Log food**, checked in the code. Log food lists the foods holding every word with no heading, then the near list under "Other matches". The Library lists the person's own full matches under My foods, then the rest of the full matches and the near list under Other matches. For the same words, every near food sits under a heading "Other matches" on both screens, and the set of foods is the same on both, with two small differences. An own food holding all words but one is in Log food's near list and not in the Library's (d.1). And Log food's near list holds at most 8 and may include own foods, while the Library's is catalogue foods only, so the Library can show a few catalogue near foods that own near foods push out of Log food's eight. The few rule is counted on both lists together, so the near list appears for the same words on both screens (d.1). Nothing is ordered on the device: the server's order is concatenated. No state shows a section disagreeing with Log food in a way that reads as wrong: on each screen, "Other matches" means foods other than the list above it.
- Recently scanned never shows while searching. A scanned product that matches is in Other matches, ranked as the log sheet ranks it.
- A screen reader hears one live line per answer: "2 of your foods match. 12 other matches." or "None of your foods matches. 3 other matches." The other count is `foods.length + near.length`.
- The page does not scroll as results come or as the text changes. The field is in view while typing, and the results start under it.
- With a barcode typed, the finder's barcode block replaces both sections, exactly as in the log sheet, its buttons included.

### f.2 The food view sheet (S2)

`FoodViewSheet`, a `BottomSheet` with `size="tall"`, the `md:max-w-lg` dialog from `md`, so its top edge is the log sheet's. It holds one food, no navigation stack.

- **Header**: `FoodDetailHeader` with **Back**, the food's name on one line, and the star. **Back** closes the sheet. It is called Back, not Close, because it is the same header as the log sheet's food view, where Back returns to the search, and a person who logs from one and browses from the other meets one control in one place with one name. Here it returns to the list the food was opened from. Focus starts on **Back**. Closing returns focus to the row that opened it, else to the search field.
- **Body**: `FoodDetailBody`, as in the log sheet's food view minus the log block: the name and the other language's name, the source line (with **About the data**, which closes the sheet on its way to Settings), **Copy as my food** for a Fineli or Open Food Facts food, **Per 100 g**, **Portions** with **Add a portion**, and for an own food **Edit food** and **Delete food**.
- **Entry guard**: the body takes no press for half a second after the sheet opens, as the ingredient picker's results do, so a double tap on a row presses nothing in the view. **Back** and the star take a press at once.
- **Stacked**: its own `OwnFoodSheet` (copy, edit), `PortionSheet` and the delete `ConfirmDialog`, in its `stacked` slot so Base UI nests them.
- **The own-food sheet's handlers are the finder's.** `useFoodFinder` exports `ownSheetHandlers: { carried, onSavedFood, onDeleted, onFoodGone }`, the exact set its own mount uses today: `onSavedFood` ends the carry when the saved barcode matches it **and** calls `barcode.savedOwnFood(saved)`, so the held barcode block shows the food as found. Both mounts spread it, and each adds only what is its own (`open`, `onClose`, `returnFocusTo`, the start or the food). So after "scan, miss, Search by name, open a Fineli food, Copy as my food with the barcode", the barcode block is in the same state it would be from the finder's own sheet.
- **A copy saved**: the view shows the new own food, with no entry guard, as a copy saved in the log sheet does. Its row joins My foods under the sheet.
- **Delete**: asks "Delete Mummon pulla?" with "This removes the food and its portions.", then closes and moves focus to the next row of the list it came from, else the one before, else **New food**.
- **A food gone** (deleted elsewhere): the sheet closes and the toast says "This food is no longer available.", as the Library does today.
- **Offline**: it opens on the row's summary. The portions say "Portions show here once Hovimestari can reach the server." **Copy as my food** is absent while the detail cannot be read. A star press fails at once, the star goes back and the line at the top of the body says "You are offline.", as `favouriteError` does in the log sheet. A toast would sit under the modal sheet.

**The parent never closes alone** (lesson 10 of `docs/design/mobile-ui-lessons.md`). Every path that closes the view while a child of it is open closes the child and the view in one state update, so no child is left open over a parent that is gone, and focus is placed once:

| Path                                                    | What closes, in one update                  | Focus after                                                                   |
| ------------------------------------------------------- | ------------------------------------------- | ----------------------------------------------------------------------------- |
| **Delete food** inside the view's edit sheet            | the edit sheet and the view                 | the next row of the list it came from, else the one before, else **New food** |
| The delete `ConfirmDialog` confirming                   | the dialog and the view                     | as above                                                                      |
| A food gone while the edit or the portion sheet is open | the open child and the view, then the toast | the row that opened the view if it is still there, else the search field      |

`FoodViewSheet.test.tsx` has a test per row: after the path, no sheet or dialog is open and `document.activeElement` is the named element.

### f.3 The star on a row (S3a, S3b, S5)

`RowStar` is the row's second control, a `button` sibling of the row's main control inside the `<li>`, absolutely placed over the slot the row already reserves for its static star:

- Its target is 44 by 44 px (`rowControlShape`), and its glyph is the 20 px star at exactly the place the static star is drawn today: top-aligned on food and meal rows, vertically centred on recipe rows. The target reaches 12 px into the gap before the slot and into the row's end gutter (`--row-bleed-r`, 16 px on a phone, 12 px from `md`). It overlaps no text.
- The main control keeps its reserved slot, now empty (`invisible`), so every row's text has the width it has today, with and without the control.
- Off: outline star in ink-muted. On: filled star in the accent. Selection is the accent, as `FavouriteButton` draws it.
- Name: "Favourite, Shakshuka" with `aria-pressed`. A press washes only its own shape (`rowControlWash`). The row's main control keeps its own wash.
- Writes wait while the app asks the server for today (`held`), dimmed and `aria-disabled`, as `FavouriteButton` does.
- Where: every row of the active Recipes list, My foods, Recently scanned, both search sections, the Foods Favourites list (S6b) and, from S5, the active Meals list. Not on archived recipes or archived meals. Not in the log sheet's lists (left out, section g).
- The Library passes no `busy` to `FoodRow` (e.1), so the busy ring and `RowStar` never share the slot. The log sheet keeps its ring and has no `RowStar`.
- At 320 px: the 44 px target fits in the row's end, and no figure or name moves.

### f.4 Nothing moves when a star is pressed (S3a)

`useHeldMembership(items, idOf, key)` in `components/items/useHeldMembership.ts` returns `{ rows, pressed, forget }`:

- `key` is everything that decides membership on the segment: segment, search text, chips, bounds, sort. While it holds, `rows` keeps the rows in the order they were shown, each with its latest data from `items` where `items` holds it. That rule is `keepShownRows` in `lib/heldRows.ts`, which `useHeldList` in the log sheet calls too, so the two hooks share one row rule.
- `pressed(row)` records a row as the person's press left it, `{ ...row, isFavourite: next }`, before the write. A row that leaves `items` while the key holds stays, with that record, only if the person pressed its star in this list. Any other row that leaves `items` leaves the screen: a food deleted or gone, a change from another device.
- A row new to `items` while the key holds (a favourite made on another device, read on a refetch) joins at the end of the list, so nothing above moves.
- When the key changes, or the page is left or reloaded, `rows` is `items` again and the records are dropped.
- `forget(id)` drops a record. `LibraryFoods` calls it from the view's delete and gone paths, so a food deleted after its star was pressed off leaves the list.

**Why the hold keeps data, not ids.** On Recipes and Meals the device filters a full cached list, so an unstarred recipe is still in the cache. On Foods, the Favourites view at rest reads `foodFavourites()`, and `putFavourite` takes an unstarred food out of it at once, then `afterFavourite` reads it again without the food. A hold on ids alone has nothing to draw. Keeping the person's own press as the record draws the row with its star empty, the same property the Recipes tab gets: the row stays, star off, until the person changes the filter or leaves.

**Why not stop `putFavourite` removing the row while a Foods Favourites list is mounted** (the other option the review named): that is a global flag on a cache write for one host, and the log sheet's Favourites list, which reads the same key, would then show the row too. Rejected.

Pressing a star never changes the list's order: no Library order reads favourites. A favourite pressed on in a search stays where it is, though the next search ranks it higher (step 2 of the rule).

**Tests that fail on today's code**:

- S2, `foodCache.test.ts` and `FoodViewSheet.test.tsx`: with `["foods","scanned",5]` cached, the view's star flips the product's Recently scanned row. Fails on today's `putFavourite`, which never writes that key. **This is the test that proves the cache write reaches Recently scanned.**
- S3b, `LibraryFoods.test.tsx`: a scanned row's own star flips its row in Recently scanned and in a cached split search. It fails before S3b only for want of the control. It proves the row's control, not the cache write, which S2's test proves.
- S3a, `RecipeList.test.tsx`: with Favourites on, a star pressed off keeps the row, star empty, until the search, a chip, the sort or a bound changes. Fails today (no row star).
- S6b, `LibraryFoods.test.tsx`: with Favourites on at rest, a star pressed off keeps the row, star empty, after `afterFavourite`'s read lands without it. Run against a build where `useHeldMembership` holds ids only, to see it fail.

### f.5 Source marks (S4)

| Kind                    | Glyph (`Icon` name, source set)               | Spoken after the name     | Where                                         |
| ----------------------- | --------------------------------------------- | ------------------------- | --------------------------------------------- |
| own food                | `kindOwnFood`, Lucide `user-round` (as today) | "Your food"               | food rows, My foods headings                  |
| Fineli food             | `kindFineliFood`, Lucide `database`           | "Fineli food"             | food rows                                     |
| Open Food Facts product | `kindOffFood`, Lucide `scan-barcode`          | "Open Food Facts product" | food rows, Recently scanned heading           |
| Foods segment (S2)      | `foods`, Lucide `apple`                       | none, a legend            | the Library's Foods segment only, never a row |

- **Food rows only.** `lib/itemKind.ts` gains `sourceKind(food)`, answering `ownFood`, `fineliFood` or `offFood` by `source`, and `FoodRow` calls it in place of `foodKind`. `foodKind`, `entryKind` and `suggestionKind` are unchanged, so Day tab entries and "From your library" keep their marks as they are and a catalogue food there still draws no slot. `ItemKind` becomes `"recipe" | "meal" | "ownFood" | "fineliFood" | "offFood" | "food" | "estimate"`.
- `FoodRow` is every food row where foods are searched or browsed: the Library's Foods tab, Log food's search and its Recent (food rows), Favourites and My foods lists, the barcode answer, and the recipe ingredient picker.
- The glyphs are joined into one path each and drawn in Heroicons' frame at 16 px, stroke 1.5, as the three kind marks are. Lucide is ISC, credited in the file's header with the others.
- Muted ink in both themes, like every kind mark. No hue: a mark is a shape, never a colour, and the screen reader hears the word.
- **The Foods segment glyph** rides S2. An apple on a row read as fruit on a bread in an earlier review, so the apple stands only before the segment's word **Foods**, where it names all foods. One alternative, if he reads the apple as fruit there too: Lucide `wheat`, a grain head, which reads as "food" without naming a fruit. Swapping is one path in `Icon.tsx`.

### f.6 Copy

New and changed catalog entries. No em dash, no semicolon, no judgement word.

| Key                                           | Text                                                                                                            | Slice |
| --------------------------------------------- | --------------------------------------------------------------------------------------------------------------- | ----- |
| `foods.detail.copyToOwn` (changed)            | Copy as my food                                                                                                 | S2    |
| `foods.detail.copyToOwnWithBarcode` (changed) | Copy as my food with the barcode                                                                                | S2    |
| `recipes.search.foods` (changed)              | Search foods                                                                                                    | S2    |
| `recipes.foods.scannedTitle`                  | Recently scanned                                                                                                | S2    |
| `recipes.foods.scannedEmpty`                  | Products you scan appear here.                                                                                  | S2    |
| `recipes.foods.scannedUnavailable`            | Your scanned products show here once Hovimestari can reach the server.                                          | S2    |
| `recipes.foods.otherTitle`                    | Other matches                                                                                                   | S2    |
| `recipes.foods.ownCount`                      | {count, plural, =0 {None of your foods matches.} one {1 of your foods matches.} other {# of your foods match.}} | S2    |
| `recipes.foods.otherCount`                    | {count, plural, one {# other match.} other {# other matches.}}                                                  | S2    |
| `items.favouriteOf`                           | Favourite, {name}                                                                                               | S3a   |
| `items.kind.fineliFood`                       | Fineli food                                                                                                     | S4    |
| `items.kind.offFood`                          | Open Food Facts product                                                                                         | S4    |
| `settings.activity.*` (two lines)             | "Marked the meal Chicken bowl as a favourite" and "Took the meal Chicken bowl off the favourites"               | S5    |
| `recipes.filter.mealsTitle`                   | Filter meals                                                                                                    | S6b   |
| `recipes.filter.showMeals`                    | Show meals                                                                                                      | S6b   |
| `recipes.filter.perMeal`                      | Per meal                                                                                                        | S6b   |
| `recipes.filter.mealSorts.protein`            | Most protein per meal                                                                                           | S6b   |
| `recipes.filter.mealSorts.energy`             | Fewest calories per meal                                                                                        | S6b   |
| `recipes.foods.favouritesEmpty`               | Foods you mark as favourites appear here.                                                                       | S6b   |

The Foods segment glyph needs no string: it is `aria-hidden`, and the segment's word is its name. Reused unchanged: "Show only" (`recipes.list.chips`, the chip group's name on every segment), "My foods", "Favourites", "No food matches.", "Clear search", "Clear search and filters", "Search needs a connection.", "Search did not work.", "Try again", "Name", the four bound labels, "Clear", "Cancel", "This food is no longer available.", "Delete {name}?", "This removes the food and its portions.". `foods.sheet.nearTitle` ("Other matches") and `nearCount` are unchanged. The Activity lines follow the wording of the existing recipe favourite lines in `changeText.ts`, and the engineer copies their form exactly.

### f.7 Filters on every tab (S6b), and one empty state

The recipe files become one set in `components/library/`, each configured by the segment. Recipes keeps every pixel and every behaviour its page doc states, but the empty state below.

| Part                         | Recipes (today)                                                            | Meals                                                                   | Foods                                                                                                                                                                               |
| ---------------------------- | -------------------------------------------------------------------------- | ----------------------------------------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Chips                        | **Favourites**, then tags, any number, all must hold                       | **Favourites**, then each source, one at a time (a meal has one source) | **Favourites** alone                                                                                                                                                                |
| Filter button and sheet      | yes: sort and bounds per serving                                           | yes: sort and bounds per meal                                           | none (no sort, no bounds until Q5). The config's sheet slot is empty, so the search field spans the row, as today                                                                   |
| Sort                         | Name, Last on a day, Most protein per serving, Fewest calories per serving | Name, Most protein per meal, Fewest calories per meal                   | none                                                                                                                                                                                |
| Where applied                | on the device                                                              | on the device (`filterMeals`, `sortMeals`)                              | at rest, the favourites list. Searching, on the server (`favourites=true`)                                                                                                          |
| At rest with Favourites on   | the favourite recipes                                                      | the favourite meals                                                     | one list, **Favourites**, every favourite food of any source, newest favourite first, in place of My foods and Recently scanned. Empty: "Foods you mark as favourites appear here." |
| Searching with Favourites on | the favourite recipes that match                                           | the favourite meals that match                                          | My foods and Other matches, each holding favourites only                                                                                                                            |

Every segment's chip row is drawn from the first frame with **Favourites** at least, so the list starts at the same place on all three segments and never moves when the tags or sources load. The Meals chips keep the log sheet's rule for a source: it shows while some active meal names it, and a chosen one stays a chip while chosen. Leaving a segment lets go of its order and bounds, as Recipes does today. Back from a recipe's page keeps only the Recipes segment's place, as today.

**One empty state for all three tabs** (shared part `components/library/ListEmpty.tsx`). When nothing on a segment matches, each list says its own line ("No recipe matches.", "No meal matches.", or Foods' "No food matches." in each section), then one text button, centred in the column, 32 px under the last line, its target 44 px tall: **Clear search** when only text is in force, **Clear search and filters** when a chip or the filter is too. Recipes' left-aligned button moves to this. Before S6b, S2 builds `ListEmpty` for Foods, and Recipes and Meals adopt it in S6b, when their empty states are rewritten anyway.

### f.8 Wireframes at 375 px

Glyphs: `[pot]` recipe, `[fork]` saved meal, `[me]` own food, `[db]` Fineli food, `[scan]` Open Food Facts product, `[apple]` the Foods segment, `☆` star off, `★` star on, `[cam]` camera, `(x)` clear. Rules are full width. Widths are the 343 px column inside 16 px gutters. All shown after S4.

**1. Foods tab at rest**

```
Library
┌──────────────┬──────────────┬──────────────┐
│ [pot]Recipes │ [fork] Meals │ [apple]Foods │  segments, 48
└──────────────┴──────────────┴──────────────┘
[                 New food                    ]  48
[ 🔍 Search foods                       [cam] ]  48

[me] MY FOODS
Oma proteiinirahka                          ☆
[me] 72 kcal · 12.0 g protein
     per 100 g
─────────────────────────────────────────────
Proteiinijuoma, kaakao                      ★
[me] 60 kcal · 11.0 g protein
     per 100 g

[scan] RECENTLY SCANNED
Eila laktoositon kevytmaitojuoma, Valio     ★
[scan] 38 kcal · 3.5 g protein
       per 100 g
─────────────────────────────────────────────
Rahka vanilja, Arla                         ☆
[scan] 98 kcal · 10.0 g protein
       per 100 g
```

**2. Searching, matches in both sections** ("rahka")

```
[ 🔍 rahka                                (x) ]
[me] MY FOODS
Oma proteiinirahka                          ☆
[me] 72 kcal · 12.0 g protein
     per 100 g

OTHER MATCHES
Rahka vanilja, Arla                         ☆
[scan] 98 kcal · 10.0 g protein
       per 100 g
─────────────────────────────────────────────
Rahka, maitorahka, maustamaton              ★
Quark, plain
[db] 67 kcal · 11.6 g protein
     per 100 g
─────────────────────────────────────────────
…
```

**3. Searching, few full matches, near matches folded in** ("banaani kuivattu 120")

```
[me] MY FOODS
No food matches.

OTHER MATCHES
Banaani, kuivattu                           ☆   holds every word
Banana, dried
[db] 340 kcal · 3.9 g protein
     per 100 g
─────────────────────────────────────────────
Banaani, kuori poistettu                    ☆   all words but one
Banana, peeled
[db] 99 kcal · 1.2 g protein
     per 100 g
─────────────────────────────────────────────
…
```

The notes on the right are for this doc only. On screen the two kinds of row look the same.

**4. Searching, nothing at all** ("mummon pulla")

```
[me] MY FOODS
No food matches.

OTHER MATCHES
No food matches.

                                                32 px
               Clear search                     centred
```

**5. A catalogue food opened** (Fineli olive oil, sheet over the tab)

```
            ───── (handle)
‹ Back   Oliiviöljy                         ★
─────────────────────────────────────────────
Oliiviöljy
Olive oil
[db] From Fineli · About the data
─────────────────────────────────────────────
[            Copy as my food               ]
PER 100 G
● Energy                              884 kcal
● Protein                               0.0 g
● Carbohydrates                         0.0 g
● Fat                                 100.0 g
PORTIONS
Tablespoon                              13.0 g
Teaspoon                                 4.0 g
[          Add a portion                   ]
```

The dots are the macro hues, as in the log sheet today. No log block, no footer.

**6. A row in the log sheet's food search** (unchanged but for the mark)

```
Pasta, spagetti, kuiva                      ☆
Pasta, spaghetti, dry
[db] 356 kcal · 12.5 g protein
     per 100 g
```

The log sheet's star stays the static mark it is today. Only the glyph is new. At 390 and wider the figures line keeps "per 100 g" on its own line.

**At 320 px**: food figures lines take two lines with or without the mark, as today. **Clear search** stays one line. The view sheet's **Copy as my food with the barcode** takes two rows, as today's label does. The row star's 44 px target sits in the row's end, nothing narrower.

**From `md`**: one 40 rem column, as the page is today. The view sheet is the centred `md:max-w-lg` dialog. The chips wrap. Food rows keep "per 100 g" on the figures line.

### f.9 Between-state properties to measure in a browser

The ui-validator measures each on a production build at 320 by 568, 375 by 667, 390 by 844 and 1280 by 800, in both themes. Each property holds **between** the states, to the pixel.

1. **A star pressed**, on a recipe row, a meal row, a food row in My foods, in Recently scanned and in a search: every row's top and height, the list's order and the rows it holds, the star glyph's box, and the row's name and figures lines are the same before, during and after, also with Favourites on and the star pressed off, also on a failure that puts it back. A second press flips it back.
2. **A row with and without its star control**: the text box of the name and of the figures line has the same width to the pixel (compare with the commit before S3a for recipe rows, S3b for food rows, S5 for meal rows). jsdom checks only that the reserve is present, by whole class tokens. The pixels are this check's.
3. **A search typed and cleared**: the segments, **New food**, the search field and the chip row hold their boxes. The first section heading of the results starts where My foods starts at rest. Clearing returns My foods to the same pixel and Recently scanned to its place. While the next answer loads, nothing above the first changed row moves.
4. **Rest lists loading**: no row of My foods or Recently scanned is painted until both have answered. Measured with Recently scanned answering 500 ms before My foods and the reverse.
5. **The view sheet**: its top edge and its header hold from the first frame through the detail landing, on a phone. **Copy as my food** sits at the same place before the detail lands (absent) and after (present) without moving **Per 100 g**, as the log sheet already guarantees for its view.
6. **The list under a view sheet**: after **Copy as my food** is saved, the search's rows stay mounted under the sheet while it reads again (measured with the read slowed to 2 s, closing before it lands and after). Closing the sheet moves no row between the close and the next paint, and focus is on the row that opened the view.
7. **Close paths**: after each path in the f.2 close table, no sheet is open and focus is on the named element.
8. **A filter applied** (S6b): the chip row and **Filter** hold their boxes, with a count of one and of two digits, on Recipes and Meals. On phones (below `md`) the list's first line starts at the same y on Recipes, Meals and Foods. From `md` the chip row wraps, as f.8 and the page doc accept, so the list's top follows the lines it takes.
9. **Segments switched**: the search row's box and the chip row (from S6b) hold across the three segments, also while loading. On phones the list's top holds too, and nothing moves when the tags or sources load. From `md` the chip row wraps to the lines the tags or sources take once they are read, so the list's top moves by those lines and differs between segments. On desktop, switching segments with the keyboard leaves focus on the segment control.
10. **Marks** (S4): in Log food's search, Recent, Favourites and My foods, and in the picker, every food row's line starts at one x. Rows at 390 keep their height of today. At 375 and 320, measured in Log food's Recent (last-amount lines, with a long portion name) as well as in search ("per 100 g"), rows grow by one line only where Q3 says, and the ui-validator lists every row that wraps in its report. The Day tab and "From your library" are pixel-identical to the commit before S4.
11. **The empty state**: **Clear search** or **Clear search and filters** sits centred at the same distance under the last line on all three segments.

## g) Constraints and decisions

- **One food finder.** The Library hosts `useFoodFinder`, the log sheet's and the picker's search. One search service (`searchFoods`) answers all three. The split is a parameter of that service, not a second query.
- **The view reuses the log sheet's parts** (`FoodDetailHeader`, `FoodDetailBody`, `CopyToOwnButton`, `PortionSheet`, `OwnFoodSheet`, `useOwnFoodDelete`, `useFavourite`), not a second implementation.
- **Two own-food sheet mounts, one behaviour.** The page-level mount belongs to the finder (New food, a miss, the barcode block). The view's mount sits in the view's `stacked` slot, because Base UI nests a sheet only through its parent's `stacked` slot. Two places in the tree are forced either way. Two designs work:
  - **Shared handlers (chosen).** Each mount has its own open state. They share every handler through `finder.ownSheetHandlers` and differ only in where they sit.
  - **One sheet state, its place picked when it opens.** The finder keeps its one `useSheetTarget`, the opener says "page" or "view", and the sheet never moves while it is open, since the view and its children close together. This works too, and would make `finder.stackedOpen` also cover the view's sheet.
  - Shared handlers were chosen because the view then owns every child it stacks (the own-food sheet, `PortionSheet`, the delete `ConfirmDialog`) in one state, so each close path in f.2 is one update inside the view. With the finder's state, the own-food sheet alone would belong to the finder while its siblings belong to the view, and each close path would update both owners. Nothing in the Library reads `finder.stackedOpen` expecting it to cover the view's sheet: it feeds only the finder's `canOpenFood`, and `canPick: !view.isOpen` already stops a barcode answer opening over the view. The single-state design is not simpler, so it is not switched to.
- **Additive API.** Every new parameter is optional and every new field is optional or defaulted. An installed old web keeps working against the new server.
- **New record actions need no web guard first.** The web reads Activity without a run-time parse and words an unknown action as "Made a change" (c.3). The migration ships with the tool in S5.
- **No colour carries a source.** Marks are muted-ink shapes with a spoken word. The macro hues stay the macros'.
- **The macro hue allowlist test** is untouched: no new file uses a macro hue.
- **`WRITE_RULES` is at its cap** (d.5). No slice here adds to it.

### Rejected alternatives

| Alternative                                                                                    | Why it was rejected                                                                                                                                                  |
| ---------------------------------------------------------------------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| A third "Close matches" section in the Library, and the near list renamed in Log food          | He spelled out two sections. A third heading and a rename in two other hosts for a list he did not mention.                                                          |
| The near list left out of the Library search                                                   | Then **Clear search** shows while foods holding all words but one exist, and the Library finds less than Log food for the same words.                                |
| The near rule counted on the catalogue list alone                                              | Then the near list appears in the Library for words where Log food shows none.                                                                                       |
| A 44 px star button beside the row's main control (flex sibling)                               | It narrows every row's text by 24 to 28 px, so names and figures wrap at widths where they fit today. The overlay keeps every width.                                 |
| The star only inside the opened item (view, recipe page, meal sheet)                           | The recipe page already has it, and he still cannot manage favourites "in the Library". A list of stars is the thing he asked for.                                   |
| My foods under a search filtered on the device, Other matches from the server                  | Two match rules in one list pair: the server finds "naudan" from "nauta" and English names, the device does not. An own food could fall out of both lists.           |
| Splitting `foods` by `isOwn` on the device from today's answer                                 | The answer stops at 30 by rank, so an own food with a weaker match can fall past the cut while 30 Fineli foods fill it.                                              |
| Putting a new own food into every cached split search on the device                            | The device would decide which searches it matches and where it ranks: the two-match-rules problem again. Only the exact-name search is written. The rest read again. |
| Holding unstarred rows by id, or stopping `putFavourite` removing them while a list is mounted | Ids have nothing to draw once the favourites cache drops the row. A mount flag on a cache write changes the log sheet's Favourites list too (f.4).                   |
| A food page route, `/foods/[id]`, like a recipe's                                              | The carried barcode would have to ride in the address, which a reload sends to the web server's logs. The barcode lookup keeps codes out of addresses on purpose.    |
| The view opens as a hand-off: close the view, open the page-level own-food sheet               | Two animations for one action, and Back from the form no longer returns to the food.                                                                                 |
| A new `user_scans` table for Recently scanned                                                  | `food_lookups` already holds the user, the product and the time of the latest lookup.                                                                                |
| Recently scanned in the log sheet too                                                          | Not asked. The log sheet's Recent already lists what was eaten.                                                                                                      |
| Meal favourites as a Library-only tag that changes nothing else                                | A favourite that sorts nothing where meals are logged would be a second meaning of "favourite". Recipes set the precedent: first in the log sheet's list.            |
| Meal favourites in two slices, the record actions first                                        | The web needs no guard first (c.3). One slice saves a review cycle and a deploy wait.                                                                                |
| Filtering a food search's 30 results on the device                                             | It would narrow the first 30 by rank, not the catalogue, and say "No food matches." while matches exist.                                                             |
| One shared chip row whose source chips combine with "all of", as tags do                       | A meal has one source, so two sources chosen would always show nothing.                                                                                              |
| Bounds per 100 g and a sort on Foods now                                                       | He would not use filters yet. Bounds are the costliest part. A sort at rest does nothing while searching, a control that lies. Bounds wait for Q5.                   |
| Source marks on Day tab entries and "From your library" too                                    | Not asked ("when searching"), and it reopens a wrap the earlier kind-marks choice in `TODO.md` declined.                                                             |
| A `marks` prop on `KindLine` that hides source glyphs per host                                 | A second rule for one mark. Marks follow the row component instead: `FoodRow` draws them, entry and suggestion rows do not.                                          |

### Non-questions

- The search order is the log sheet's, measured and documented in `features/foods.md`. The Library does not reorder it. Settled by the food search ranking design.
- Shared foods stay read-only. A change goes through a copy. Settled by FR-FOOD-05.
- An Open Food Facts product stays one shared row, visible per user through `food_lookups`. Settled by the barcode design.
- The tool names `set_favourite` and `look_up_barcode` stay, whatever the screen calls things. Tools are not renamed for copy.
- Kind marks are shapes in muted ink, never colour. Settled by the kind marks design.
- Overlays come from the Base UI wrappers in `components/ui/`. Settled by NFR-UX-05.
- The Library search has two sections (0.4). Settled by the orchestrator.

### Left out on purpose

- **Logging from a food opened in the Library.** The Library keeps things and Log food logs them.
- **Source marks on Day tab entries and "From your library".** Entries and suggestions keep their kind marks as they are: a recipe, a meal, an own food and an estimate have a glyph, a catalogue food has none and keeps no room for one.
- **A star on Log food's rows.** He called it possibly useful. Its food view has the star, and the open `TODO.md` item about a star on a food entry stands.
- **Bounds per 100 g on Foods**, until Q5 is answered.
- Recently scanned in the log sheet.
- Paging past 200 own foods, still in `TODO.md`.
- A tie of a barcode to a shared food (case 3 of the barcode-after-a-miss design), still Artur's.

## h) Open questions and risks

Each question stands alone, with options and a recommendation. Work starts on the assumption.

1. **Q1. Should saved meals have favourites?** Today foods and recipes can be favourites and saved meals cannot. Options: (a) add them: a star on each meal in the Library and in a meal's view in Log food, a Favourites chip on the Meals tab, favourite meals listed first in Log food's My meals as favourite recipes already are in Recipes, and the tool for your assistant. (b) Leave meals without favourites: the Meals tab gets source chips only, and its chip row hides when you have fewer than two sources. Recommendation: (a), because you asked for favourites on any of the tabs, and it keeps the three tabs one shape.
   > **Assumption:** (a), built as slice S5, beside the Foods tab, after the recipe stars. One-line flip: skip S5.
2. **Q2. Where should Recently scanned sit on the Foods tab?** You asked for it right under My foods. My foods has no limit, so with 20 of your own foods the five scanned products start about 1,500 pixels down the page, and with 100 about 7,500, a long scroll for something meant to be at hand. Options: (a) under My foods, as you asked. (b) Above My foods, so the five are always on the first screen. (c) Under My foods, with My foods showing its first 8 and a **Show all** button under them, so Recently scanned is near the top until you ask for the whole list. Recommendation: (a) as asked, since it is your layout. Switch to (c) if you find yourself scrolling for it: it keeps your order and costs a button.
   > **Assumption:** (a). Flip to (b): swap two sections. Flip to (c): a cap and a button in `LibraryFoods.tsx`.
3. **Q3. Food rows on narrow phones.** Every food row in search, in Log food's lists and in the Library gets a small glyph for its source, which takes 22 pixels of the line under the name. On a 375-pixel phone (iPhone SE, 12 mini, 13 mini) that pushes "per 100 g" onto a second line on every food row, as your own foods already do there. In Log food's Recent, a food's line says what you had last time, such as "Last 2 × Medium piece · 110 g", and with the glyph some of those lines wrap too at 375, and more at 320. From 390 pixels (iPhone 12 and later, but the minis) nothing wraps, so if your iPhone is one of those this question does not touch you. Options: (a) keep the wraps. (b) Drop "per 100 g" on rows where it does not fit. The last-amount lines in Recent still wrap, since the amount cannot be dropped. Recommendation: (a), since the words say what the figures are for.
   > **Assumption:** (a).
4. **Q4. What should tapping one of your own foods in the Library open?** Today it opens "Edit food" directly. Options: (a) the same food view every food opens: its figures, portions, star, and **Edit food** and **Delete food**, one tap more to edit. (b) **Edit food**, as today, while catalogue foods open the view. Recommendation: (a), so every row on the tab behaves alike and portions can be managed from the Library.
   > **Assumption:** (a). One-line flip: own food rows open the edit sheet.
5. **Q5. Should the Foods tab filter by figures per 100 g?** The Foods tab gets a **Favourites** chip: at rest it shows every favourite food, and while searching it keeps both sections to favourites. Recipes also has a Filter button for bounds, such as protein at least 20 g. Options: (a) Favourites only on Foods, for now. (b) Favourites and bounds per 100 g on protein and calories, with a Filter button beside the Foods search as on Recipes. Recommendation: (a), because you said you would not use filters yet, and bounds are the largest part of the filter work. They can be added later without redoing anything.
   > **Assumption:** (a). Flip: one slice, "Bounds later" in section d.4.

**Risks:**

> **Risk:** the app-rules caps (d.5). `WRITE_RULES` has 2 characters to spare once Fill days lands, and this design adds none. `APP_RULES` ends near 11,820 of 12,000 with both unmerged lines and the two sentences here. Each slice's engineer measures again at its own base.

> **Risk:** migrations 0013 to 0016 and the `assistant_changes_action` CHECK are held by `feat/grocery-list-changes` and `feat/gap-fill-screen` (c.4). The later lander regenerates. The reviewer checks the generated CHECK names every action.

> **Risk:** shared files. `apps/web/messages/en.json`, `apps/backend/src/mcp/appRules.ts`, `docs/features.md`, `docs/design/link-map.md`, `docs/app/shell.md` and `TODO.md` are edited by the grocery list and Fill days branches too, and by the slices here that run at once (j). Every edit here is additive except the renamed copy button strings and the `APP_RULES_SOURCES` hashes, which are recomputed after rebasing. Rebase, never a cross-file refactor.

> **Risk:** `RecipesTab.tsx` grows. S2 puts the Foods segment's logic in `LibraryFoods.tsx` and a `useLibraryFoods` hook, so the page file stays under the lint's 500 lines. S6b moves the filter parts out to `components/library/`.

> **Risk:** the overlay star relies on the `<li>` being `relative isolate` (`listRow`) and on the main control reserving the slot. A row that drops the reserve gets text under the star. `RowStar`'s test renders each row that has the control by then (recipe rows in S3a, food rows in S3b, meal rows in S5) and asserts the reserve class is present, matching whole class tokens.

> **Risk:** the split search runs two ranked queries, plus near, where today runs one. Each is the measured query with one more predicate. `foodSearch.db.test.ts` gains an `EXPLAIN` check that both still use `foods_search_all_trgm` for a word of three characters.

> **Risk:** the rows under the view sheet after a save. Revision 1 relied on a reset search keeping its last answer, which is wrong: `resetQueries` empties the query's own data, and `keepPreviousData` reads its placeholder from that same query, so the rows unmount and the opener row is gone (b.1). The split searches are therefore invalidated, not reset (e.1). S2 pins it with a test: with a split search on screen under an open `FoodViewSheet`, save a copy, and assert the opener row is the same element throughout, the search refetches, and after the view closes `document.activeElement` is that row. Run it with the reset in place to see it fail.

> **Risk:** the view sheet on a real iPhone: keyboard and sheet stacking were measured only in Chromium for the log sheet. The ui-validator plans the iPhone check over the local HTTPS runbook, and any gap goes in `TODO.md`.

**Dependencies:** none on other teams. S2 needs S1 deployed and S4 merged. S3b needs S2 merged. S5 needs S3a and S1 merged. S6a needs S5 merged. S6b needs S6a deployed and S3b merged.

## i) Docs

| Slice | Feature docs                                                                                                                                                                                                | Page docs                                                                                                                                                                                                                                                              | Catalog (`docs/features.md`)                                | Link map                                                                                                                                                             |
| ----- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ----------------------------------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| S1    | `foods.md`: the split search, Recently scanned (new `### Recently scanned`), API rows. `connected-ai.md`: tools.                                                                                            | none                                                                                                                                                                                                                                                                   | none (nothing on screen yet)                                | row "recently scanned products, list_scanned_foods" to `features/foods.md#recently-scanned`                                                                          |
| S2    | `foods.md`: copy wording, "Where it appears" for the Library                                                                                                                                                | `recipes.md`: Foods rewritten, a new `### A food from the Library` for the view sheet, and line 74, the ingredient picker's "Copy to my foods". `log-sheet.md`: the copy wording. The rename reaches three hosts: the log sheet, the ingredient picker and the Library | Foods line: browsed and copied in the Library. Library line | rows "browsing the catalogue in the Library" and "the Library's food view" to the two new headings. "Copy as my food" replaces "Copy to my foods" in the copying row |
| S3a   | `recipes.md`: favourites marked from the Library's rows                                                                                                                                                     | `recipes.md`: the star on recipe rows, held rows. `shell.md` `### Rows`: the overlay control                                                                                                                                                                           | Library line                                                | row "the star on a row" to `app/shell.md#rows`                                                                                                                       |
| S3b   | `foods.md`: favourites marked from the Library's rows                                                                                                                                                       | `recipes.md`: the star on food rows                                                                                                                                                                                                                                    | Library line                                                | none                                                                                                                                                                 |
| S4    | none                                                                                                                                                                                                        | `shell.md` `### What kind a row is`: the two new marks on food rows only, entries unchanged. `log-sheet.md`, `recipes.md` row lines and measurements. `day.md` unchanged                                                                                               | none                                                        | none (home stays `app/shell.md#what-kind-a-row-is`)                                                                                                                  |
| S5    | `saved-meals.md`: new `### Favourite meals`, API, data. `quick-logging.md`: line 45, the order of the log sheet's lists, favourite meals first in My meals. `connected-ai.md`: the tool and the two actions | `recipes.md` (Meals rows), `log-sheet.md` (My meals order, the meal view's star), `settings.md` (Activity lines)                                                                                                                                                       | Saved meals line                                            | row "favourite meals" to `features/saved-meals.md#favourite-meals`                                                                                                   |
| S6a   | `saved-meals.md`, `foods.md`, `recipes.md`: the filters, API. `connected-ai.md`: tool inputs                                                                                                                | none                                                                                                                                                                                                                                                                   | none                                                        | none                                                                                                                                                                 |
| S6b   | none                                                                                                                                                                                                        | `recipes.md`: the filter sheet per segment (heading stays `### The filter sheet`), the one empty state                                                                                                                                                                 | Library line, Saved meals line, Foods line                  | none                                                                                                                                                                 |

- The Library keeps one page doc. Its segments are parts of one page, and the food view sheet is the Library's, so it lives under the Foods section there and links `log-sheet.md#a-food` for what both views share. No new page doc for Meals or Foods.
- `TODO.md`: S2 updates "Sentences still say 'saved meal' and 'your foods'" (its list names "Copy to my foods"). S4 rewrites "The kind marks on rows": its question 1 now covers every food row at 375 (and is Q3 of this design), its question 2 stays answered as it is for entries and suggestions, and holds no more for food rows, which all carry a mark. Every slice deletes what it lands.
- READMEs: `apps/web/README.md` source tree (new files, the `CopyToOwnButton` line) in S2, and line 366 in S4: "A kind with no glyph, a catalogue food, draws no slot" becomes true of entries and suggestions only, since every food row now has a glyph. `apps/backend/README.md` route list in S1, S5 and S6a.
- Each slice re-stamps the app rules for every feature doc it changes (d.5).

## j) Implementation plan

Eight slices. Each is one branch cut from `origin/master` when it starts, one PR, mergeable alone. In order of value:

| Slice | Branch                         | Engineer | Needs first              | What it delivers                                                                                                                                                 |
| ----- | ------------------------------ | -------- | ------------------------ | ---------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| S1    | `feat/library-food-search-api` | backend  | none                     | `own` on the search, `GET /foods/scanned`, `list_scanned_foods`, `own` on `search_foods`, app rules section 5                                                    |
| S2    | `feat/library-foods-tab`       | frontend | S1 deployed, S4 merged   | The Foods tab: rest lists, the split search with barcodes, the food view sheet, Copy as my food and the rename, the Foods segment glyph, the cache writes of e.2 |
| S3a   | `feat/library-row-stars`       | frontend | none                     | The star control, `useHeldMembership`, `heldRows.ts`, the star on recipe rows with held rows                                                                     |
| S3b   | `feat/library-food-stars`      | frontend | S2 merged                | The star on the Foods tab's rows, `useHeldList` on `keepShownRows`                                                                                               |
| S4    | `feat/food-source-marks`       | frontend | none                     | Marks for Fineli and Open Food Facts on every `FoodRow`                                                                                                          |
| S5    | `feat/saved-meal-favourites`   | both     | S3a and S1 merged        | Meal favourites: column and CHECK in one migration, routes, service, tool, Activity lines, rows, the meal view's star, My meals order                            |
| S6a   | `feat/library-filters-api`     | backend  | S5 merged                | The meal filter on route, service and tool. `favourites` on the food search and `search_foods`                                                                   |
| S6b   | `feat/library-filters`         | frontend | S6a deployed, S3b merged | One chip row, Filter and sheet on Recipes and Meals, the Favourites chip on Foods, the one empty state                                                           |

### What runs at once

Three waves. Within a wave the slices are on separate branches and own disjoint files, but for the append-only shared files below.

| Wave | Slices at once                                     | Starts when                                                      | Merges                  |
| ---- | -------------------------------------------------- | ---------------------------------------------------------------- | ----------------------- |
| 1    | S1 (backend), S4 (frontend), S3a (frontend)        | now                                                              | all three, in any order |
| 2    | S2 (frontend), S5 (both)                           | S2: S1 deployed and S4 merged. S5: S3a and S1 merged             | both                    |
| 3    | S3b (frontend), S6a (backend), then S6b (frontend) | S3b: S2 merged. S6a: S5 merged. S6b: S6a deployed and S3b merged | each                    |

**Append-only shared files**, by wave. The second slice of a wave to merge rebases and keeps both. No other file has two owners in a wave.

- Wave 1: `apps/web/messages/en.json` (S3a `items.favouriteOf`, S4 `items.kind.*`), `docs/app/shell.md` (S3a `### Rows`, S4 `### What kind a row is`), `docs/app/recipes.md` (S3a the recipe rows paragraph, S4 row measurements), `docs/design/link-map.md`, `docs/features.md`, `TODO.md`.
- Wave 2: `en.json` (S2 `foods.detail.*`, `recipes.foods.*`, `recipes.search.foods`. S5 `settings.activity.*` and the meal star's name), `lib/invalidation.ts` (S2 changes `afterBarcodeFound` and `afterOwnFoodSaved`. S5 adds one new function, `afterMealFavourite`, and touches nothing else), `docs/app/log-sheet.md` (S2 the copy wording, S5 the My meals order), `docs/app/recipes.md` (S2 the Foods section, S5 the Meals rows), `link-map.md`, `features.md`, `TODO.md`.
- Wave 3: S3b is web only and S6a is backend only, so they share only `docs/features/foods.md` (S3b favourites from rows, S6a the filter API, different sections) and the catalog.

### Files each slice owns

Wave 1:

- **S1**: `packages/types/src/query.ts` (new), `packages/types/src/foods.ts`, `packages/types/src/recipes.ts` (imports `queryFlag`), `apps/backend/src/services/foodSearch.ts`, `services/reads/foods.ts`, `routes/foods.ts`, `mcp/tools/foods.ts`, `mcp/tools/index.ts`, `mcp/appRules.ts`, their tests, `docs/features/foods.md`, `docs/features/connected-ai.md`, `apps/backend/README.md`.
- **S4**: `apps/web/src/components/Icon.tsx` (`kindFineliFood`, `kindOffFood`), `components/items/KindMark.tsx`, `lib/itemKind.ts`, `components/foods/FoodRow.tsx` (`sourceKind` only), their tests (`KindMark`, `itemKind`, `FoodRow`, every test that asserts a catalogue food row has no slot), `apps/web/README.md` line 366, `docs/app/log-sheet.md` (row lines).
- **S3a**: `apps/web/src/components/items/RowStar.tsx` (new), `components/items/useHeldMembership.ts` (new), `lib/heldRows.ts` (new), `components/recipes/RecipeRow.tsx`, `components/recipes/RecipeList.tsx`, their tests, `docs/features/recipes.md` (favourites from rows).

Later waves:

- **S2**: `components/foods/FinderResults.tsx` (new), `useFoodFinder.tsx`, `FoodViewSheet.tsx` (new), `CopyToOwnButton.tsx` (comment), `components/recipes/LibraryFoods.tsx` (new), `useLibraryFoods.ts` (new), `OwnFoodsSection.tsx` (removed), `RecipesTab.tsx`, `components/library/ListEmpty.tsx` (new), `components/log/heldList.tsx` (`useEveryListAnswered` takes its queries), `Icon.tsx` (`foods`), `lib/api/foods.ts`, `lib/queryKeys.ts`, `lib/queryOptions.ts`, `lib/foodCache.ts`, their tests, `docs/features/foods.md`, `apps/web/README.md` source tree.
- **S5**: backend: `apps/backend/src/db/schema/savedMeals.ts`, the generated migration and journal, `packages/types/src/savedMeals.ts`, `assistantChanges.ts`, `services/reads/savedMeals.ts`, `services/writes/savedMeals.ts`, `writes/recorded/savedMeals.ts`, `routes/savedMeals.ts`, `mcp/tools/writes/meals.ts`, `mcp/appRules.ts`. Web: `components/log/SavedMealRow.tsx`, `components/recipes/SavedMealsSection.tsx`, `components/log/SavedMealList.tsx`, `MealView.tsx`, `lib/mealCache.ts`, `useMealFavourite.ts` (new, next to `useMealActions.ts`), `settings/_components/changeText.ts`, `changeTextCoverage.test.ts`. Docs: `saved-meals.md`, `quick-logging.md`, `connected-ai.md`, `settings.md`.
- **S3b**: `components/foods/FoodRow.tsx` (`star` prop), `components/recipes/LibraryFoods.tsx`, `components/log/heldList.tsx` (`useHeldList` calls `keepShownRows`), their tests.
- **S6a**: `packages/types/src/listFilter.ts` (new), `recipeFilter.ts`, `savedMeals.ts`, `foods.ts`, `services/foodFilter.ts` (new), `foodSearch.ts`, `reads/foods.ts`, `reads/savedMeals.ts`, `routes/foods.ts`, `routes/savedMeals.ts`, `mcp/tools/foods.ts`, `mcp/tools/meals.ts`, tests, feature docs. `appRules.ts` only for the re-stamp hashes.
- **S6b**: `components/library/ListChips.tsx`, `FilterButton.tsx`, `FilterSheet.tsx`, `listFilterDraft.ts` (from the recipe files, which are removed), `ListEmpty.tsx` (adopted), `RecipeList.tsx`, `SavedMealsSection.tsx`, `LibraryFoods.tsx`, `RecipesTab.tsx`, `lib/queryOptions.ts` (`favourites` in the split search key), tests, `recipes.md`.

### S1 `feat/library-food-search-api` (backend)

- Tests: `foodSearchLists.db.test.ts` (with `own`: own foods only in `own`, in the search's order, an own food never in `foods` or `near`. The near list read when own and catalogue together hold fewer than 8 and never when they hold 8 or more, with a case of 3 own and 6 catalogue that reads none, as Log food reads none. Today's answer byte for byte without `own`), `foodsScanned.db.test.ts` (newest first by `looked_up_at`, a second lookup moves a product to the top, retired left out, a food not `visibleTo` the user left out, another user's lookups never listed, a lookup that found an own food adds nothing, limit 1, 5, 20, and 21 refused), route tests for `own=true|false|x` and `/foods/scanned` before `/:id`, MCP tool tests (`list_scanned_foods` answers the route's fields, `search_foods` with `own`), `appRules.test.ts` re-stamp.
- Owner tries once live: nothing on screen. His assistant can be asked "what did I scan lately?".

### S4 `feat/food-source-marks` (frontend)

- Tests: `itemKind` (`sourceKind` by source. `entryKind` and `suggestionKind` unchanged for a Fineli and an Open Food Facts food), `KindMark`, `FoodRow` (each source draws its glyph and word), a Day tab entry and a suggestion of a Fineli food draw no slot, as today.
- Owner tries once live: Log food, search "maito": Fineli foods carry the database mark, scanned products the barcode mark, your own the person. Recent, Favourites and My foods in Log food carry them too. The Day tab looks as before.

### S2 `feat/library-foods-tab` (frontend)

- Tests: `LibraryFoods.test.tsx` (each row of the f.1 state table, rendered from a fake search answer, including the negative assertions: no Recently scanned heading while searching, no third heading, no "No exact match" line, no **Clear search** while any list has a row, no "Add “…” as your own food" anywhere on the tab. The near foods render after the full ones inside Other matches. The rest lists paint no row until both answered, run against a build without the wait to see it fail. New food saved: focus on its row), `FoodViewSheet.test.tsx` (opens on the summary, Copy as my food opens the form filled in, the saved copy shows in the view and in My foods, the barcode block holds the food as found after a copy with the barcode, each close path of f.2 with its focus, gone closes with the toast, offline star line, the star flips the Recently scanned row), `useFoodFinder` tests for both layouts and for `autoFocus: false`, every existing test that names "Copy to my foods" moved to the new words, `foodCache` tests (the scanned prefix, the split answer's `own`, `putNewFoodInSearches` on the split key), the invalidation test of section h (rows and the opener stay under the view sheet after a save, failing with the reset in place).
- Owner tries once live: Library, Foods. See My foods and Recently scanned. Search "rahka": your foods first, then the rest, where scanned products come ahead of Fineli foods among foods that match as well. Search nonsense: both sections say "No food matches." and **Clear search** sits centred. Open a Fineli food, press **Copy as my food**, save, and find the copy in My foods. Scan a product from the Foods tab.

#### As built, S2

- **Where the parts landed.** `useLibraryFoods.tsx` mounts the food view sheet, and `LibraryFoods.tsx` holds only the body: the rest lists and the finder's results. The file table's "the view sheet" on the `LibraryFoods.tsx` row means the hook. The rest lists and the split search draw their sections through one `FoodListSection` in `components/foods/`, which takes a `rowExtras` function from the host, so S3b passes the Library's star through `finder.results({ rowExtras })` and the rest lists, and the log sheet's and the picker's layout never sees it. `ListEmpty` sits in `components/ui/`, so the shared foods folder does not depend on a Library folder.
- **A new food's row takes focus once, when it is drawn.** `useLibraryFoods` watches the page for the row with a `MutationObserver` and a fixed 3 s deadline, and the person's next `pointerdown` or `keydown` ends the wait. Keying the wait on the own foods data alone would miss the row while the rest lists hold it for Recently scanned.
- **Copy as my food before the detail lands.** f.9 point 5 says the button is absent until the detail lands. It is present from the first frame and waits: `CopyToOwnButton` sets `aria-disabled` and its press opens nothing until `detail` is there and `isCopyable(detail)` holds, and the form then opens on `copyStartOf(detail, …)`, so its name, figures, barcode and portions are always the detail's. The row's summary carries no barcode and no portions, and no path opens the form on it. This is the log sheet's behaviour on master, shared through `FoodDetailBody`, and the picker's. It keeps the f.9 property itself: nothing moves, **Per 100 g** included, because the button holds its place throughout. It goes only when the detail cannot be read (`detailUnavailable`), and comes back when a read succeeds. Read point 5 as "present and waiting before the detail lands, live after". Pinned by `FoodViewSheet.test.tsx` ("takes no press before the food's detail lands") and `copyToOwn.test.tsx`.

### S3a `feat/library-row-stars` (frontend)

- Tests: `RowStar.test.tsx` (name, `aria-pressed`, held, wash on its shape, the reserve class present on the recipe row by whole class tokens), `keepShownRows` unit tests, `useHeldMembership` tests (a pressed row held with its record, an unpressed row that leaves goes, a new row joins at the end, `forget`, key change releases), the f.4 test marked S3a.
- Owner tries once live: Library, Recipes. Star and unstar recipes straight from the list, without opening them. Turn on Favourites and unstar one: it stays, its star empty, until you change the search or the chips, or leave the tab.

#### As built, S3a

- The star's name is the catalog key `rowStar.name` ("Favourite, {name}"), in its own namespace, not `items.favouriteOf` as the copy table and the docs table above say.
- The link-map row "the star on a row" points at `app/shell.md#the-row-primitives`, not `app/shell.md#rows`. `RowStar` and `useHeldMembership` are documented in that section.
- The star's class recipes live in `components/ui/styles/rows.ts`: `rowStarControl`, and `rowStarPlaceCentred24` for a row whose star slot is 24px wide and centred. A row with another slot adds its `rowStarPlace*` beside it.
- A recipe's favourite writes go through `useRecipeFavourite` (components/recipes): marks under one mutation key, counted with `isMutating` as the food favourite counts its marks. Marks of one recipe run one after another. The lists are read only once the last mark out, of any recipe, has settled. A failure puts back the server's last confirmed mark only when no later press of that recipe is out. A press sends the opposite of what the pressed star shows, or of the last press of that recipe still out, so two fast presses send on, then off. It reads no other cache, because the page and the list can hold reads of different ages. A 404 `recipe_not_found` drops the recipe from the caches, and the list lets its held row go (`forget`). Any other failure records the row as the rollback left it, so a row held with Favourites on stays in place with its star back.
- S3b's food rows and S5's saved-meal rows reuse `RowStar`, `useHeldMembership` and `rowStar.name`.

### S3b `feat/library-food-stars` (frontend)

- Tests: `RowStar` on the food row (the reserve class present), `LibraryFoods.test.tsx` (the f.4 test marked S3b, a star on a row in My foods, Recently scanned and both search sections), `useHeldList`'s existing tests unchanged after it calls `keepShownRows`.
- Owner tries once live: Library, Foods. Star and unstar foods in My foods, in Recently scanned and in a search, without opening them. The star you press changes, and no row moves.

#### As built, S3b

- **One favourite hook.** `useFavouriteMarks(kind)` in `components/items/useFavouriteMarks.ts` holds the ledger (`turn`, `done`, `marksOut`, the runs per item, the touched ids) for every kind. A kind is a module constant `FavouriteKind<T, K>`: `key`, `favouriteOf`, `send`, `put` (cancel reads, then the cache flip), `keep` (what a run keeps from before its first mark, the food's place in the favourites), `putBack`, `goneCode`, `gone`, `afterLast(client, ids)`. `useRecipeFavourite` and `useFoodFavourite` are a kind each and a one-line hook. `useFavourite.ts` is gone. `afterFavourite` now takes the marked ids, so the foods read again once the last mark of any food has settled. `FavouriteAnswer` gained `error`, the raw failure, for a view that words it its own way. `toastFailure` moved with the hook and `useRecipeFavourite` re-exports it and the two types. For S5: a meal kind is `{ key: "mealFavourite", favouriteOf: (m) => m.favourite === true, send: setSavedMealFavourite, put, putBack, goneCode: "saved_meal_not_found", gone: afterSavedMealGone, afterLast: afterMealFavourite }`, and nothing in the hook changes.
- **The press checks moved with it.** The hook sends nothing while `useToday().holding` and nothing while known offline, for foods too. So a food view's star now dims while writes wait (`favouriteHeld` on `FoodDetailHeader`, as the recipe page's star), and a press known offline sends nothing and says "You are offline. Changes need a connection." (`common.offline`) on the view's line, which is what f.2 asks for in its first sentence. `FoodViewSheet.test.tsx`'s offline test says so now. A failure that reaches the server still reads by its code (`errors.forError`), as before.
- **`useFoodViewState(id, { active, onGone })`** in `components/foods/` gives both views the detail, `favouriteOf(food)`, `toggleFavourite(food)`, `favouriteHeld`, `favouriteError` and the gone effect. A press shows its mark at once until its answer lands, and an earlier press's answer never overwrites a later one.
- **Rows.** `FoodRow` takes `star` and draws `RowStar` with `rowStarPlaceTop20` (new in `styles/rows.ts`: the glyph 14 px under the row's top and 10 px before its content edge). The slot stays, `invisible` and empty, with `data-star-slot`. Stars come from the host through `useRowStars(press)` in `components/items/useRowStars.ts`: the press with its toast, `held`, and a forget channel. `FoodListSection` takes `stars` and `hold`, and draws its rows through `useHeldStars`, which is `useHeldMembership` plus the press record (`recordStarPress`, which `RecipeList` now uses too). `rowExtras` stays for any other per-row addition. Only the search sections hold (`hold` is the answered text). The rest lists follow their data: a star never reorders them, and a hold would put a new own food at the list's end instead of its place by name. `useLibraryFoods` calls `stars.forget(id)` on the delete and gone paths.
- **The focus wait** ends on `pointerdown`, `keydown`, `click` and `focusin`. The focus the wait gives the row ends it too, which is where it ends anyway, so no guard is needed. A missing page element calls `done()`.
- **Tests seen failing first**: `FoodSheet.favourites.test.tsx` "reads the favourites again only once the last mark of any food has settled" (with a favourites observer on, the old hook dropped the second food from the favourites), the two new focus tests in `LibraryFoods.test.tsx`, and `LibraryFoods.stars.test.tsx`'s held-search test with `hold` taken away.

### S5 `feat/saved-meal-favourites` (both)

- Backend tests: `savedMealFavourite.db.test.ts` (204 both ways, 404 for another user's, archived markable, `unchanged` on a repeat with no record), the migration's CHECK names every action, MCP tool test, cascade walk unchanged, `appRules.test.ts` (no change to `WRITE_RULES`, re-stamps).
- Web tests: the order in My meals, the star in the meal view, a meal row's text width with the new reserve (classes here, pixels by the ui-validator against the recipe rows'), the Library row star, `changeTextCoverage`.
- Owner tries once live: star a meal in the Library. Open Log food: starred meals lead My meals. Ask the assistant to star one, and see it in Settings, Activity.

#### As built, S5 server half (`feat/saved-meal-favourites-api`)

S5 was split in two, because the web deploys minutes before the server and an installed app runs an old build for days. The server half is additive: the web live before it keeps working unchanged.

- Built: migration `0017_saved_meal_favourites.sql` (the column and the regenerated CHECK, all 36 actions), `favourite: z.boolean().default(false)` on `SavedMealSchema`, the two actions, `setSavedMealFavourite` and `recordedSetSavedMealFavourite`, `PUT` and `DELETE /saved-meals/:id/favourite` (one route loop with archiving, as recipes have), `set_saved_meal_favourite` (destructive, as `set_recipe_favourite`), `favourite` in both meal reads and both tool descriptions, the smoke check's tool name and one comparison, and the two Activity lines with their catalog entries, worded as the meal archive and recipe favourite lines are. `migrations.test.ts` now checks that the last migration writing `assistant_changes_action` names exactly `ASSISTANT_CHANGE_ACTIONS`, so every later action slice is held to it.
- The order of My meals is the web's, as the recipes' favourites-first is (`favouritesFirst` in `RecipeRows.tsx`). `listSavedMeals` stays in Finnish name order, so the Library's Meals list and `list_saved_meals` keep theirs. `quick-logging.md` is unchanged.
- The section 7 sentence is "A saved meal can be a favourite, as a recipe can." (50 characters), and the tool's description leaves out the order, since nothing orders by the mark yet. `APP_RULES` 11,754 to 11,804. `WRITE_RULES` 3,496: the opening list now names foods, meals and recipes as what can be marked as favourites.
- `SavedMeal`'s parsed type now requires `favourite`, so 16 web test fixtures gained `favourite: false`. No production web file changed but `changeText.ts`.
- Left for the web half: the star on Library meal rows (reserve slot, `RowStar`, `useHeldMembership`) and in `MealView`, a meal favourite hook (ideally the generic favourite-marks hook from the `TODO.md` item on food favourites), `mealCache` writes for the mark, `afterMealFavourite` in `invalidation.ts`, favourites first in `SavedMealList`, the page docs (`recipes.md` Meals rows, `log-sheet.md` My meals order and the meal view's star), `quick-logging.md` line 45, and then the order sentence in section 7 and the tool description.

#### As built, S5b (`feat/saved-meal-favourites`, web half)

- **The kind.** `MEAL_MARKS` in `components/log/useMealFavourite.ts`, with `isFavouriteMeal` (`meal.favourite === true`). `useFavouriteMarks` is unchanged. A meal has no read of its own (no detail key), so `put` cancels the saved meal and the recent item reads and `putMealFavourite` (`lib/mealCache.ts`) writes both lists and the recent items. `putBack` writes the same and calls `releaseHeldLists`. `afterMealFavourite(client, ids)` reads both lists. It takes `ids` for the kind's contract and reads no meal on its own.
- **The row.** `SavedMealRow` keeps the star slot at the end of the name's line, as `LogRecipeRow` does, so the source and the figures keep the row's whole width beside a "+". `RowStar` sits there with `rowStarPlaceTop20`: the glyph's top is 14 px under the row's top and its centre 10 px before the content edge, as on a food row. Without `star` the slot draws the static star for a favourite, so the log sheet's My meals, Recent, the search's meals and Archived meals show it. The ui-validator measures the pixels.
- **The Library's Meals list.** `useRowStars(useMealFavourite())` and `useHeldStars` with key `null`: nothing narrows by favourite and the list is by name, so a star never moves a row, and a new meal saved from **New meal** takes its place by name. A held key would put it at the end. S6b adds the key with the Favourites chip, as the recipes have. Archived rows carry no star, as archived recipes.
- **The meal view.** The Library opens a meal in its edit sheet, a form, so the only meal view is the log sheet's `MealView`. Its star sits in the header, `FoodDetailHeader` with `favourite`, through `useMealViewStar`: a press still out first, then the meal as the cached lists hold it, then the view's own copy. A failure and known offline say why on the status line, where the view's archive failures go. A meal found gone calls `mealGone` only while the view still shows that meal. The edit sheet has no star.
- **The order.** `favouritesFirst` moved to `lib/favouritesFirst.ts`, generic over the item and its mark. `RecipeBrowseList` and `SavedMealList` both call it. The search's meals stay by name, as the search's recipes do. My meals holds its order while it can be pressed (`useHeldList`). Back from the meal view the list starts from the cache, so a meal starred there moves up among the favourites: the held list rule for a write made in a view.
- **App rules.** Section 7 gained " A favourite meal comes first where meals are offered for logging." `APP_RULES` 11,804 to 11,870. `WRITE_RULES` 3,496, unchanged. `set_saved_meal_favourite`'s description says the same. `list_saved_meals` is unchanged: its order is by name. Re-stamped `saved-meals.md`, `quick-logging.md`, `connected-ai.md`.
- **Tests seen failing against the code without the guarded line**: `LogSheet.mealFavourites.test.tsx` "keeps every row in its place when a mark lands" (no `useHeldList`), "lists the favourites first" (no `favouritesFirst`), "turns at once ... the meal's row agrees" (the view star from the view's copy alone), "goes back on a refused write" and the Library's refusal test (a `putBack` that writes nothing, with the lists' reads held so a refetch cannot mask it), "takes a meal back to its place" (no `releaseHeldLists`), and the two holding tests in `RecipeList.stars.test.tsx` and `SavedMealsSection.stars.test.tsx` (the row passed `held: false`).

### S6a `feat/library-filters-api` (backend)

- Tests: the shared functions on fixtures (meal sources, meal bounds at 22.25, sorts, ties), `withinBounds` moved with `filterRecipes` unchanged, `favourites=true` on the split search (each list holds favourites only, the near list too), each route with and without the filter answering today's answer without it, tools, re-stamp.
- Owner tries once live: ask the assistant for saved meals with at least 40 g protein.

#### As built, S6a (`feat/library-filters-api`)

- **Shared pieces moved, not copied.** `fold` and `byNameThenId` moved from `recipeFilter.ts` to `listFilter.ts` with `withinBounds`, so `recipeFilter.ts` imports from `listFilter.ts` and nothing imports the other way. `gap.ts` and `gapFill.ts` import `byNameThenId` from its new home. `recipeFilter.test.ts` passes unchanged.
- **`filterMeals` takes a partial filter.** `archived` is checked only when given, so the web's `mealFilter(meals, query, source)` is now one call to `filterMeals(meals, { q, source })` and the word rule has one copy. S6b can call `filterMeals` and `sortMeals` directly and drop the wrapper.
- **The name order of `GET /saved-meals` is the database's.** The read orders by `name COLLATE "fi-x-icu", id`, `filterMeals` keeps that order, and `listSavedMeals` calls `sortMeals` only for `protein` and `energy`. A re-sort by `sortMeals(…, "name")` broke ties differently: ICU counts one name in two Unicode forms (NFC and NFD "Äijä") as equal, Postgres then orders by bytes and JS by id. The validator found it. `savedMealsFilter.db.test.ts` pins the unfiltered answer against the table read in that SQL order, with å, ä, ö, case, two meals of one name, and an NFD name beside its NFC twin whose ids sort the other way. That last case failed against the re-sort. `sortMeals(…, "name")` stays for the device, whose comment says the server's name order is the database's.
- **`searchFoods` needed no new seam.** `ranked()` and `nearQuery()` already took `where` (S1), applied before the `LIMIT`. `foodFilterWhere` feeds it. `foodSearchFavourites.db.test.ts` inserts 40 strong matches and a weak favourite dish, and failed three of five tests with the filter moved after the limit.
- **After review.** `MEAL_SORTS`, `MealFilterSchema`, `MealSort` and `MealFilter` live in `savedMeals.ts` beside `MAX_MEAL_SOURCE_LENGTH`, and `listFilter.ts` takes them as types only, so there is no runtime cycle. `MAX_FILTER_QUERY_LENGTH` (100) is in `listFilter.ts` and both meal schemas use it. A test pins that `SavedMealsQuerySchema` and `MealFilterSchema` name the same fields. The filter's `source` is trimmed and must not be blank in both schemas, so `source=` answers 400 and `" Wolt "` matches Wolt. The bound descriptions of `list_saved_meals` say "rounded to one decimal", true of protein and kcal in `withinBounds`. The recipe schemas still write 100 themselves (the `TODO.md` item on the bounds covers them).
- **App rules:** no sentence. `APP_RULES` 11,804 and `WRITE_RULES` 3,496, both unchanged. Re-stamped `foods.md`, `saved-meals.md`, `recipes.md`, `connected-ai.md`.
- **Smoke check:** two comparisons added, `search_foods` with `own` and `favourites`, and `list_saved_meals` with a filter. The script takes only a database whose name ends in `_smoke`.

### S6b `feat/library-filters` (frontend)

- Tests: every existing filter sheet and chip test passes unchanged on Recipes but the empty state's placement, then the Meals and Foods configurations (single source chip, no Filter button on Foods, Favourites at rest on Foods lists every favourite, searching with Favourites sends `favourites=true`, the centred **Clear search and filters** on all three), the f.4 test marked S6b.
- Meal stars: S6b lifts the meal rows' `useRowStars` from `SavedMealsSection` to the Library host and calls `forget` from the meal delete and gone paths, as `recipes/useLibraryFoods.tsx` does for foods. Once S6b passes a held key, a starred meal deleted from the edit sheet would otherwise stay drawn in the held Favourites list.
- Owner tries once live: on Meals, press a source chip and the Filter. On Foods, press Favourites to see every favourite food, unstar one and see it stay, then search.

#### As built, S6b (`feat/library-filters`)

- **One chip row, lifted to the host.** `RecipesTab` holds `chips: ChipState` (favourites and picks) and renders one `ListChips` above the segment body, so the row is the same element on every segment and shows from the first frame. `librarySegments.ts` gives each segment its options and its toggle: recipes from `tagsInUse` plus chosen tags no longer in use, capped at `MAX_RECIPE_TAGS`; meals from `sortedSources` over the meals' sources plus the chosen one, one at a time. Foods gets no options. `RecipeList` lost its own chip state and takes `favourites` and `tags` as props.
- **Shared parts moved to `components/library/`.** `git mv` kept history: `recipeListFilter.ts` became `listFilterDraft.ts` (generic `ListFilter<S>`), `RecipeFilterButton.tsx` became `FilterButton.tsx`, `RecipeFilterSheet.tsx` became `FilterSheet.tsx` with a `FilterCopy<S>` from `useRecipeFilterCopy` or `useMealFilterCopy`. The data attributes are `data-list-filter`, `data-list-filter-count` and `data-list-chips`. `ListEmpty` stayed in `components/ui/` and takes `filtered` and `onClear`. Its gap is `mt-5` over the line's 12 px padding, so 32 px.
- **Meals.** `SavedMealsSection` runs `sortMeals(filterMeals(meals, { q, source, favourites: favourites || undefined, ...bounds }), sort)`. A chip off is `undefined`. The held key is `JSON.stringify([q, source, sort, bounds])` only while Favourites is on, and `null` otherwise, so a new or renamed meal takes its place by name when no chip holds the list. `useRowStars(useMealFavourite())` lives in the host. `forget` runs on gone, on delete and on a successful archive, since an archived meal leaves the active list too.
- **Foods.** `useLibraryFoods` takes `favourites` and passes `FinderFilter { favourites: true, clear }` to the finder's results. At rest, `HeldLists` waits on `favouriteFoodsQuery()` alone and draws `FavouriteList` with a fixed hold key, so an unstarred favourite stays until the chip or the tab is left. A search uses `splitFoodSearchQuery(q, { favourites: true })`, key `["foods","search",q,"own","favourites"]`, and `searchFoodsSplit` sends `favourites=true` only when true. `ResultsFrame` tracks the filter with the text, so a stale answer of the other filter never shows as current. `putFavourite` drops an unmarked food from favourites-only search caches, and `afterFavourite` marks those searches stale with `refetchType: "none"`, so turning the chip off and on shows no food unstarred meanwhile.
- **Departures.** The brief held meal rows under any key. Holding only with Favourites on keeps the by-name list honest after an edit. `forget` on archive is added. The "No recipe matches." line is the muted `listLine`, as on the other two segments. `recipes.mealCount` gives the meal list a spoken count. No Clear button on the empty Favourites list at rest, as designed.
- **Mutation notes.** Disabling the `putFavourite` drop fails only `foodCache.test.ts`. The component test still passes because `afterFavourite` marks the search stale and the next mount reads again. Both lines stay, each with its own unit test.
- **Browser check.** 0 px moved on phones across the three segments, while loading and in every chip, order, bound and empty state, in both themes. Recipes is pixel-identical to master except the empty state. A row in the latest-day order is 119 px at 320 to 430, counting its 1 px rule, and a list's last row is 1 px shorter. From `md` the chip row wraps from 52 to 104 px when the tags or sources arrive, at 768 and 1280, so the list's top moves and differs between segments by about 51 px. A chip tapped at the screen's edge is chosen but not scrolled into view. Not covered: a failed star write put back under Favourites, a chosen source no meal names any more, a real phone, a full Fineli catalogue.
- **Open, in `TODO.md`:** the 100-favourite cap on the Foods list, a held meal renamed under Favourites, the `mealFilter` wrapper still used by `FoodSearchView`, the list moving from `md` when tags or sources load, a chip tapped at the edge not scrolled into view, and what the browser check did not cover.

### Pipeline per slice

| Step | Agent                                 | Invoked by                                | Exit check                                                                                                                                                            |
| ---- | ------------------------------------- | ----------------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| 0    | reviewer                              | orchestrator, before S1                   | This design, up to about three rounds                                                                                                                                 |
| 1    | backend-engineer or frontend-engineer | orchestrator                              | The slice's tests fail before and pass after, `pnpm build typecheck lint test docs:check`                                                                             |
| 2    | validator                             | the engineer                              | Pass against sections 1 and f, at most two fix cycles                                                                                                                 |
| 3    | ui-validator                          | validator, for S2, S3a, S3b, S4, S5, S6b  | The f.9 properties at the four sizes in both themes. S2, S3a and S3b also on a real iPhone over the local HTTPS runbook where one is reachable, else a `TODO.md` item |
| 4    | reviewer                              | ui-validator, or validator for S1 and S6a | No open critical or major finding                                                                                                                                     |
| 5    | documentation-specialist              | orchestrator                              | Catalog, feature and page docs, link map, `pnpm docs:check` clean                                                                                                     |

Each agent step is logged in `logs.txt` by the agent that runs it.

## Resolved defaults (architect and orchestrator, 2026-12-06, owner may veto)

- Meal favourites built (S5), first in Log food's My meals. Veto cost: drop one slice.
- Recently scanned under My foods, as asked. Veto cost: swap two sections, or a cap and **Show all**.
- Recently scanned counts typed, scanned and assistant lookups, and never an own food found by barcode. Veto cost: a `looked_up_by` column to tell the assistant's apart.
- A product also copied as an own food stays in Recently scanned. Veto cost: one `NOT EXISTS` in the read.
- Every Library food row opens the food view. Veto cost: own rows open the edit sheet.
- No logging from the Library's view (orchestrator). Veto cost: a new slice.
- The Library search has two sections, the near list folded into Other matches with no heading or line, and Log food's "Other matches" unchanged (orchestrator). Veto cost: a third heading and the rename.
- The near rule of a split search is counted on own and catalogue together. Veto cost: none in product terms.
- An own food with all words but one is left out of a split search. Veto cost: a scope-`own` near query.
- The Library search takes barcodes and the camera. Veto cost: a finder option.
- No "Add “…” as your own food" in the Library's search. Veto cost: one button in the empty state.
- A new food saved from the page-level sheet closes it and focuses its row. No view opens. Veto cost: `onSavedOwnFood` opens the view.
- The star is a 44 px control laid over the row's reserved slot. Veto cost: none in product terms.
- A star pressed off holds its row with its star empty until the filter changes or the page is left, on all three tabs. Veto cost: none in product terms.
- Source marks on every `FoodRow`: Log food's search and lists, the picker, the Library. Not on entries or suggestions (orchestrator). Veto cost: two kind functions.
- Glyphs: Lucide `database` for Fineli, `scan-barcode` for Open Food Facts, `apple` for the Foods segment only, `wheat` as its alternative. Veto cost: a path each.
- Food rows at 375 wrap "per 100 g" with the mark, and some of Log food's Recent last-amount lines wrap at 375 and 320. Veto cost: one row rule for "per 100 g". The Recent wraps have no cheap flip.
- Active split searches are invalidated, not reset, after an own food is saved. Veto cost: none in product terms.
- App rules: S1 and S5 add one short sentence each, S6a none. Veto cost: none.
- No star on archived rows or on Log food's rows. Veto cost: a slice each.
- Foods filter: the Favourites chip only, no sort, no bounds until Q5 (orchestrator). Favourites at rest lists every favourite food. Veto cost: one slice for bounds.
- Meals chips: Favourites, then sources one at a time. Veto cost: none if meal favourites are vetoed (sources only).
- One centred empty state on all three tabs (orchestrator). Veto cost: Recipes keeps its left-aligned button.
- `WRITE_RULES` unchanged: "mark favourites" covers meals. Veto cost: a trim elsewhere in section 12.

## Revision 1

After design review round 1 (`review-libdesign.md`, verdict "ready after fixes") and the orchestrator's decisions, 2026-12-06.

- **Orchestrator decisions written in.** Two Library search sections, the near list folded into Other matches (0.4, f.1, d.1). Question 4 and the "Close matches" rename removed. S5a folded into S5. Source marks on `FoodRow` only, entries and suggestions unchanged (0.5, f.5). Foods filter is the Favourites chip, bounds are Q5 (0.9, d.4, f.7). Logging from the Library moved to Left out. One centred empty state (f.7). Q2 gained option (c).
- **Checked the near-fold for workarounds.** None: the server's two arrays are concatenated in its order, no device ordering. One rule changed to keep the screens in step: the near list is read when own and catalogue together hold fewer than 8, which is Log food's rule, not the catalogue list alone, which would have read near lists Log food does not show.
- **B1.** e.2: `putFavourite`, `editRows`, `dropFood` reach Recently scanned by prefix, own and favourites by prefix, and the split answer's `own`. f.4: the hold keeps the person's press as data, not ids, because the favourites cache drops an unstarred food. Four tests named that fail on today's code.
- **S1.** S5a folded into S5. c.3 says why no web guard is needed, with the code's evidence.
- **S2.** d.5 gives each sentence's cost against measured caps. `WRITE_RULES` gains nothing: "mark favourites" already covers meals.
- **S3.** c.4 names both branches, migrations 0013 to 0016, and the later-lander rule.
- **S4.** `finder.ownSheetHandlers` shared by both mounts. g states it as the one accepted workaround. f.2 has a close-path table under lesson 10, with tests.
- **S5.** f.1 has a table of every finder option the Library passes, `autoFocus: false` included. e.1 says what happens after New food is saved.
- **S6.** Superseded by the orchestrator's two-section decision.
- **S7.** Marks settled by the orchestrator, recorded in Left out. Bounds on Foods is Q5.
- **S8.** Only the exact-name search is written, now in its split key too. Other active searches re-read under the view sheet. f.9 property 6, and a risk with a test for `keepPreviousData` on reset.
- **S9.** `quick-logging.md` in S5, `recipes.md` line 74 in S2 (three hosts), `apps/web/README.md` line 366 in S4, "five" wordings.
- **Nits.** N1 `ListsGuard` reused, `keepShownRows` shared with `useHeldList`. N2 `visibleTo`. N3 one empty state. N4 Q2 (c). N5 Q3 says which iPhones it touches. N6 the old Q3 (logging from the Library) moved to Left out, and the questions renumbered Q1 to Q5. N7 no `busy`. N8 whole class tokens, pixels to f.9. N9 waves in j. N10 why Back. N11 `wheat` as the alternative glyph.
- **Slices.** Eight became seven: S1, S2, S3, S4, S5, S6a, S6b, with three waves and file ownership per slice.

## Revision 2

After design review round 2 (`review-libdesign2.md`, verdict "ready after fixes", no blocker), 2026-12-06.

- **F1.** Verified in `@tanstack/query-core` 5.107.1: `Query.reset()` sets `state.data` to undefined, and `queryObserver.js` line 349 passes `#lastQueryWithDefinedData?.state.data`, the same query, to `keepPreviousData`. So a reset search shows nothing. `afterOwnFoodSaved` now invalidates active split searches (`type: "active"`, `refetchType: "active"`) and still removes inactive ones. Plain searches keep the reset. Fixed in b.1, e.1, e.2, f.9 #6, the risk in h and S2's test.
- **F2.** The base is both unmerged lines, about 11,680. S1's sentence is 74 characters, S5's 66, S6a adds none. Total about 11,820 of 12,000. Each engineer measures again at the slice's base.
- **F3.** S3 split into S3a `feat/library-row-stars` (wave 1) and S3b `feat/library-food-stars` (after S2). S5 needs S3a and S1 only, so it runs beside S2 in wave 2. Eight slices, three waves, file ownership per wave.
- **Recent rows.** Q3, 0.6 and f.9 #10 cover Log food's Recent last-amount lines at 320 and 375.
- **N1.** Section g says the one-state design works too, and why shared handlers were kept. It is not simpler, so no switch.
- **N2.** Split keys are built through `queryKeys.foodSearch(q, { own: true })`, normalised by `foodSearchKey`.
- **N3.** S2's cache test is the one that proves the write reaches Recently scanned. S3b's test proves the control.
- **Near list.** f.1 states that the Library can show catalogue near foods that own near foods push out of Log food's eight.
