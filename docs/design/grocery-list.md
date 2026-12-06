# Design: the grocery list (build step 8)

Status: **approved for implementation, G1 first** (design review 2). Revision 2, after reviews 1 and 2 (see "Revision 1" and "Revision 2" at the end)
Branch of this doc: `docs/grocery-list-design` (from master d2aa2b1). Each slice in (j) has its own branch from master.
Requested by: the orchestrator, step 8 of `docs/design/pivot-plan.md` (FR-GROC-01 to 09, FR-SET-02).

**Verdict: build.** The request fits the requirements. Two requirement mechanisms need care and are argued in section 1: "build a list" read as a stored snapshot forces a rebuild flow with re-applied edits, and "ticks until the list is cleared" read literally hides new needs. The design solves both problems without those workarounds: **the list is computed from the plan on every read, and what the person does to it is stored beside it, keyed by line.**

**The invariant, in one sentence:** the list is always the plan's recipes for its days, in whole batches, worked out fresh, with the person's own changes laid on top by line until they clear it, and a tick, a removal or a batch count **holds until the plan needs more**.

"Needs more" is one rule for all three (c.3), resting on one principle: **When the app cannot know whether what was bought is still there, it asks again.** A recipe needs more than the person saw when it is planned for more servings, contributes a larger amount, is planned on a day the list did not have when they acted, or was not on the line at all, when the line has amounts. A drop anywhere never counts, and a drop in one recipe never hides a rise in another. A line with no amounts (salt, an item) has nothing to ask for, so its tick always holds.

## 0. Product decisions the owner may want to shelve

The rest of this doc assumes every recommendation below. **Rev 1** marks a row this revision changed.

| #    | Fork                                                                                                                              | Recommendation, and why                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                 | Cost if flipped                                                                                                                                                                                 |
| ---- | --------------------------------------------------------------------------------------------------------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| 0.1  | The list is a stored snapshot made by "Build", or computed from the plan on every read with the person's changes stored beside it | **Computed, with changes stored beside it.** A fill that plans Saturday after the list was made shows on the list at once. A snapshot needs a Rebuild button, a "the plan changed" banner, and a merge that carries ticks, edits and hand-added items across a rebuild: three workarounds for one choice of mechanism (section 1)                                                                                                                                                                                                                                                                                                       | A `grocery_lines` table filled by a build service, a rebuild route and tool, the banner, and the carry-over rules. About a slice                                                                |
| 0.2  | Which entries count                                                                                                               | **Planned recipe entries only**: not eaten, and not servings from a logged batch, since that batch is made. Saved meals, plain foods and estimates stay off, as FR-GROC-01 and the user story say ("built from the recipes I planned"). The screen says what the list is built from                                                                                                                                                                                                                                                                                                                                                     | Planned food entries join by grams, merged into the food's line: one branch in the read and in `buildGroceryList`, one line of copy. Saved meals stay off either way: they are bought ready     |
| 0.3  | A batch count the person set: it holds until the list is cleared, or until the plan needs more servings of that recipe            | **Rev 1. It holds until the plan needs more servings of that recipe than the person saw.** Eating, removing or moving servings out of the days keeps it. More servings, or servings on a day the list did not have when they set it, put the plan's own count back, and the recipe says "You set 3 before the plan changed." A number that held through a growing plan could buy 3 batches for a plan that now needs 4                                                                                                                                                                                                                  | Hold until cleared: drop the check in `batchHolds`, its tests and one string. Or hold only while the plan is unchanged (the first draft): eating one serving brings a dish back on the list     |
| 0.4  | A tick: it holds until cleared whatever the plan does, or until the plan needs more of that line                                  | **Rev 1. It holds until the plan needs more, judged per recipe.** **Rev 2:** When the app cannot know whether what was bought is still there, it asks again. The tick stores what each recipe asked of the line when it was ticked. A recipe that now asks more, a recipe new to the line, or a recipe planned on days the tick did not cover brings the line back unticked, saying what is still to buy (0.23), when the line has amounts. A line with no amounts always holds. A drop never lapses a tick, and a drop in one recipe never hides a rise in another. The rule errs toward buying more: c.3 lists its known false lapses | Hold until cleared: `moreToBuy` returns nothing, one string goes. Totals instead of per recipe: a smaller `seen`, and the masking cases in (c.7) come back                                      |
| 0.5  | Moving the list to days that share none with its days                                                                             | **Starts a new list**: ticks, changes and added items go. The days sheet says so before saving and its button reads "Start new list" (in G3a). **Rev 1:** moving to overlapping days keeps everything, and each tick, removal and batch count then lapses by the rule of 0.3 and 0.4, so a recipe planned on an added day comes back onto the list                                                                                                                                                                                                                                                                                      | Never start a new list on a move: one branch in `setGroceryDays`, one line and label in the sheet. Without it, last week's onion tick meets this week's onion and lapses by the day rule anyway |
| 0.6  | After **Clear list**: no list until the person chooses days, or a new list on the next seven days at once                         | **No list until days are chosen.** Clearing after shopping on the same days would otherwise bring the whole list back unticked at once                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                  | `clearGroceryList` creates the next list: one insert, and the no-list state becomes rare                                                                                                        |
| 0.7  | Which amount a shopper reads on a food line                                                                                       | **The recipe's own words when they are a count or a volume, else the portion count, else grams, added per unit and set side by side, then the grams in all** whenever any amount is not grams: "7 cloves · 35 g in all", "15 g + 1 tbsp · 28.5 g in all". **Rev 1:** Fineli's decilitre, tablespoon and teaspoon portions convert to ml, tbsp and tsp before adding, so "2 × Decilitre" and "150 ml" read "3.5 dl"                                                                                                                                                                                                                      | Grams only: the unit grouping in `buildGroceryList` goes, every food line reads one weight, and FR-GROC-03's "side by side" applies only to lines not counted                                   |
| 0.8  | Counted units on the list: rounded up to whole ones, or exact decimals                                                            | **Rounded up after adding**: 0.5 can and 1 can read "2 cans". `COUNTABLE_UNITS` in `packages/types/src/recipes.ts` already says "which a grocery list rounds up". A piece-like portion (small, medium or large piece, a piece as sold, a portion of the person's own) rounds up too. Measures keep two decimals                                                                                                                                                                                                                                                                                                                         | One `Math.ceil` and its tests. The rounding surplus in the tick rule (c.3) goes with it                                                                                                         |
| 0.9  | Aisles                                                                                                                            | **The earlier app's eight, in its S-kaupat walking order, the same for everyone**: Fruit and vegetables, Bread, Meat and fish, Dairy and eggs, Frozen, Pantry, Drinks, Other                                                                                                                                                                                                                                                                                                                                                                                                                                                            | A per-user order: a column on `users`, a Settings control, one sort                                                                                                                             |
| 0.10 | Where a food's aisle comes from                                                                                                   | **Fineli's own classes for a Fineli food, mapped once in code. Other for an own food and a product kept from Open Food Facts. A move to another aisle is remembered for that food, for every later list**, and survives Clear                                                                                                                                                                                                                                                                                                                                                                                                           | No memory: the aisle is chosen per list and goes with Clear. The choices table keeps only the left-off value (0.21), and the same move repeats every week                                       |
| 0.11 | A line not counted (salt, water, spices) lands in                                                                                 | **Pantry**, until moved, and the move is remembered by name                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                             | Other: one constant                                                                                                                                                                             |
| 0.12 | The store setting (FR-SET-02) while S-kaupat is the only store                                                                    | **A Settings choice of S-kaupat or No store links.** A person who shops elsewhere gets no dead links. K-Ruoka and Lidl join the same list later                                                                                                                                                                                                                                                                                                                                                                                                                                                                                         | No setting until a second store exists: the column stays, the Settings row goes                                                                                                                 |
| 0.13 | The search words a store link sends                                                                                               | **Rev 1. For a Fineli food, a short word from its Finnish name by a fixed rule**: the first part before ", ", without the word "keskiarvo"; and when the next part is one word that ends in the first part ("Jauho, vehnäjauho"), that word instead. The ten most used foods give "Ruokasuola", "vesijohtovesi", "Ruoanvalmistusrasva", "vehnäjauho", "keltasipuli", "Kananmuna", "Sokeri", "kevytmaito", "Ruokaöljy", "Hiiva" (c.3). A name the person changed on the list is sent as changed                                                                                                                                          | The first part only (the first draft): "Jauho", "Maito", "Ruokaöljy keskiarvo". Or the whole formal name. Each is one function and its pinned table                                             |
| 0.14 | Copy as text                                                                                                                      | **The lines not ticked**, by aisle, so what is left can go to someone else mid-shop. Lines left off (0.21) are not copied. The toast counts what it copied                                                                                                                                                                                                                                                                                                                                                                                                                                                                              | Every line, ticked ones marked: one filter and one format                                                                                                                                       |
| 0.15 | What a press on a line does, and where the store link sits                                                                        | **A press anywhere on the line's body ticks it. The store link and ⋯ sit at the end of the row** (the review's B1, kept by the orchestrator). In a shop, with one thumb, the biggest target is the most used action. Ordering online, the link on the row is one press per item. A mis-press on the link no longer costs waiting ticks, because they are kept (0.16)                                                                                                                                                                                                                                                                    | The link moves into the line sheet: the row keeps only ⋯, one more press per item when ordering online                                                                                          |
| 0.16 | A tick sent with a weak or no connection                                                                                          | **Rev 1. Shown at once, kept in the device's storage until the server confirms or refuses it, and replayed when the connection returns or the app next opens, with no time limit.** A line under the days says how many wait. The shop is where the connection is weakest and where the app is most likely to be closed. A tick is a set carrying what was seen, so a late replay is safe. Other changes need a connection, as everywhere                                                                                                                                                                                               | Held in memory only, lost when the app closes, and the line says so: the outbox loses its storage, keeps its memory map. Or refused offline as other writes are: the outbox goes                |
| 0.17 | A connected assistant may tick lines and clear the list                                                                           | **Yes**, with the rest of the list. A feature ships with its tools, and each change is recorded. **Rev 2:** "ask first" lives once, in the server instructions and write rule 1, as for every write tool. No grocery tool repeats it. `clear_grocery_list` says that it cannot be undone                                                                                                                                                                                                                                                                                                                                                | Leave out `tick_grocery_lines` and `clear_grocery_list`: two tools, two actions                                                                                                                 |
| 0.18 | Removed lines                                                                                                                     | **Rev 1. No Removed section and no put-back tool for now.** A removal lapses by the rule of 0.4, so a removed line comes back into its aisle when the plan needs more of it. A removal offers **Undo** in its toast, and Clear starts over. Deferred to `TODO.md`                                                                                                                                                                                                                                                                                                                                                                       | Build the section and put back: one component, `removed: false` on the tool, and the read lists removed lines. About half a day                                                                 |
| 0.19 | Where batch counts show                                                                                                           | **A row of chips under the days, one per recipe with its count ("Chili con carne ×2")**, which opens the recipes sheet with a stepper per recipe. One line tall at any number of recipes, so the aisles start at the same place every week                                                                                                                                                                                                                                                                                                                                                                                              | A row per recipe above the aisles: five recipes push the first aisle 320 px down                                                                                                                |
| 0.20 | A recipe deleted while days still plan it                                                                                         | **It counts.** Its planned entries are still on the days, and its lines are kept                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                        | Leave it out: one condition                                                                                                                                                                     |
| 0.21 | Water and other lines nobody buys                                                                                                 | **Rev 1. A remembered "Leave off my lists" per food or name**, offered in the line sheet beside the aisle and stored as a ninth value where aisle moves are stored. A line left off is not listed and not copied. The list's end shows "Left off (2)" when this list has such lines, each with **Put back**. Clear forgets neither left-off lines nor aisle moves                                                                                                                                                                                                                                                                       | Remove water by hand every week: the ninth value, the sheet's checkbox, the disclosure and the filter go                                                                                        |
| 0.22 | Found in passing: `WRITE_RULES` is 3 470 characters of a 3 500 cap, and the gap's slice (c) adds about 250                        | **Rev 1. File separately: the gap's slice (c) owns its own overflow.** This design changes no cap. Its instructions live in tool and parameter descriptions                                                                                                                                                                                                                                                                                                                                                                                                                                                                             | None for this change                                                                                                                                                                            |
| 0.23 | How a line reads when its tick or removal lapsed                                                                                  | **Rev 1. What is still to buy first, then the whole need: "150 g more · 450 g in all".** In a shop the first figure is the one read. "450 g · ticked at 300 g" invited buying 450 g on top. With the person's own amount, "150 g more · plan 450 g". One line, cut short at the row's width, never wrapping                                                                                                                                                                                                                                                                                                                             | The whole need first with the bought amount after: one format string, and the double-purchase risk                                                                                              |
| 0.24 | The most batches of one recipe                                                                                                    | **Rev 1. 100**, the same as a recipe's servings. A 1-serving recipe planned twice a day for 14 days needs 28                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                            | One constant and one CHECK                                                                                                                                                                      |
| 0.25 | Ticks still waiting when the person signs out                                                                                     | **Rev 1. They are dropped with the session**, as everything else of the account on the device is. The waiting line already says they are not saved                                                                                                                                                                                                                                                                                                                                                                                                                                                                                      | Keep them under the user's id and replay at the next sign-in as the same person: the sign-out cleanup skips one key prefix                                                                      |
| 0.26 | The list's length                                                                                                                 | **1 to 14 days**, the gap's fill limit                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                  | One constant and one CHECK                                                                                                                                                                      |
| 0.27 | The assistant's tools merging before the screen                                                                                   | **Rev 1. Accepted.** The order stays G1, G2, G3a, G3b. An assistant can build and tick a list for some hours before the Groceries tab shows it. There is one user, and his assistant acts only on his word, so the list it makes is the one he asked for, and Activity records each change                                                                                                                                                                                                                                                                                                                                              | Order G3a before G2: the assistant waits for the screen, about a day                                                                                                                            |

## 1. Requirements validation

| Requirement                           | How this design meets it                                                                                                                                                                      | Note                                                     |
| ------------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | -------------------------------------------------------- |
| FR-GROC-01                            | One list per user over days the person picks, 1 to 14. Every read gathers the planned recipe entries on those days                                                                            | Gap: which entries count. Proposed wording below         |
| FR-GROC-02                            | Per recipe: the planned servings added up, `ceil(planned / recipe.servings)` batches, the servings they make, and a stepper from 0 to 100. The person's count holds until the plan needs more | Gap: what resets the number. Proposed wording below      |
| FR-GROC-03                            | Lines merge by food id. Amounts add per unit and per unit that converts, other units side by side, then the grams in all                                                                      | Gap: units that convert, rounding. Proposed wording      |
| FR-GROC-04                            | A line not counted is kept by its name, merged with lines of the same name, case aside. The person may leave a name off, by their own choice                                                  | The default keeps seasoning on the list, as the FR says  |
| FR-GROC-05                            | Eight aisles in the earlier app's walking order, names sorted in Finnish order within one                                                                                                     | Gap: moves that hold. Proposed wording                   |
| FR-GROC-06                            | Items added by hand. Any line takes the person's own name, amount words and aisle, is removed, or is left off this and later lists                                                            | Gap: what "change" covers. Proposed wording              |
| FR-GROC-07                            | Ticks are stored per line and per list, so every device reads them. Clear ends them. A tick holds until the plan needs more                                                                   | Gap: a plan that grows under a tick (0.4)                |
| FR-GROC-08                            | Each line answers `storeUrl`, the chosen store's own search for its words. No prices                                                                                                          | FR-SET-02 wording, with "no store"                       |
| FR-GROC-09                            | Copy as text puts the lines not yet ticked on the clipboard, by aisle                                                                                                                         | Gap: which lines. Proposed wording                       |
| FR-SET-02                             | Settings, Groceries: Store links, S-kaupat or No store links                                                                                                                                  | Proposed wording below                                   |
| FR-AI-06, 07, 08                      | `get_grocery_list`, and seven write tools that call the screen's services                                                                                                                     | FR-AI-07 drift: list writes are not named. Wording below |
| FR-AI-10, 11, 12                      | Every assistant write is recorded with seven new actions (G2), takes a request key, and counts against the write limits                                                                       |                                                          |
| NFR-AI-02, 03                         | Every tool calls the service its route calls and selects fields. `buildGroceryList` lives in `packages/types`, so the web's fakes run the same rule                                           |                                                          |
| NFR-SEC-01                            | Every query is scoped by `user_id`. Foreign keys carry `user_id` so a list's children and its recipes are always the user's own                                                               |                                                          |
| NFR-UX-02, 05, 06                     | Phone first, sheets from the shared wrappers, native date and select controls, ticks that move nothing                                                                                        |                                                          |
| NFR-PWA-02                            | The shell opens offline as today. A tick made with no connection is kept on the device and sent later (0.16)                                                                                  | Offline reading stays "Later": see the risks in (h)      |
| Scope (no prices, no live store data) | The app builds a search link and calls no store system. The link carries the item's words and nothing else                                                                                    |                                                          |
| No advice, no games                   | No figures of energy or protein on the list, no "done" moment when every line is ticked                                                                                                       |                                                          |

**The problem, stripped of the proposed mechanism.** The person wants to know, in a shop or ordering online, what the recipes they planned need, bought as whole dishes, in the order of the shop, and to keep track of what they already have in the basket on any of their devices.

FR-GROC-01 says "build a list", which reads as a stored snapshot. Tested against the forced-workaround rule, a snapshot needs: (1) a Rebuild action, (2) a "the plan changed since" warning, because the gap's fill and the person's assistant change the plan between building and shopping, and (3) a carry-over of ticks, edits, removals and hand-added items onto the rebuilt lines, which is the same keyed overlay this design stores anyway. Three workarounds: a stop signal. The design reads every list from the plan and stores only what the person did. There is nothing to rebuild.

FR-GROC-07's "until the list is cleared", taken literally, keeps a tick on onion after a fill adds a second onion dish. The design keeps the person's intent ("I have the onion these recipes needed") and drops the tick only when the plan needs more (0.4).

**Changes proposed that were not asked for**, each in (h): the store choice "No store links" (0.12), remembered aisles (0.10), lines left off (0.21), ticks kept across a closed app (0.16), and the 14-day cap (0.26).

**Requirements drift, with proposed wording for Artur.** None of these is edited here. They go to `TODO.md` in slice G1. Each states behaviour, not mechanism.

- **FR-GROC-01**: "The system shall build one grocery list per user from the recipe servings planned in a date range of up to 14 days that the user picks. Eaten servings and servings from a batch already logged are left out."
- **FR-GROC-02**: "The system shall buy whole recipes by default. For each planned recipe the list starts from the smallest number of full batches that covers the planned servings, shows the servings it buys for, and lets the user change that number up or down, to none. The user's number holds until the plan needs more servings of that recipe."
- **FR-GROC-03**: "The system shall merge ingredients that point at the same food into one line. Amounts in the same unit, or in units that convert, are added, and amounts in other units are listed side by side with the line's weight in all. Amounts counted in whole things, such as cans, are rounded up."
- **FR-GROC-05**: "The system shall group the list by aisle, in the walking order of a store, and sort by name within an aisle. A user can move a line to another aisle, and the move holds for later lists."
- **FR-GROC-06**: "The system shall let a user add items by hand, remove or change any line, and leave a food or a name off this and later lists until they put it back. A removed line holds until the plan needs more of it."
- **FR-GROC-07**: "The system shall let a user tick lines off, and keep the ticks across devices until the list is cleared. A tick holds until the plan needs more of that line. When the app cannot know whether what was bought is still there, it asks again."
- **FR-GROC-09**: "The system shall let a user copy the lines not yet ticked as plain text."
- **FR-SET-02**: "The system shall let a user choose the grocery store their list links to, or no store."
- **FR-AI-07**: append ", and change the user's grocery list: its days, batches, items, ticks and lines, and clear it" (this sits on the wording already proposed for FR-AI-07 in `TODO.md`).

FR-GROC-04 needs no new wording: by default a line not counted is listed. Leaving one off is the person's own choice, under FR-GROC-06.

## a) Overview

The Groceries tab, empty today, becomes the person's one grocery list. They choose the days they shop for. The app gathers every planned recipe serving on those days, counts each recipe in whole batches, and merges the ingredient lines of those batches by food into lines grouped by aisle in a store's walking order. Each line links to the chosen store's own search. The person ticks lines off in the shop, on any device, with one press that survives a weak connection and a closed app. They change a batch count, change, move, remove or leave off a line, add items of their own, copy what is left as text, and clear the list when the shopping is done. The list is computed from the plan on every read, so a day changed after the list was made shows on it at once. What the person did is stored beside the plan, keyed by line, and a tick, a removal or a batch count holds until the plan needs more. A connected assistant reads the same list and makes the same changes through eight tools.

## b) Components and responsibilities

| Component                                                                                                       | Change        | Owns                                                                                                                                                                                                                                                                           | Depends on                                                                   |
| --------------------------------------------------------------------------------------------------------------- | ------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ | ---------------------------------------------------------------------------- |
| `packages/types/src/groceries.ts`                                                                               | new           | aisles, units, stores, key patterns, schemas, `buildGroceryList`, `batchHolds`, `moreToBuy`, `groceryNameKey`, `fineliAisle`, `searchWordsOf`, `storeSearchUrl`                                                                                                                | `recipes.ts` (`INGREDIENT_UNITS`, `COUNTABLE_UNITS`), `foods.ts`, `dates.ts` |
| `packages/types/src/auth.ts`                                                                                    | modified      | `groceryStore` in `MeSchema` with a default, and in `SettingsBodySchema`, accepted alone                                                                                                                                                                                       |                                                                              |
| `packages/types/src/errors.ts`                                                                                  | modified      | the new error codes (G1)                                                                                                                                                                                                                                                       |                                                                              |
| `packages/types/src/assistantChanges.ts`                                                                        | modified      | seven actions and their summaries (G2 only)                                                                                                                                                                                                                                    |                                                                              |
| `apps/backend/src/db/schema/groceries.ts`                                                                       | new           | `grocery_lists`, `grocery_batches`, `grocery_marks`, `grocery_items`, `grocery_choices`                                                                                                                                                                                        | `users`, `recipes`                                                           |
| `apps/backend/src/db/schema/foods.ts`, `users.ts`                                                               | modified      | `fineli_ig_class`, `fineli_fu_class`, `grocery_store`                                                                                                                                                                                                                          |                                                                              |
| `apps/backend/drizzle/migrations/`                                                                              | new           | G1: one generated migration and one custom owner migration. G2: one generated migration for the action CHECK                                                                                                                                                                   | (c.6)                                                                        |
| `apps/backend/src/services/groceryRows.ts`                                                                      | new           | the queries the read and the writes share: planned servings per recipe and day, lines with their foods, the list row and its children                                                                                                                                          | schema                                                                       |
| `apps/backend/src/services/reads/groceries.ts`                                                                  | new           | `getGroceryList`                                                                                                                                                                                                                                                               | `groceryRows`, `buildGroceryList`                                            |
| `apps/backend/src/services/writes/groceries.ts`                                                                 | new           | `setGroceryDays`, `clearGroceryList`, `setGroceryBatches`, `setGroceryTicks`, `setGroceryRemovals`, `addGroceryItem`, `changeGroceryLine`                                                                                                                                      | `groceryRows`, `getGroceryList`                                              |
| `apps/backend/src/services/writes/settings.ts`                                                                  | modified      | `groceryStore` in `updateSettings`                                                                                                                                                                                                                                             |                                                                              |
| `apps/backend/src/routes/groceries.ts`, `routes/index.ts`                                                       | new, modified | the eight routes                                                                                                                                                                                                                                                               | the services                                                                 |
| `apps/backend/src/scripts/fineliImport/readRelease.ts`, `applyRelease.ts`, `report.ts`                          | modified      | `IGCLASS` and `FUCLASS` read when present, written on insert and on update, compared in `differs()`; the report's count per aisle                                                                                                                                              | `fineliAisle`                                                                |
| `apps/backend/src/db/__tests__/support/seedOneOfEach.ts`                                                        | modified      | one row in each of the five tables, so the cascade tests reach them                                                                                                                                                                                                            |                                                                              |
| `apps/backend/src/mcp/tools/groceries.ts`, `tools/writes/groceries.ts`, `services/writes/recorded/groceries.ts` | new (G2)      | `get_grocery_list` and the seven write tools, each with its recorded write                                                                                                                                                                                                     | the services, `changeRecord.ts`                                              |
| `apps/backend/src/mcp/appRules.ts`                                                                              | modified      | G1: section 11's sentence and Sources. G2: a grocery section, the reach sentence, stamps                                                                                                                                                                                       |                                                                              |
| `apps/web/src/app/(app)/groceries/page.tsx`                                                                     | modified      | renders `GroceriesTab` in place of `EmptyTab`                                                                                                                                                                                                                                  |                                                                              |
| `apps/web/src/app/(app)/layout.tsx`                                                                             | modified      | mounts `TickOutboxProvider` once, inside the user-keyed tree                                                                                                                                                                                                                   | `tickOutbox.ts`                                                              |
| `apps/web/src/components/groceries/`                                                                            | new           | `GroceriesTab`, `ListHead`, `RecipeChips`, `AisleSection`, `GroceryLineRow`, `TickMark`, `LeftOffLines`, `DaysSheet`, `RecipesSheet`, `LineSheet`, `AddItemSheet`, `useGroceryList`, `useTick`, `useGroceryActions`, `TickOutboxProvider`, `tickOutbox.ts`, `groceryFormat.ts` | row primitives, sheet wrappers, query layer                                  |
| `apps/web/src/contexts/AuthContext.tsx`                                                                         | modified      | `endLocalSession` drops the user's stored ticks (0.25)                                                                                                                                                                                                                         | `tickOutbox.ts`                                                              |
| `apps/web/src/lib/queryKeys.ts`, `queryOptions.ts`, `invalidation.ts`, `api/groceries.ts`                       | modified, new | `["groceries"]`, its read, and every write that changes the plan, a recipe or a food dropping it                                                                                                                                                                               |                                                                              |
| `apps/web/src/app/(app)/settings/_components/`                                                                  | modified      | G3b: the Store links row. G2: `changeText` cases for the seven actions                                                                                                                                                                                                         |                                                                              |
| `apps/web/messages/en.json`                                                                                     | modified      | every string in (f)                                                                                                                                                                                                                                                            |                                                                              |

## c) Data model

### c.1 What is stored and what is not

Stored: the list's days, the person's batch counts with what they saw, a mark per line (a tick or a removal with what they saw, their own name or amount words), the items they added, and their choices per food or name (an aisle, or left off). Not stored: lines, amounts, sources and aisles of lines. Those come from the plan, the recipes and the foods on every read.

A line has a **key** that holds across reads:

- `f:<food id>` for a food line, every counted ingredient line on that food.
- `n:<name key>` for a line not counted, where the name key is `groceryNameKey(name)`: Unicode NFC, trimmed, runs of white space as one space, lower case by `toLocaleLowerCase("fi")`, accents kept. "Suola" and " suola " are one line, "Häät" and "Haat" are two.
- `h:<item id>` for an item added by hand.

The patterns are written once in `groceries.ts` and used by both the zod schemas and the CHECKs:

```ts
const UUID = "[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}"; // canonical, lower case (Rev 3)
export const GROCERY_LINE_KEY_PATTERN = `^(f:${UUID}|h:${UUID}|n:.{1,80})$`;
export const GROCERY_CHOICE_KEY_PATTERN = `^(f:${UUID}|n:.{1,80})$`;
export const GroceryKeySchema = z.string().regex(new RegExp(GROCERY_LINE_KEY_PATTERN));
export const GroceryChoiceKeySchema = z.string().regex(new RegExp(GROCERY_CHOICE_KEY_PATTERN));
export const GroceryNameSchema = z.string().trim().min(1, "grocery_name_required").max(80, "grocery_name_too_long");
export const GroceryAmountTextSchema = z.string().trim().min(1).max(40, "grocery_amount_too_long");
```

Both patterns mean the same in JavaScript and in Postgres's regular expressions. A test runs each through both.

### c.2 Tables

```ts
// packages/types/src/groceries.ts
export const GROCERY_AISLES = [
  "produce",
  "bakery",
  "meat-fish",
  "dairy",
  "frozen",
  "pantry",
  "drinks",
  "other",
] as const;
/** What a person can choose for a food or a name: an aisle, or to leave it off their lists. */
export const GROCERY_CHOICES = [...GROCERY_AISLES, "off"] as const;
export const GROCERY_STORES = ["s_kaupat", "none"] as const;
export const MAX_GROCERY_DAYS = 14;
export const MAX_GROCERY_BATCHES = 100;
export const MAX_GROCERY_ITEMS = 100;
export const MAX_GROCERY_NAME_LENGTH = 80;
export const MAX_GROCERY_AMOUNT_LENGTH = 40;
export const MAX_GROCERY_MARKS = 500;
```

```ts
// apps/backend/src/db/schema/users.ts: one column
groceryStore: text("grocery_store").notNull().default("s_kaupat"),
// check("users_grocery_store", sql`${t.groceryStore} IN ('s_kaupat', 'none')`)

// apps/backend/src/db/schema/foods.ts: two columns, Fineli's own codes, null elsewhere
fineliIgClass: text("fineli_ig_class"), // food.csv IGCLASS, such as VEGONI
fineliFuClass: text("fineli_fu_class"), // food.csv FUCLASS, such as BRRYE
```

```ts
// apps/backend/src/db/schema/groceries.ts
/** A user's one grocery list: its days. Deleting it (Clear) takes every child row with it. */
export const groceryLists = pgTable(
  "grocery_lists",
  {
    id: uuid("id").primaryKey(), // chosen by the client, so a retried create is one list
    userId: uuid("user_id")
      .notNull()
      .references(() => users.id, { onDelete: "cascade" }),
    fromDate: date("from_date", { mode: "string" }).notNull(),
    toDate: date("to_date", { mode: "string" }).notNull(),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
    updatedAt: timestamp("updated_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [
    uniqueIndex("grocery_lists_user_uq").on(t.userId),
    unique("grocery_lists_id_user_uq").on(t.id, t.userId),
    check("grocery_lists_days", sql`${t.toDate} >= ${t.fromDate} AND ${t.toDate} - ${t.fromDate} <= 13`),
  ],
);

/** A batch count the person set for one recipe, with the planned servings and the list's days they saw. */
export const groceryBatches = pgTable(
  "grocery_batches",
  {
    listId: uuid("list_id").notNull(),
    userId: uuid("user_id").notNull(),
    recipeId: uuid("recipe_id").notNull(),
    batches: integer("batches").notNull(),
    seenPlanned: numeric("seen_planned", { precision: 7, scale: 2, mode: "number" }).notNull(),
    seenFrom: date("seen_from", { mode: "string" }).notNull(),
    seenTo: date("seen_to", { mode: "string" }).notNull(),
    updatedAt: timestamp("updated_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [
    primaryKey({ columns: [t.listId, t.recipeId] }),
    foreignKey({
      name: "grocery_batches_list_fk",
      columns: [t.listId, t.userId],
      foreignColumns: [groceryLists.id, groceryLists.userId],
    }).onDelete("cascade"),
    foreignKey({
      name: "grocery_batches_recipe_fk",
      columns: [t.recipeId, t.userId],
      foreignColumns: [recipes.id, recipes.userId],
    }).onDelete("cascade"),
    check(
      "grocery_batches_range",
      sql`${t.batches} BETWEEN 0 AND 100 AND ${t.seenPlanned} > 0 AND ${t.seenTo} >= ${t.seenFrom}`,
    ),
  ],
);

/**
 * What the person did to one line of one list: a tick or a removal with what
 * they saw, and their own name or amount words. A row with nothing in it is
 * deleted, never kept.
 */
export const groceryMarks = pgTable(
  "grocery_marks",
  {
    listId: uuid("list_id").notNull(),
    userId: uuid("user_id").notNull(),
    key: text("key").notNull(),
    state: text("state"), // 'ticked' | 'removed'
    seen: jsonb("seen"), // GrocerySeenSchema: the list's days and each recipe's amounts, when ticked or removed
    stateAt: timestamp("state_at", { withTimezone: true }),
    ownName: text("own_name"),
    ownAmount: text("own_amount"),
    updatedAt: timestamp("updated_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [
    primaryKey({ columns: [t.listId, t.key] }),
    foreignKey({
      name: "grocery_marks_list_fk",
      columns: [t.listId, t.userId],
      foreignColumns: [groceryLists.id, groceryLists.userId],
    }).onDelete("cascade"),
    check("grocery_marks_key", sql`${t.key} ~ ${sql.raw(`'${GROCERY_LINE_KEY_PATTERN}'`)}`),
    check("grocery_marks_state", sql`${t.state} IS NULL OR ${t.state} IN ('ticked', 'removed')`),
    check(
      "grocery_marks_state_seen",
      sql`(${t.state} IS NULL) = (${t.seen} IS NULL) AND (${t.state} IS NULL) = (${t.stateAt} IS NULL)`,
    ),
    check("grocery_marks_item_not_removed", sql`${t.state} IS DISTINCT FROM 'removed' OR ${t.key} NOT LIKE 'h:%'`),
    check("grocery_marks_own_name", sql`${t.ownName} IS NULL OR char_length(${t.ownName}) BETWEEN 1 AND 80`),
    check("grocery_marks_own_amount", sql`${t.ownAmount} IS NULL OR char_length(${t.ownAmount}) BETWEEN 1 AND 40`),
  ],
);

/** An item the person added by hand. Its tick lives in grocery_marks under h:<id>. */
export const groceryItems = pgTable(
  "grocery_items",
  {
    id: uuid("id").primaryKey(), // chosen by the client
    listId: uuid("list_id").notNull(),
    userId: uuid("user_id").notNull(),
    name: text("name").notNull(),
    amount: text("amount"),
    aisle: text("aisle").notNull(),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [
    foreignKey({
      name: "grocery_items_list_fk",
      columns: [t.listId, t.userId],
      foreignColumns: [groceryLists.id, groceryLists.userId],
    }).onDelete("cascade"),
    index("grocery_items_list_idx").on(t.listId),
    check("grocery_items_name", sql`char_length(${t.name}) BETWEEN 1 AND 80`),
    check("grocery_items_amount", sql`${t.amount} IS NULL OR char_length(${t.amount}) BETWEEN 1 AND 40`),
    check("grocery_items_aisle", sql`${t.aisle} IN (${listOf(GROCERY_AISLES)})`),
  ],
);

/** The person's choice for a food or a name: an aisle, or "off" to leave it off their lists. Kept across lists: Clear leaves it. */
export const groceryChoices = pgTable(
  "grocery_choices",
  {
    userId: uuid("user_id")
      .notNull()
      .references(() => users.id, { onDelete: "cascade" }),
    key: text("key").notNull(), // f:<food id> or n:<name key>
    choice: text("choice").notNull(),
    updatedAt: timestamp("updated_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [
    primaryKey({ columns: [t.userId, t.key] }),
    check("grocery_choices_key", sql`${t.key} ~ ${sql.raw(`'${GROCERY_CHOICE_KEY_PATTERN}'`)}`),
    check("grocery_choices_choice", sql`${t.choice} IN (${listOf(GROCERY_CHOICES)})`),
  ],
);
```

- Every table reaches `users` by cascade, so deleting an account removes them. `grocery_choices` keys a food by text, with no foreign key to `foods`: an own food is hidden, never deleted while used, and a choice that outlives a deleted own food is harmless and goes with the account.
- `grocery_batches_recipe_fk` cascades from the recipe. A recipe is deleted outright only when no day uses it, and then it is on no list.
- The read of planned servings uses `entries_user_date_idx` `(user_id, date, position)` and filters kind, status and `cook_id` on those rows. A range of 14 days holds tens of rows. No new index on `entries`.
- `grocery_marks` holds at most one row per key per list, and at most 500 rows per list (d.3). A mark for a line the plan no longer holds lies dormant. Clear deletes them.
- `grocery_choices` is one row per food or name the person moved or left off. Bounded by what they touch.

### c.3 The rule for a line: `buildGroceryList`

One pure function in `packages/types/src/groceries.ts`. The server calls it on every read, and the web's test fakes call it, so neither keeps its own copy of the rule.

```ts
export interface GroceryInput {
  list: { id: string; from: IsoDate; to: IsoDate } | null;
  store: GroceryStore;
  language: FoodNameLanguage;
  /** Each recipe with planned servings on the list's days: its servings per day, and the recipe as it is now. */
  recipes: {
    id: string;
    name: string;
    deleted: boolean;
    servings: number;
    plannedByDay: Record<IsoDate, number>;
    lines: GroceryRecipeLine[];
  }[];
  foods: Map<
    string,
    {
      name: string;
      nameEn: string | null;
      source: FoodSource;
      igClass: string | null;
      fuClass: string | null;
      type: string | null;
      process: string | null;
    }
  >;
  batches: { recipeId: string; batches: number; seenPlanned: number; seenFrom: IsoDate; seenTo: IsoDate }[];
  marks: GroceryMarkRow[];
  items: GroceryItemRow[];
  choices: { key: string; choice: GroceryChoice }[];
}
export function buildGroceryList(input: GroceryInput): GroceryList;
```

**Planned servings.** For each `recipe_id`, the servings of the user's entries with `kind = 'recipe'`, `status = 'planned'`, `cook_id IS NULL` and `date` from `from` to `to`, kept per day. `planned` is their sum. Archived and deleted recipes count (0.20). Eaten entries, entries from a batch, saved meals, foods and estimates do not (0.2). 1.5 servings count as 1.5. All arithmetic on servings runs in hundredths.

**Batches.** `planBatches = ceil(planned / recipe.servings)`, so 4.00 / 4 is exactly 1. The person's row applies when `batchHolds(row, recipe)`:

- `planned <= row.seenPlanned`, and
- no serving of the recipe is planned on a day of the list outside `row.seenFrom` to `row.seenTo`.

Then `batches` is the person's number. Otherwise it is `planBatches`, and the recipe answers `setBefore: <their number>` so the screen can say why, unless their number equals `planBatches`, when `setBefore` is null (Rev 3). `buys = batches × recipe.servings`. This is "holds until the plan needs more servings": eating, removing or moving servings out of the days never lapses it.

**A contribution.** For each recipe with `batches > 0` and each of its lines, in recipe order (name in Finnish order, then id) and line order:

1. A counted line contributes to the line `f:<food id>`:
   - `grams × batches`, in tenths, always.
   - Its **shopping amount**: the written amount when its unit is not `g` or `kg`, times `batches`. Otherwise its portion count when it has one, times `batches`, in the portion's unit. Otherwise its grams. A written amount in `g` or `kg` defers to the grams column, which is the line's true amount: the words can be out of step with it.
2. A line not counted contributes to `n:<groceryNameKey(name)>`: its written amount times `batches`, or nothing when it has none. It keeps the spelling of the first contribution.

Each recipe's contribution to each line is kept apart (`sources`), in **raw steps**: before any rounding up. The line's amounts are the sum of its sources, rounded once.

**Adding up.** Within one line, shopping amounts add per **unit key**:

| Unit key                                                 | Comes from                                                                          | Adds in                     | Shown as                                                                                |
| -------------------------------------------------------- | ----------------------------------------------------------------------------------- | --------------------------- | --------------------------------------------------------------------------------------- |
| `g`                                                      | grams, written `g` and `kg`                                                         | tenths of a gram            | under 1000 g: up to one decimal, "28.5 g". From 1000 g: kg to two decimals, "2.05 kg"   |
| `ml`                                                     | written `ml`, `dl` (× 100), `l` (× 1000), Fineli's `DL` portion (× 100 per portion) | hundredths of a millilitre  | under 100 ml: "50 ml". 100 to 999: dl to two decimals, "3.5 dl". From 1000: l, "1.25 l" |
| `tbsp`, `tsp`                                            | written, and Fineli's `RKL` and `TL` portions (one each per portion)                | hundredths                  | up to two decimals, "1.5 tbsp"                                                          |
| `pinch`, `handful`                                       | written                                                                             | hundredths                  | up to two decimals                                                                      |
| `piece`, `clove`, `slice`, `can`, `pack`, `jar`, `bunch` | written                                                                             | hundredths, then rounded up | a whole number, "2 cans" (0.8)                                                          |
| `portion:<fineli unit>`                                  | a count of another Fineli portion                                                   | hundredths                  | the pieces (`KPL_*`) rounded up, the rest to two decimals, "6 × Medium piece"           |
| `portion:own:<name key>`                                 | a count of a portion of the person's own                                            | hundredths, then rounded up | "3 × One tub"                                                                           |

Rounding is halves away from zero, once, after adding, in integers, as `entryFigures` rounds. A unit that rounds up is a **whole unit**: the counted units, `KPL_*` portions and own portions. A line lists its units in the order of this table, Fineli's portions in the order of `GROCERY_FINELI_UNITS` and the person's own by name key. The server holds no Fineli portion labels (the web's catalog does), so a fixed order is the one that is stable across languages (Rev 3). A food line adds **the grams in all** when any of its units is not `g`.

**Aisle.** A line's aisle, first that applies: the person's choice for its key, when it is an aisle; for a Fineli food `fineliAisle(type, process, igClass, fuClass)`; for a line not counted, Pantry (0.11); else Other. An item's aisle is its own.

**Left off.** A line whose key has the choice `off` is not in any aisle. It goes to `leftOff`, sorted by name, and is not copied. Items cannot be left off.

**Names and order.** A food line's name is the food's name in the person's food-name language, English falling back to Finnish, as everywhere. A line not counted shows its first spelling. The person's own name replaces either. Lines sort within their aisle by the name shown, `localeCompare(…, "fi")`, then key. Aisles keep `GROCERY_AISLES`' order and appear only with a line.

**Ticks and removals: "holds until the plan needs more".** A tick or a removal stores `seen`: the list's days at that moment, and each recipe's raw amounts on the line as the device showed them.

```ts
export const GrocerySeenSchema = z
  .object({
    from: IsoDateSchema,
    to: IsoDateSchema,
    recipes: z.array(z.object({ recipeId: z.uuid(), amounts: z.array(GroceryAmountSchema).max(20) })).max(200),
  })
  .refine(isListSpan); // to >= from, at most 14 days (Rev 3)
```

A recipe that gives the line no amounts is left out of a stored `seen`, and `moreToBuy` treats a recipe seen with no amounts as not seen. It cannot cause a lapse: a line lapses only when a recipe adds an amount. Once it gives an amount it is new to the line and gives its full need, as case 10 does. The line's `sources`, read for display, keep it. Recipe ids are stored in lower case (Rev 3).

`moreToBuy(line, seen, recipes)` answers what the line needs beyond what was seen, per unit key `u`. For each recipe `r` that contributes to the line now, with raw amount `c_r[u]`, and `s_r[u]` its amount in `seen` (0 when absent):

| Case                                                                           | What `r` needs beyond what was seen, `x_r[u]`                                                                                                                       |
| ------------------------------------------------------------------------------ | ------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `r` is not in `seen`                                                           | `c_r[u]`, all of it                                                                                                                                                 |
| `r` has servings planned on a day of the list outside `seen.from` to `seen.to` | `min(c_r[u], max(c_r[u] − s_r[u], o_r[u]))`, where `o_r[u]` is what those outside servings need in whole batches: `ceil(outside / servings) × r's amount per batch` |
| otherwise                                                                      | `max(0, c_r[u] − s_r[u])`                                                                                                                                           |

**The principle: When the app cannot know whether what was bought is still there, it asks again.** A drop is never credited, servings outside the days seen are new batches, and a recipe new to the line gives its full need.

Then, per unit, split each `x_r[u]` into what the surplus may cover and what it never covers (Rev 3):

- `x_new[u]`: the full need of recipes not in `seen`.
- `x_outside[u]`: for a recipe in `seen` with servings outside the days seen, `min(c_r[u], o_r[u])`, those servings' whole batches.
- `growth[u]`: for a recipe in `seen`, its growth inside the days seen, `max(0, c_r[u] − x_outside_r[u] − s_r[u])` (with `x_outside_r[u]` 0 when it has no servings outside).

`x_outside_r[u] + growth_r[u]` equals the case table's `x_r[u]`, so only the split is new. For a whole unit, the basket may hold the rounding surplus of what was seen, `slack[u] = ceil(Σ s_r[u]) − Σ s_r[u]`. It is credited only against growth, inside the days seen, of recipes already seen, the case it exists for (0.5 can bought as 1 can, and that dish now asks 0.8): `more[u] = ceil(x_new[u] + x_outside[u] + max(0, growth[u] − slack[u]))`. Neither a new recipe's need nor servings outside the days seen are set against the surplus, because the app cannot know whether the tick meant "a whole can is in my basket" or "the opened half can at home" (case 25). For any other unit, `more[u] = x_new[u] + x_outside[u] + growth[u]`.

The tick or removal **holds** when `more[u]` is 0 for every unit. Otherwise it has **lapsed**: the line is not ticked, a removed line is back in its aisle, and the line answers `more` with those amounts. The mark stays as it was. When the plan shrinks back, the tick or removal holds again. Grams in all are shown and never tested: a recipe edit that changes a clove's weight changes no clove count, and nothing more is bought.

Consequences, each pinned in G1's tests:

- A line with no amounts (a name with no words, an item) has nothing to need more of, so its tick always holds. These are salt, spices and the person's own items.
- A recipe new to a line with amounts always lapses the tick, whatever the surplus.
- A recipe dropping never lapses anything, and a drop in one recipe never hides a rise in another.
- A recipe planned on a day the tick did not cover counts its outside servings as their own batches, so the same recipe planned again next week is bought again.
- Raising a batch count after a tick lapses the tick for that recipe's lines, which is what the person asked for.

**Known false lapses.** Telling a moved serving from a new one needs per-entry history, which the design does not keep. So the days-seen rule lapses in four cases where the person may already have enough. Each errs toward buying more, and the line sheet says why it asks (f.3). The same missing history also gives one known miss, listed after them:

- **A serving moved across the edge of the days seen.** A tick set over 7 to 13, the list now 11 to 17, and Chili's Friday 12 serving moved to Monday 15. Chili asks no more in total, but the Monday serving lies outside the days seen and counts as its own batch: "300 g more". Moving it back makes the tick hold again. Pinned as a deliberate G1 test.
- **A shared pot across the edge.** A 4-serving recipe with 2 servings on the days seen (one batch bought) and 2 now outside them asks for a second whole batch, though one pot would cover both.
- **A whole-unit serving moved across the edge.** As the first, with Chili asking "0.5 can" of tomato: the Monday serving's half can is outside the days seen, the surplus never covers it, and the line asks "1 can more" (Rev 3). Pinned beside case 25.
- **Shrink, tick again, grow.** A tick at 7 to 13, the list shrunk to 7 to 9 and the line ticked again (seen is now 7 to 9), then grown back to 7 to 13. Every recipe on 10 to 13 lapses, though the first purchase covered it.

**The known miss: eaten, then planned again inside the days seen.** Onion ticked over 7 to 13 with Chili planned Mon 7. Monday's serving is marked eaten, then Chili is planned again on Thu 10. The tick holds, though what was bought went into Monday's pot: without per-entry history this is the same as a serving moved within the days seen, which must hold. Pinned as a known gap in G1's tests, and filed in `TODO.md` for Artur with a proposal (a serving marked eaten after the tick counts as used up; it needs the tick's time and a read of eaten entries) (Rev 3).

Moves forward and back with overlap, the same recipe next week, and a shrink then grow without a new tick all hold correctly. The feature doc lists them under known gaps; the whole-unit move is the first one's own case.

**Search words and link.** `searchWordsOf(line)`, first that applies:

1. The person's own name.
2. For a Fineli food, from its Finnish name: take off a leading "(arc)"; split at ", "; take the first part, drop the word "keskiarvo" from it, then trim and collapse spaces; when the next part is one word that ends in the first part's last word, case aside, take that word instead.
3. The name as it is.

The ten foods Fineli's recipes use most (`RECIPE_COUNTS_R18.mostUsed`) give, and G1's test pins:

| Fineli name                                                          | Search words        |
| -------------------------------------------------------------------- | ------------------- |
| Ruokasuola, jodioitu                                                 | Ruokasuola          |
| Vesi, vesijohtovesi                                                  | vesijohtovesi       |
| Ruoanvalmistusrasva, keskiarvo                                       | Ruoanvalmistusrasva |
| Jauho, vehnäjauho, puolikarkea                                       | vehnäjauho          |
| Sipuli, keltasipuli                                                  | keltasipuli         |
| Kananmuna, kuoreton                                                  | Kananmuna           |
| Sokeri                                                               | Sokeri              |
| Maito, kevytmaito, d-vitamiinia 1 ug                                 | kevytmaito          |
| Ruokaöljy keskiarvo, 87 % rypsi- 8 % auringonkukka- ja 5% oliiviöljy | Ruokaöljy           |
| Hiiva, tuore                                                         | Hiiva               |

Two of the ten stay weak: "vesijohtovesi" (water, which the person can leave off, 0.21) and "Ruoanvalmistusrasva" (Fineli's average cooking fat, which no shop sells by that name). A weak word is fixed by the person's own name on the line, which the link then sends. No language model is involved: the rule is string handling on Fineli's naming pattern, where the first part is the kind and a following compound names the product.

`storeUrl = storeSearchUrl(store, words)`, null for `none`. For `s_kaupat` it is the earlier app's link, `https://www.s-kaupat.fi/hakutulokset?queryString=<words>` through `URLSearchParams` (checked live on 2026-12-05). Its type is `` `https://${string}` ``, as `ExternalLink` takes. The search words always use the Finnish name, because the shop searches in Finnish, whatever the person reads.

### c.4 Fineli's classes as aisles: `fineliAisle`

Fineli gives every food an ingredient class (`IGCLASS`, such as `VEGONI`, onion family) and a use class (`FUCLASS`, such as `BRRYE`, rye bread), with its type (`FOOD` or `DISH`) and process (`RAW`, `DRIE`, `CANN`, `FROZ` and others). A `FOOD` takes its aisle from `IGCLASS`, a `DISH` from `FUCLASS`. Then: a frozen process goes to Frozen. Dried, canned, salted or soured fruit and vegetables go to Pantry. A pulse is in Fruit and vegetables raw and in Pantry otherwise. The full table is a constant in `groceries.ts` and in the feature doc.

| Aisle                | Ingredient classes (`FOOD`)                                                                                                                                                                                                         | Use classes (`DISH`)                                                                                                           |
| -------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------ |
| Fruit and vegetables | APPLE, CITRUS, FRUITOTH, BERRY, VEGLEAF, VEGFRU, CABBAGE, VEGONI, ROOT, MUSHRO, POTATO                                                                                                                                              | POTACOOK, VEGPOT, VEGFRESH, FRUFRESH, BERFRESH                                                                                 |
| Bread                | BRHARD                                                                                                                                                                                                                              | BAKSALT, BAKSWEET, BRMIX, BRRYE, BRWHITE, BUN, CERPR, PIZZA, SANDWICH                                                          |
| Meat and fish        | FISH, FISHPROD, SHELLFIS, BEEF, PORK, LAMM, POULTRY, SAUSAGE, MEATPROD, GAME, OFFAL                                                                                                                                                 | MSTEAK, POULTDI, MINCMED, SAUSAGE, OFFALDI, FISH, FISHPROD                                                                     |
| Dairy and eggs       | MILK, SMILK, CHEESE, CREAM, MILKOTH, BUTTMIX, FATVEG, FATLVEG, EGG, EGGOTH, SOYAPROD                                                                                                                                                | CHEESHAR, CHEESOFT, MILKFF, MILKHF, MILKLF, MILKPUDD, FATPROD, FATSAUCE, EGGMIX                                                |
| Frozen               | ICECREAM                                                                                                                                                                                                                            | ICECREAM                                                                                                                       |
| Pantry               | FRUITCAN, VEGCANN, PEABEAN, NUTSEED, POTAPROD, WHEAT, RYE, OATBAR, PASTA, RICE, CEROTH, BISCUIT, STARCH, OIL, FATHARD, FATOTH, FATANIM, SUGARSYR, SWEET, CHOCOLAT, SUGAROTH, HERB, FLAVSEED, FLAVSAUC, SALT, SWEAGE, INGRMIS, SNACK | BISCUIT, CERBRKF, PASTAADD, RICEADD, PORR, JAM, SPISAUCE, SNACK, DRESSING, SUGADD, SWEET, MEATSOUP, VEGSOUP, FISHSOUP, VEGCANN |
| Drinks               | JUICE, FBDRINK, COFFEE, TEA, WATER, SDRINK, BEER, WINE, SPIRIT, ALCOTH                                                                                                                                                              | DRJUICE, FRUBJUIC, VEGJUICE, ALCOTH                                                                                            |
| Other                | every other class, and a food without classes                                                                                                                                                                                       |                                                                                                                                |

**A one-off measurement.** Before this design, a replica of the table ran once on the community mirror of Fineli release 18 (`food.csv`, `contribfood.csv`), weighting each food by how many of Fineli's own recipes use it: of 10 797 ingredient uses, 65 (0.6 %) landed in Other, mostly meal replacements and prepared salads, and the 40 most used ingredients landed where a Finnish shop keeps them, tap water in Drinks aside. The replica is gone and the repository holds no classes, so this is a claim, not a test. **The importer's report makes it readable from every real import from now on**: it counts the release's foods per aisle and the recipe uses per aisle (c.4, "The importer"). A test runs `fineliAisle` on every row of the committed import fixture.

**The importer.** `readRelease.ts` reads `IGCLASS` and `FUCLASS` from `food.csv` when the columns are there, and gives null when they are not, so an older or reshaped release still imports. `applyRelease.ts` writes both on insert and on update of a Fineli food, and **`differs()` (`applyRelease.ts`) compares both**, beside the names, figures, type and process it compares today. Without that, a re-run of the same release finds every food unchanged and writes no class. `report.ts` gains two lines: how many foods got a class, and a count per aisle, foods and recipe uses, such as "Pantry 1 204 foods, 3 911 recipe uses". Until the import runs again on the live database, every Fineli food answers Other, and the list still works. The hand-over in (j) runs it, and its first run counts about every Fineli food as updated.

### c.5 Why a choice is keyed by one text key

The recipes design (`recipes.md`, section i.2) foresaw a per-user aisle per food and a nullable aisle column on a line not counted. This design keeps one table of choices keyed by the line's own key, `f:` or `n:`, as marks are keyed. A column on the recipe line would put an aisle field into the recipe editor, would differ between two recipes that both write "Salt", and would need the editor's changes for a list concern. One key column replaces a food foreign key, a name column, an either-or CHECK and two partial unique indexes. The ninth value, `off`, is the left-off choice (0.21): a food or a name has one choice at a time, so leaving it off forgets its aisle move, and putting it back gives it its default aisle.

### c.6 Migrations

**G1: two migrations, one generated and one custom.**

1. Generated by drizzle-kit from the schema: the five tables, `foods.fineli_ig_class`, `foods.fineli_fu_class`, and `users.grocery_store` with its CHECK and default. **No action CHECK**: only an assistant's writes are recorded, and G1 has no tools.
2. A custom migration made with `pnpm --filter @hovimestari/backend db:generate --custom --name grocery_owner` (the package script sets the `NODE_OPTIONS` drizzle-kit needs; drizzle-kit 0.31 supports `--custom`), holding only the guarded owner block. Kept in its own file, so regenerating the schema migration never deletes it:

   ```sql
   DO $$ BEGIN
     IF EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'schema_admin') AND pg_has_role('schema_admin', 'MEMBER') THEN
       ALTER TABLE grocery_lists OWNER TO schema_admin;
       ALTER TABLE grocery_batches OWNER TO schema_admin;
       ALTER TABLE grocery_marks OWNER TO schema_admin;
       ALTER TABLE grocery_items OWNER TO schema_admin;
       ALTER TABLE grocery_choices OWNER TO schema_admin;
     END IF;
   END $$;
   ```

   Local and CI databases have no such role and skip it. On a server that signs in as `schema_admin` itself it changes nothing.

**G2: one generated migration**, of the same kind as the gap's slice (c): the `assistant_changes_action` CHECK dropped and added with the seven grocery actions. It creates no owned object.

- **Numbering with the gap's slice (c).** The gap's slice (c) generates `0013`. Whichever merges second regenerates. For G1 that means: delete both its migration files and their snapshots and journal entries, rebase on master, run `pnpm --filter @hovimestari/backend db:generate --name grocery_list`, then `pnpm --filter @hovimestari/backend db:generate --custom --name grocery_owner`, and paste the block back from the deleted file (`git show`). For G2 it is the generated CHECK alone, which then holds both slices' actions, because `ASSISTANT_CHANGE_ACTIONS` holds both after the rebase. Hand-editing a number is never the fix.
- **A test keeps the owner block.** A new `migrations.test.ts` (no database; only `migrations.db.test.ts` exists today) checks that the journal's entry right after the one creating `grocery_lists` is tagged `…_grocery_owner` and that its file alters the owner of all five tables. A regeneration that forgets it fails CI.
- **Owned objects and the role check.** Unlike the gap's CHECK, G1 creates tables. The role check in `TODO.md` ("Confirm which role the live server's `DATABASE_URL` signs in as") is on record before G1 merges, and the owner block covers every answer that is `schema_admin` or a member of it. Any other answer is a stop: the orchestrator brings it to Artur.
- **Existing rows.** Every column is new with a default or null, so no row is rewritten beyond the default on `users`, which Postgres 11 and later store without a rewrite.
- **Rollback.** A later migration drops the five tables and three columns. G2's rollback re-creates the CHECK without the grocery actions after deleting any record rows that hold them.

### c.7 The model's invariants, case by case

Each case from the review walked against the rules above. "Stored" is what the database holds after the case. No stored change applies to another line or survives Clear. A mark may lie dormant while the plan does not hold its line (cases 17 and 20), and is judged by its `seen` when the line returns.

| #   | Case                                                                                                                                                                                                                                                                      | What the list shows                                                                                                                                                   | What is stored                                                                                                                            |
| --- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------- |
| 1   | Chili planned 4 servings Mon to Thu. Set to 0 batches (a frozen pot). Monday's serving marked eaten                                                                                                                                                                       | Chili ×0. No chili lines. Nothing comes back                                                                                                                          | batch row 0, seen 4 over the list's days                                                                                                  |
| 2   | Chili planned 5.5, set to 3 for guests. Thursday's 1.5 marked eaten (planned 4)                                                                                                                                                                                           | Chili ×3, buys 12                                                                                                                                                     | batch row 3, seen 5.5                                                                                                                     |
| 3   | As 2, then 2.5 more servings planned on Friday, inside the days (planned 6.5)                                                                                                                                                                                             | Chili ×2 (the plan's), "You set 3 before the plan changed."                                                                                                           | batch row 3, seen 5.5, unchanged                                                                                                          |
| 4   | Days Mon 7 to Sun 13. Chili set to 0 (seen 4 over 7 to 13). Days moved to Fri 11 to Thu 17, chili planned Mon 14 to Thu 17                                                                                                                                                | Chili ×1 (the plan's), "You set 0 before the plan changed."                                                                                                           | batch row unchanged; list days 11 to 17                                                                                                   |
| 5   | Onion ticked when Chili asked 300 g. The gap's fill adds Lohikeitto with 150 g                                                                                                                                                                                            | Sipuli not ticked, "150 g more · 450 g in all"                                                                                                                        | mark ticked, seen {Chili: 300 g} over the days                                                                                            |
| 6   | Eat, then fill: onion ticked at Chili 600 g (2 batches). Monday's and Tuesday's servings eaten, so Chili needs 1 batch, 300 g. Fill adds Sipulikeitto with 150 g on Thursday                                                                                              | Sipuli not ticked, "150 g more · 450 g in all". The total 450 g is under the 600 g seen, and the first draft kept the tick here                                       | mark as ticked, seen {Chili: 600 g}                                                                                                       |
| 7   | Days moved from one week to the next with overlap: list Mon 7 to Sun 13, onion ticked at Chili 300 g (1 batch, planned Mon to Wed) and Keitto 300 g (planned Fri to Sun). Days moved to Fri 11 to Thu 17. Keitto's Fri to Sun stays, Chili planned again Mon 14 to Wed 16 | Sipuli not ticked, "300 g more · 600 g in all": Chili's servings on 14 to 16 lie outside the seen days and need their own batch. Keitto asks no more                  | mark as ticked, seen over 7 to 13                                                                                                         |
| 8   | Days moved to days sharing none with the list's                                                                                                                                                                                                                           | A new list, after the sheet's warning. No tick, no count, no item                                                                                                     | the old list and its children deleted, a new list row                                                                                     |
| 9   | Onion ticked at 300 g; Chili's servings drop so it asks 200 g                                                                                                                                                                                                             | Sipuli ticked, "200 g" struck                                                                                                                                         | mark unchanged                                                                                                                            |
| 10  | Tomato "0.5 can" ticked (the list said "1 can"). Another recipe, new to the line, adds "0.3 can"                                                                                                                                                                          | Not ticked, "1 can more · 1 can in all": the app cannot know whether the can bought is still whole                                                                    | mark unchanged                                                                                                                            |
| 11  | As 10, but the other recipe adds "0.8 can"                                                                                                                                                                                                                                | Not ticked, "1 can more · 2 cans in all"                                                                                                                              | mark unchanged                                                                                                                            |
| 12  | Onion removed (the person has some). The fill adds Lohikeitto with 1 kg                                                                                                                                                                                                   | Sipuli back in Fruit and vegetables, unticked, "1 kg more · 1.3 kg in all"                                                                                            | mark removed, seen {Chili: 300 g}                                                                                                         |
| 13  | An item removed, then **Undo**. Meanwhile another device sent a tick for it                                                                                                                                                                                               | The item back, not ticked                                                                                                                                             | item row re-added with its id. The tick was skipped, because an `h:` key whose item does not exist is the one key the service skips (d.3) |
| 14  | A tick waiting on this phone. The list is cleared on the other phone. The connection returns                                                                                                                                                                              | The no-list state. Toast "The list changed, so 1 tick was not saved."                                                                                                 | nothing: the replay was refused with `grocery_list_changed` and dropped from the device                                                   |
| 15  | A tick waiting on this phone. The other phone moves the days with overlap. The connection returns                                                                                                                                                                         | The tick lands, and lapses by case 7's rule if a recipe is planned on an added day                                                                                    | mark with the seen the phone showed, days included                                                                                        |
| 16  | Chili leaves the plan and comes back with the same or fewer servings on the same days                                                                                                                                                                                     | The old count and the old ticks apply again                                                                                                                           | rows unchanged. The person had what that plan needed. A known gap in the feature doc                                                      |
| 17  | A line with an own name leaves the plan, then comes back                                                                                                                                                                                                                  | It comes back with the person's own name                                                                                                                              | mark unchanged, dormant while the line is absent; Clear deletes it                                                                        |
| 18  | Water left off, then Clear, then a new list                                                                                                                                                                                                                               | Water absent; "Left off (1)" at the end with Put back                                                                                                                 | choice `off` kept across Clear                                                                                                            |
| 19  | Water left off, then Put back                                                                                                                                                                                                                                             | Water in Pantry (its default), unticked                                                                                                                               | choice row deleted                                                                                                                        |
| 20  | A tick sent for a key the plan dropped while the phone waited, and the line comes back later                                                                                                                                                                              | Nothing while the line is absent. When it returns, ticked or lapsed by its `seen`                                                                                     | a dormant mark with the seen the phone showed (d.3)                                                                                       |
| 21  | Onion ticked, then the person raises Chili from 1 to 2 batches                                                                                                                                                                                                            | Sipuli not ticked, "300 g more · 600 g in all"                                                                                                                        | mark unchanged, batch row 2                                                                                                               |
| 22  | Two devices tick and untick one line                                                                                                                                                                                                                                      | The last write                                                                                                                                                        | one mark, the last write's                                                                                                                |
| 23  | Tomato "0.5 can" ticked (the list said "1 can"). The same recipe now asks "0.8 can"                                                                                                                                                                                       | Ticked: the growth of a recipe already seen fits in the can bought                                                                                                    | mark unchanged                                                                                                                            |
| 24  | A tick set over 7 to 13, the list now 11 to 17. Chili's Friday 12 serving moved to Monday 15                                                                                                                                                                              | Not ticked, "300 g more · 300 g in all"; the line sheet says "More for Chili con carne, planned Mon 15." A known false lapse (c.3)                                    | mark unchanged                                                                                                                            |
| 25  | Tomato "0.5 can" ticked over 7 to 13, Chili planned Fri 12 (the list said "1 can"). The list moves to 11 to 17 and Chili is planned again on Mon 15                                                                                                                       | Not ticked, "1 can more · 1 can in all": the surplus is the opened half can, which the app cannot know is still there. It never covers servings outside the days seen | mark unchanged                                                                                                                            |

## d) API interface

Every route is under `/api/v1`, needs a Bearer token and is scoped to the user. A refusal answers `{ message, code }`.

**Both deploy directions.** G1 changes `packages/types`, so Vercel rebuilds the web on the same merge, and either side can land first.

- **Old web, new server.** The old web never calls the grocery routes. `Me` gains `groceryStore`, which the old web's zod object drops as an unknown key.
- **New web, old server.** The web's route handlers parse the backend's grant through `SessionGrantSchema` (`app/api/auth/_session.ts`) and `BrowserSessionSchema` (`contexts/AuthContext.tsx`), and both embed `MeSchema`. So `MeSchema` declares `groceryStore: GroceryStoreSchema.default("s_kaupat")`, and an old server's grant without it still parses. A sign-in during the deploy window works. The default stays: it costs nothing.
- **The screen and the routes.** G1 brings the routes, and G3a, days later, changes only the web. So the web never meets a server without them, unless G1's deploy failed or was rolled back. G3a therefore merges only when the live API answers `GET /api/v1/groceries` without a token with 401, not 404: one `curl` in G3a's PR checklist.
- `SettingsBodySchema`'s refine accepts `groceryStore` alone: `b.foodNameLanguage !== undefined || b.timeZone !== undefined || b.groceryStore !== undefined`.

### d.1 Shapes (`packages/types/src/groceries.ts`)

```ts
export const GroceryAisleSchema = z.enum(GROCERY_AISLES);
export const GroceryChoiceSchema = z.enum(GROCERY_CHOICES);
export const GroceryStoreSchema = z.enum(GROCERY_STORES);

/** One unit's amount, in the integer step its unit adds in. */
export const GroceryAmountSchema = z.object({
  unit: z.union([
    z.enum(["g", "ml", "tsp", "tbsp", "pinch", "handful", "piece", "clove", "slice", "can", "pack", "jar", "bunch"]),
    z.object({ fineliUnit: z.enum(["KPL_S", "KPL_M", "KPL_L", "KPL_VALM", "PORTS", "PORTM", "PORTL"]) }),
    z.object({ ownPortion: z.string().min(1).max(80) }),
  ]),
  /** Tenths for g, hundredths for every other unit. In `need` and `more`, a whole unit is already rounded up. In `sources` and `seen`, raw. */
  steps: z.number().int().nonnegative(),
});
/** What a line reads: its amounts side by side and, for a food, its grams in all, in tenths. */
export const GroceryAmountsSchema = z.object({
  amounts: z.array(GroceryAmountSchema).max(20),
  gramsTenths: z.number().int().nonnegative().nullable(),
});

export const GroceryLineSchema = z.object({
  key: GroceryKeySchema,
  kind: z.enum(["food", "named", "item"]),
  name: z.string(),
  foodId: z.uuid().nullable(),
  need: GroceryAmountsSchema, // from the plan; empty for an item
  /** What is still to buy when a tick or a removal lapsed; null otherwise. Grams are never tested, so no gramsTenths (Rev 3). */
  more: z.object({ amounts: z.array(GroceryAmountSchema).max(20) }).nullable(),
  own: z.object({ name: z.string().nullable(), amount: z.string().nullable() }),
  aisle: GroceryAisleSchema,
  ticked: z.boolean(),
  /** Each recipe's raw amounts on this line: what the device sends back as `seen`. */
  sources: z.array(z.object({ id: z.uuid(), name: z.string(), amounts: z.array(GroceryAmountSchema).max(20) })),
  searchWords: z.string(),
  storeUrl: z.custom<`https://${string}`>((v) => typeof v === "string" && v.startsWith("https://")).nullable(),
});

export const GroceryRecipeSchema = z.object({
  recipe: z.object({ id: z.uuid(), name: z.string(), deleted: z.boolean() }),
  servings: z.number().int(), // the recipe's own
  planned: z.number(), // servings planned on the list's days, two decimals
  planBatches: z.number().int(),
  batches: z.number().int(), // the count in use
  setBefore: z.number().int().nullable(), // the person's number, when the plan needs more than they saw
  buys: z.number().int(),
});

export const GroceryListSchema = z.object({
  today: IsoDateSchema,
  store: GroceryStoreSchema,
  list: z.object({ id: z.uuid(), from: IsoDateSchema, to: IsoDateSchema }).nullable(),
  /** The days a new list starts on: today and the six after it. */
  suggested: z.object({ from: IsoDateSchema, to: IsoDateSchema }),
  recipes: z.array(GroceryRecipeSchema),
  aisles: z.array(z.object({ aisle: GroceryAisleSchema, lines: z.array(GroceryLineSchema) })),
  /** Lines of this list the person left off their lists, by name. */
  leftOff: z.array(GroceryLineSchema),
});

export const GroceryDaysBodySchema = z.object({
  id: z.uuid(),
  ifList: z.uuid().nullable(),
  from: IsoDateSchema,
  to: IsoDateSchema,
});
export const GroceryBatchesBodySchema = z.object({
  recipeId: z.uuid(),
  batches: z.number().int().min(0).max(MAX_GROCERY_BATCHES),
  // planned > 0, at most 99999.99 and two decimals; to >= from, at most 14 days (Rev 3)
  seen: z.object({ planned: z.number(), from: IsoDateSchema, to: IsoDateSchema }).refine(isListSpan),
});
const SeenLines = z
  .array(z.object({ key: GroceryKeySchema, seen: GrocerySeenSchema.optional() }))
  .min(1)
  .max(100);
export const GroceryTicksBodySchema = z.object({ ticked: z.boolean(), lines: SeenLines });
// refine: every line has `seen` when ticked is true; each key once
export const GroceryRemovalsBodySchema = z.object({ removed: z.boolean(), lines: SeenLines });
// refine: every line has `seen` when removed is true; no h: key when removed is false; each key once
export const GroceryItemBodySchema = z.object({
  id: z.uuid(),
  name: GroceryNameSchema,
  amount: GroceryAmountTextSchema.nullable(),
  aisle: GroceryAisleSchema,
});
export const GroceryLineChangeBodySchema = z.object({
  key: GroceryKeySchema,
  name: GroceryNameSchema.nullable().optional(), // null puts back the plan's name
  amount: GroceryAmountTextSchema.nullable().optional(), // null puts back the plan's amount
  aisle: GroceryAisleSchema.optional(),
  leftOff: z.boolean().optional(),
}); // refine: at least one field; not aisle with leftOff true; no leftOff on an h: key
```

A name that equals the line's own plan name is stored as null, so "changed" always means different.

### d.2 Routes

| Method | Path                           | Takes                   | Answers                                                                                                                                                                                                                                          |
| ------ | ------------------------------ | ----------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| GET    | `/groceries`                   |                         | 200 `GroceryList`. `list` null when there is none                                                                                                                                                                                                |
| PUT    | `/groceries/list`              | `GroceryDaysBody`       | 201 `GroceryList` when it started a list, 200 when it moved one or was a replay. 400 `grocery_days_invalid`. 409 `grocery_list_changed`                                                                                                          |
| DELETE | `/groceries/list/:id`          |                         | 204, also when that list is already gone. Another list the user has now is left alone                                                                                                                                                            |
| PUT    | `/groceries/list/:id/batches`  | `GroceryBatchesBody`    | 200 `GroceryList`. 404 `grocery_recipe_not_on_list`. 409 `grocery_list_changed`                                                                                                                                                                  |
| PUT    | `/groceries/list/:id/ticks`    | `GroceryTicksBody`      | 204. 409 `grocery_list_changed`. 400 `grocery_marks_too_many`                                                                                                                                                                                    |
| PUT    | `/groceries/list/:id/removals` | `GroceryRemovalsBody`   | 200 `GroceryList`. A removed item is deleted with its mark; a plan line is marked removed. `removed: false` (the toast's Undo) clears the removal. An `h:` key with no item is skipped. 400 `grocery_marks_too_many`. 409 `grocery_list_changed` |
| POST   | `/groceries/list/:id/items`    | `GroceryItemBody`       | 201 `GroceryList`, 200 on a repeat with the same id. 409 `grocery_list_changed`, `grocery_item_id_taken`. 400 `grocery_items_too_many`                                                                                                           |
| PATCH  | `/groceries/list/:id/lines`    | `GroceryLineChangeBody` | 200 `GroceryList`. 404 `grocery_line_not_found`. 409 `grocery_list_changed`                                                                                                                                                                      |
| PATCH  | `/users/me/settings`           | adds `groceryStore`     | as today. `Me` gains `groceryStore`                                                                                                                                                                                                              |

Ticks answer 204 because they are the most frequent write and are sent on weak connections: the device already shows the tick, and a list of a few kilobytes per tick would be waste. The service returns the keys whose tick changed, for the record, and the route drops them. Every other write answers the whole list, which the device puts in its cache.

**Error codes**, each with a catalog line in the slice that first shows it:

- `grocery_days_invalid`: "Choose up to 14 days, with the last on or after the first."
- `grocery_list_changed`: "The list changed. It now shows as it is."
- `grocery_recipe_not_on_list`: "That recipe is no longer planned on these days."
- `grocery_line_not_found`: "That line is no longer on the list."
- `grocery_items_too_many`: "A list holds up to 100 items of your own."
- `grocery_marks_too_many`: "This list holds too many ticks and changes. Clear it to start again."
- `grocery_item_id_taken`: "Something went wrong. Try again."
- `grocery_name_required`, `grocery_name_too_long`, `grocery_amount_too_long`: "Give it a name.", "Use up to 80 characters.", "Use up to 40 characters."

### d.3 Writes, locks and races

Every list write runs in one transaction: it takes the user's row `FOR KEY SHARE`, as every entry write does, then the user's `grocery_lists` row `FOR UPDATE` by `user_id`, then checks that the id in the path is that row's id, else `grocery_list_changed`. So two devices' writes to one list run one after the other, and a write naming a list that Clear removed is refused.

- **`setGroceryDays({ id, ifList, from, to })`.** No list now: `ifList` null creates the list under `id`; `ifList` set answers `grocery_list_changed` (cleared elsewhere). A list now with id `id`: a replay, answered as it is. A list now with id `ifList`: when the new days share a day with its days, it moves them and keeps every child row, and the rules of c.3 judge them against the new days; when they share none, it deletes the list (its children go by cascade) and creates `id` (0.5). Any other list: `grocery_list_changed`. A list with no row yet has nothing to lock, so this write takes the user's row `FOR NO KEY UPDATE` instead of `FOR KEY SHARE`, and two first creates on two devices queue: the second sees the first's list and answers `grocery_list_changed`, or a replay when it carries the same id.
- **`clearGroceryList(id)`.** Deletes the row with that id and user. 0 rows deleted is still 204, with outcome `unchanged`. Choices are not touched.
- **`setGroceryBatches`.** Reads the recipe's planned servings now. A recipe with none: `grocery_recipe_not_on_list`. `batches` equal to the plan's own count now deletes the row: the recipe follows the plan again. Otherwise upserts `(batches, seen.planned, seen.from, seen.to)`. The person's number is stored against what they saw, not what the server reads at that moment, so a fill landing between their read and their press is not silently agreed to.
- **`setGroceryTicks`.** Stores a mark for an `f:` or `n:` key whatever the plan holds now: a line the plan dropped while a phone waited may come back, and its `seen` then judges it (c.7, case 20). Skips only an `h:` key whose item does not exist. A list holds at most 500 marks (`MAX_GROCERY_MARKS`), since an assistant can send any food id; a write that would pass it is refused whole with `grocery_marks_too_many`. For the rest, upserts `state = 'ticked'` with `seen`, or clears the state, and deletes a mark left with nothing in it. Two devices ticking one line end with the last write. Unticking a line that is removed changes nothing.
- **`setGroceryRemovals`.** The same key rule and the same cap. `removed: true`: an `h:` key deletes the item and its mark; any other key upserts `state = 'removed'` with `seen`, except a key left off and a removal that still holds (Rev 4). `removed: false`: clears a `removed` state.
- **`addGroceryItem`.** Inserts with the client's id. The same id on this list with the same fields answers as a replay. 100 items per list.
- **`changeGroceryLine`.** A plan line must be on the list now, in an aisle or left off (`grocery_line_not_found`). Name and amount go to its mark. An aisle upserts the key's choice. `leftOff: true` upserts the choice `off`; `leftOff: false` deletes an `off` choice. For an item (`h:`), name, amount and aisle go to the item row.

Idempotency: every write is a set or carries a client id, so a retry or a replay after a lost answer changes nothing twice. The assistant's calls add the request key on top, as every tool does.

## e) Data flow

**Opening the tab.** `GroceriesTab` reads `groceryListQuery()` (`["groceries", "list"]`). The server reads the user's store, language and today; the list row; then, in parallel, the planned servings per recipe and day on its days, those recipes with their lines and the lines' foods, the batch rows, the marks, the items and the choices; and answers `buildGroceryList`. No list: the answer has `list: null`, `suggested`, and nothing else to read. This query alone sets `refetchOnWindowFocus: true` and `refetchOnReconnect: true`, so a tick from the other phone shows when the person looks again, and the list is read again as soon as the connection returns.

**Choosing days.** **Choose days** opens `DaysSheet` with From and To set to `suggested` (or the list's days). Save sends `PUT /groceries/list` with a new id and `ifList`. The answer goes into the cache. The sheet closes.

**Ticking, the most used path.** It follows `useFavourite`'s pattern: one mutation key and one `scope` per line, so presses on one line go out in order, and callbacks on the mutation, so a tick settles after its row unmounts. What differs, and why:

| `useFavourite`                                                         | `useTick`                                                                                                                                                    | Why                                                                                                                                                                                                                     |
| ---------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------ | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `networkMode: "always"`: fails at once offline, and the star goes back | `networkMode: "online"`: waits while the browser is offline                                                                                                  | The house rule's reason is "queued for later, it would be lost if the app closed first". A tick is written to the device's storage before it is sent, so closing the app loses nothing, and it is sent on the next open |
| no retry (`mutations.retry: false`)                                    | `retryTick`: a request with no answer, a timeout (`ECONNABORTED`) or a 5xx is retried after 2, 4, 8, 16, 30, then every 60 seconds, without end. A 4xx never | A tick is a set carrying what was seen, so sending it twice changes nothing. On a shop's weak connection a timeout is the usual failure, and `shouldRetry` refuses it                                                   |
| on failure, rolls back to what the server last confirmed               | never rolls back on a failure to reach the server. It rolls back only on a refusal                                                                           | A shopper with the phone in a pocket misses a toast and would buy an unticked line again. Holding the tick is the safer error                                                                                           |
| confirmed state per food in a `WeakMap` per query client               | the outbox: per line, the requested state and its `seen`, in memory and in `localStorage`                                                                    | A tick must outlive the query client, which a closed app discards                                                                                                                                                       |

1. A press on a line's body calls `tick(line, !shownTicked)`. The device builds `seen` from the line's `sources` and the list's days.
2. `useTick` writes `{ ticked, seen, at }` under the line's key into the outbox, then mutates. The outbox keeps one entry per key, the latest press, so ten presses on one line replay as one.
3. The row draws the outbox's state at once, over the server's. A read that started before a tick was confirmed cannot overwrite it: an entry stays, as `sent`, until a read that started after its confirmation has landed, then goes.
4. On 204 the entry turns `sent` and its tick is written into the cached list. Only an entry equal to the one sent turns `sent`: a later press on the same line stays `waiting`.
5. On `grocery_list_changed` the outbox drops every entry of that list, the list is read again, and the toast says "The list changed, so 2 ticks were not saved." On another refusal the entry goes, the row shows what the server says, and the toast says "Could not save the tick on Sipuli."
6. While any entry is held back (offline, or a send failed and waits to be tried again), the waiting line at the end of the head, under Copy as text, reads "2 ticks not saved yet." It is a line, not a toast, so a glance in the shop finds it. A press on its way with no failure is not counted there (Revision 5).

**The outbox** (`tickOutbox.ts`, held by `TickOutboxProvider`, mounted once in `app/(app)/layout.tsx` inside the tree keyed by the user):

- **Shape.** In memory, `{ [listId]: { [key]: { ticked, seen, at, state } } }`, so ticks for a new list never sit under an old list's id, and a 409 drops only that list's entries.
- **Storage.** One `localStorage` item per line: `hovi-grocery-ticks:<user id>:<list id>:<key>`, holding `{ ticked, seen, at }`. Only `waiting` entries are written, and an item is removed once its entry is confirmed or refused. One item per line means two tabs never overwrite each other's entries with a read-modify-write of one shared value. The provider reads every item under its user's prefix on mount, and listens for the `storage` event, so two tabs show the same waiting ticks. Two tabs may both replay one entry, which is harmless, because a tick is a set.
- **A user id first.** At an offline launch with a known session, `AuthGuard` renders the signed-in tree before the session is renewed, with no user, and the query client is keyed "anonymous". With no user id the provider is inert: it reads nothing, replays nothing and accepts no tick, and a press on a line in that state cannot happen, because no list is shown offline. When the renewal lands, the tree remounts under the user's key and the provider reads and replays.
- **Replay.** On mount with a user id (the app opens, or the tree remounts after renewal) and on the browser's `online` event, every waiting entry is sent through the same mutation, in the order pressed. There is no time limit. An entry waits until the server confirms or refuses it. **After a spell offline, the last press to reach the server wins**: a phone that ticked offline at 10:00 re-ticks a line another phone unticked online at 10:05, when it reconnects at 10:10. Comparing the devices' clocks would be worse. The feature doc says so.
- **The list it belongs to.** Each stored value names its list. A replay to a list that Clear removed, or that a move to days sharing none replaced, is refused with `grocery_list_changed`, so its entries go and the toast says how many. A move to overlapping days keeps the list's id, so the replay lands, and its `seen` makes it lapse where the plan now needs more (c.7, case 15).
- **Sign-out.** `endLocalSession` removes every `hovi-grocery-ticks:` item, beside the session marker. Waiting ticks go with the session (0.25). `endLocalSession` also runs when the session ends without the person's choice, such as a 401 on renewal or a password changed on another device, and waiting ticks then go with no toast, consistent with 0.25. Another person signing in on the device never sees or sends them.
- **Storage unavailable.** In a private window, or when `localStorage` throws, the outbox keeps its entries in memory only, and the waiting line says so: "2 ticks not saved. Keep the app open." The provider knows which mode it is in from its first write test on mount.

**Offline, with nothing read.** Opening the app with no connection still shows no list: "The list needs a connection." The outbox still holds its waiting ticks and sends them once a connection returns. Reading the list offline is "Later" in the requirements (h).

**Changing anything else.** Each sheet's write is refused offline with "You are offline. Changes need a connection.", as every sheet is. It sends, puts the answered list in the cache and closes. A removal shows "Removed Sipuli." with **Undo** (`removed: false` for a plan line, the item added again with its id and fields for an item). Leaving a line off shows "Left Vesi off your lists." with **Undo**.

**Invalidation.** `["groceries"]` is dropped by every write that can change the list: entry writes and their undos (`afterEntryWrite`), recipe saves, archives and deletes, a batch logged, an own food's edit or delete, a food-name language change and the store setting.

**The assistant.** `get_grocery_list` calls `getGroceryList`. Each write tool calls its recorded write, which calls the same service under `recordedWrite`. The device sees an assistant's change on its next read.

## f) Frontend architecture

### f.1 Hierarchy

```
GroceriesTab                    (page; PageContainer, clearToast="full")
├─ ListHead                     days button, recipe chips, Add item, Copy as text, the waiting line
│  └─ RecipeChips               a scrolling chip row, bleeding through the gutter
├─ AisleSection × n             heading, then <ul rowList> of GroceryLineRow
│  └─ GroceryLineRow            body (tick) + store link + ⋯
├─ LeftOffLines                 <details rowList>: "Left off (n)", rows with Put back; only when n > 0
├─ Clear list                   text button, ConfirmDialog
└─ sheets, kept mounted:  DaysSheet (FormSheet), RecipesSheet (BottomSheet),
                          LineSheet (FormSheet), AddItemSheet (FormSheet)
```

Server state is the one query. Local state: which sheet is open (`useSheetTarget`), and the outbox. Nothing else is cached.

### f.2 The line row, on the row form

Built on the row primitives from `feat/full-bleed-rows`. The names below are as that branch has them today. It is mid-fix, so the engineer takes the final names from `docs/app/shell.md` ("The row primitives") once it merges.

- `<li class="listRow">`.
- **Body**, `rowMain` with `rowMainEdges(true)` and `data-row-main`, a `<button role="checkbox" aria-checked>`: `TickMark`, then the name on the first line and the amount line under it in the mono face, ink-muted. Its accessible name is the name and the whole amount line, "Sipuli, 150 g more, 450 g in all". Minimum 56 px tall.
- **Store link**, a second control spreading `rowControlProps(className)`, an `ExternalLink` whose 44 px `rowControlShape` holds an arrow out of a box at 20 px and washes in `rowControlWash`. `label` "Search S-kaupat for Sipuli". Its slot is absent when the store is `none`.
- **⋯**, a second control the same way, the row's last, with `rowEdgeEnd`. Label "Change Sipuli". Opens `LineSheet`.
- **The amount line is one line**, cut short with an ellipsis at the row's width (`truncate`). Its full text is in the accessible name and in the line sheet. What is still to buy leads, so a cut takes the "in all" part first.
- **`TickMark`**, 24 px: an open circle, or an ink check in a filled circle when ticked. The requested state is drawn in full at once (check and strike for a tick, open circle and no strike for an untick). While the press is held back, because the browser is offline or a send failed and waits to be tried again, a dashed ring 3 px outside the circle is the waiting cue, and the row is described (`aria-describedby`, a hidden span) by "Waiting for a connection." A press whose first send is on its way shows no cue (Revision 5). A held-back tick and a held-back untick look different.
- Ticked: the name struck through and in ink-muted, the amount line in ink-muted. Neither the tick nor the check uses a macro hue or the accent: a tick is not a selection.
- No kind glyph: a grocery line is not an entry or a library item.

**What holds between states**, checked by the ui-validator at 320, 375, 390 and 1280 px in both themes, by sampling every row's top and height and every text box before and after:

1. Ticking and unticking a line moves no row and changes no row's height. The struck-through name keeps its wrapping, because `line-through` changes no metrics. The amount line changes text when a lapsed line is ticked again ("150 g more · 450 g in all" to "450 g"), and stays one line in both, so the height holds. Tested at 320 px on the longest form: a lapsed line with three units.
2. A tick that waits, is sent, or is refused moves nothing. The waiting line under the days keeps its one line of room while nothing waits, so its words appearing move nothing. It is set in the small secondary size (14 px), and each of its forms fits one line at 320 px: "1 tick not saved yet.", "100 ticks not saved yet.", "1 tick not saved. Keep the app open." and "100 ticks not saved. Keep the app open." Tested at 320 px with the count at 100 in both modes, in both themes.
3. No line leaves its aisle when ticked, so no aisle empties on a tick.
4. A list read that brings no change re-renders no row (TanStack's structural sharing keeps the same objects).
5. A list read that lands while ticks wait shows those ticks unchanged (the outbox).
6. Opening and closing Left off moves nothing above it.
7. Pressing the store link or **⋯** washes only its 44 px shape. Pressing the body washes the whole row, edge to edge.
8. After a tap on a phone, no row stays washed.

An aisle empties only when its last line is removed, moved or left off, from a sheet that covers the page while the heading goes.

### f.3 Wireframes at 375 px

Each block is the page under the shell's header, which reads "Groceries" over its dashed rule. `[ ]` is a button, `○` an open circle, `●` a ticked one, `◉` a tick waiting (a check with the dashed ring), `↗` the store link.

**No list** (first use, and after Clear):

```
|                                               |
|  Choose the days you shop for. The list       |
|  gathers what the recipes planned on them     |
|  need, in whole batches.                      |
|                                               |
|  [            Choose days            ]        |
```

**A list.** The days button names the days. The chips scroll sideways. The line under the buttons is empty while no tick waits.

```
|  DAYS                                         |
|  Mon 7 Dec to Sun 13 Dec                  ›   |
|  (Chili con carne ×2) (Lohikeitto ×1) (Sha…   |
|  [+ Add item]                  [Copy as text] |
|  1 tick not saved yet.                        |
|                                               |
|  FRUIT AND VEGETABLES                         |
|----------------------------------------------- |
|  ○  Persilja                         ↗   ⋯    |
|     1 bunch · 20 g in all                     |
|----------------------------------------------- |
|  ●  S̶i̶p̶u̶l̶i̶                            ↗   ⋯    |
|     300 g                                     |
|----------------------------------------------- |
|  ○  Sipuli, punainen                 ↗   ⋯    |
|     150 g more · 450 g in all                 |
|----------------------------------------------- |
|  ◉  V̶a̶l̶k̶o̶s̶i̶p̶u̶l̶i̶                       ↗   ⋯    |
|     7 cloves · 35 g in all                    |
|----------------------------------------------- |
|  DAIRY AND EGGS                               |
|----------------------------------------------- |
|  ○  Kananmuna                        ↗   ⋯    |
|     6 × Medium piece · 360 g in all           |
|----------------------------------------------- |
|  PANTRY                                       |
|----------------------------------------------- |
|  ○  Oliiviöljy                       ↗   ⋯    |
|     15 g + 1 tbsp · 28.5 g in all             |
|----------------------------------------------- |
|  ○  Peruna                           ↗   ⋯    |
|     1 bag · plan 2.05 kg                      |
|----------------------------------------------- |
|  ○  Suola                            ↗   ⋯    |
|     1 tsp                                     |
|----------------------------------------------- |
|  OTHER                                        |
|----------------------------------------------- |
|  ○  Tiskiaine                        ↗   ⋯    |
|                                               |
|----------------------------------------------- |
|  Left off (1)                             ›   |
|                                               |
|  Clear list                                   |
```

"Sipuli, punainen" is a line whose tick lapsed: a recipe added since needs 150 g more. "Peruna" is a line whose amount the person changed: their words, then the plan's amount. If its tick lapsed it would read "200 g more · plan 2.25 kg", their words staying in the line sheet. "Tiskiaine" is an item added by hand, with no amount. A line with no amount keeps its second line empty, so every line of the list has the same rhythm and none grows when an amount appears.

**Left off, open:**

```
|  Left off (1)                             ⌄   |
|----------------------------------------------- |
|  Vesi                              Put back   |
|----------------------------------------------- |
```

A static row: the name with its edges padded, and **Put back** as a plain text button in `rowTrailSlotEdge`. The summary row is `listRow` with `rowMain`, as a disclosure's `<summary>` is.

**Days with no planned recipe and no items:**

```
|  DAYS                                         |
|  Mon 7 Dec to Sun 13 Dec                  ›   |
|  [+ Add item]                  [Copy as text] |
|                                               |
|                                               |
|  No recipes are planned on these days. Plan   |
|  them on the Day tab, or add items here.      |
|                                               |
|  Clear list                                   |
```

**Loading:** the days button and the chips row keep their place with a quiet frame, as the Day tab's loading frame does. **Could not load:** "The list did not load." with **Try again**. **Offline with nothing read:** "The list needs a connection."

**Recipes sheet** (`BottomSheet`, title "Recipes on the list"):

```
|                    ───                        |
|  Recipes on the list                          |
|  Whole batches of what is planned on          |
|  these days.                                  |
|  ------------------------------------------   |
|  Chili con carne               [−]  2  [+]    |
|  5.5 servings planned · 2 batches make 8      |
|  servings                                     |
|  ------------------------------------------   |
|  Lohikeitto                    [−]  1  [+]    |
|  4 servings planned · 1 batch makes 4         |
|  servings                                     |
|  You set 2 before the plan changed.           |
|  ------------------------------------------   |
|  Shakshuka                     [−]  0  [+]    |
|  2 servings planned · 0 batches               |
|  ------------------------------------------   |
|  Eaten servings and servings from a logged    |
|  batch are not counted.                       |
```

Each press of − or + sends at once. The steppers are 44 px buttons, from 0 to 100. The count is a live region. A recipe's figures line may take two lines at 320 px; each recipe keeps the room of its longest form, so a count changing from 1 to 2 rewraps nothing. The line "You set…" shows only while `setBefore` is set, and takes one line at 320 px.

**Days sheet** (`FormSheet`, title "Days to shop for", in G3a): From and To as `NativeDateInput`, side by side (`pairRow`), hint "Up to 14 days." under them. Save reads "Save". When the new days share none with the list's days and the list holds ticks, changes, removals, batch counts or items, the line under the fields reads "These days share none with the list's days, so a new list starts. This list's ticks, changes and items go." and Save reads "Start new list".

**Line sheet** (`FormSheet`, title the line's name): Name (prefilled with the name shown), Amount (empty unless the person typed one, hint "From the plan: 300 g. Leave it empty to use that."), Aisle (`SelectField`, the eight aisles, hint "Kept for later lists."), **Leave off my lists** (a checkbox, hint "For this list and later ones. Put it back from the end of the list."), then a note naming the recipes: "For Chili con carne and Shakshuka." When the line's tick or removal lapsed, the note names what asks more and why, one sentence per recipe, from `sources` and the days seen: "More for Lohikeitto, new on the list." or "More for Chili con carne, planned Mon 14 to Wed 16." or "More for Chili con carne, 2 batches now." Checking Leave off makes the Aisle field unavailable. Footer secondary: "Remove from list". An item's sheet has no amount hint, no Leave off, and its secondary reads "Remove item".

**Add item sheet** (`FormSheet`, title "Add an item"): Name, Amount (hint "Optional, as you want to read it."), Aisle (Other first chosen). Save reads "Add".

**Clear dialog** (`ConfirmDialog`): title "Clear the list?", body "Ticks, changes and the items you added all go. Aisle moves and lines left off stay. The plan stays as it is.", confirm "Clear list".

### f.4 Copy

Every string is a catalog entry under `groceries.*`, `settings.groceries.*` or `errors.*`.

| Key                                                                        | Text                                                                                                                                                                                    |
| -------------------------------------------------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `groceries.none.body`                                                      | Choose the days you shop for. The list gathers what the recipes planned on them need, in whole batches.                                                                                 |
| `groceries.none.choose`                                                    | Choose days                                                                                                                                                                             |
| `groceries.head.daysLabel`                                                 | Days                                                                                                                                                                                    |
| `groceries.head.days`                                                      | {from} to {to}                                                                                                                                                                          |
| `groceries.head.daysSpoken`                                                | Days to shop for: {from} to {to}. Change                                                                                                                                                |
| `groceries.head.chip`                                                      | {name} ×{batches}                                                                                                                                                                       |
| `groceries.head.add`                                                       | Add item                                                                                                                                                                                |
| `groceries.head.copy`                                                      | Copy as text                                                                                                                                                                            |
| `groceries.head.waiting`                                                   | {count, plural, one {# tick not saved yet.} other {# ticks not saved yet.}}                                                                                                             |
| `groceries.head.waitingMemory`                                             | {count, plural, one {# tick not saved. Keep the app open.} other {# ticks not saved. Keep the app open.}}                                                                               |
| `groceries.aisles.produce` … `other`                                       | Fruit and vegetables, Bread, Meat and fish, Dairy and eggs, Frozen, Pantry, Drinks, Other                                                                                               |
| `groceries.line.allGrams`                                                  | {amounts} · {grams} in all                                                                                                                                                              |
| `groceries.line.own`                                                       | {own} · plan {amounts}                                                                                                                                                                  |
| `groceries.line.more`                                                      | {more} more · {amounts} in all                                                                                                                                                          |
| `groceries.line.moreOwn`                                                   | {more} more · plan {amounts}                                                                                                                                                            |
| `groceries.line.waiting`                                                   | Waiting for a connection.                                                                                                                                                               |
| `groceries.line.link`                                                      | Search {store} for {name}                                                                                                                                                               |
| `groceries.line.change`                                                    | Change {name}                                                                                                                                                                           |
| `groceries.empty`                                                          | No recipes are planned on these days. Plan them on the Day tab, or add items here.                                                                                                      |
| `groceries.failed`, `groceries.offline`                                    | The list did not load. / The list needs a connection.                                                                                                                                   |
| `groceries.leftOff.summary`                                                | Left off ({count, number})                                                                                                                                                              |
| `groceries.leftOff.putBack`                                                | Put back                                                                                                                                                                                |
| `groceries.clear.button`, `.title`, `.body`, `.confirm`                    | Clear list / Clear the list? / Ticks, changes and the items you added all go. Aisle moves and lines left off stay. The plan stays as it is. / Clear list                                |
| `groceries.recipes.title`, `.note`                                         | Recipes on the list / Whole batches of what is planned on these days.                                                                                                                   |
| `groceries.recipes.line`                                                   | {planned, plural, one {# serving planned} other {# servings planned}} · {batches, plural, =0 {0 batches} one {# batch makes {buys} servings} other {# batches make {buys} servings}}    |
| `groceries.recipes.setBefore`                                              | You set {count, number} before the plan changed.                                                                                                                                        |
| `groceries.recipes.fewer`, `.more`                                         | Fewer batches of {name} / More batches of {name}                                                                                                                                        |
| `groceries.recipes.footnote`                                               | Eaten servings and servings from a logged batch are not counted.                                                                                                                        |
| `groceries.days.title`, `.from`, `.to`, `.hint`                            | Days to shop for / From / To / Up to 14 days.                                                                                                                                           |
| `groceries.days.newList`, `.startNew`                                      | These days share none with the list's days, so a new list starts. This list's ticks, changes and items go. / Start new list                                                             |
| `groceries.line.sheet.name`, `.amount`, `.aisle`                           | Name / Amount / Aisle                                                                                                                                                                   |
| `groceries.line.sheet.amountHint`                                          | From the plan: {amounts}. Leave it empty to use that.                                                                                                                                   |
| `groceries.line.sheet.aisleHint`                                           | Kept for later lists.                                                                                                                                                                   |
| `groceries.line.sheet.leaveOff`, `.leaveOffHint`                           | Leave off my lists / For this list and later ones. Put it back from the end of the list.                                                                                                |
| `groceries.line.sheet.moreNew`, `.moreDays`, `.moreBatches`, `.moreAmount` | More for {name}, new on the list. / More for {name}, planned {days}. / More for {name}, {batches, plural, one {# batch} other {# batches}} now. / More for {name}, which now asks more. |
| `groceries.line.sheet.sources`                                             | For {names}.                                                                                                                                                                            |
| `groceries.line.sheet.remove`, `.removeItem`                               | Remove from list / Remove item                                                                                                                                                          |
| `groceries.add.title`, `.amountHint`, `.save`                              | Add an item / Optional, as you want to read it. / Add                                                                                                                                   |
| `groceries.toast.copied`                                                   | {count, plural, one {Copied # line.} other {Copied # lines.}}                                                                                                                           |
| `groceries.toast.copyFailed`                                               | Could not copy the list.                                                                                                                                                                |
| `groceries.toast.removed`, `.added`, `.cleared`                            | Removed {name}. / Added {name}. / Cleared the list.                                                                                                                                     |
| `groceries.toast.leftOff`, `.putBack`                                      | Left {name} off your lists. / Put {name} back on your lists.                                                                                                                            |
| `groceries.toast.tickFailed`                                               | Could not save the tick on {name}.                                                                                                                                                      |
| `groceries.toast.ticksDropped`                                             | {count, plural, one {The list changed, so # tick was not saved.} other {The list changed, so # ticks were not saved.}}                                                                  |
| `groceries.toast.changed`                                                  | The list changed. It now shows as it is.                                                                                                                                                |
| `settings.groceries.heading`, `.store`, `.storeHint`                       | Groceries / Store links / Each line on the list opens the store's own search for it.                                                                                                    |
| `settings.groceries.stores.s_kaupat`, `.none`                              | S-kaupat / No store links                                                                                                                                                               |

Every string holds in its no-change case: "plan {amounts}" shows only when the person's words exist; "more" only when a tick or a removal lapsed; "You set" only when `setBefore` is set; "Start new list" only when something would go; "Left off" only when this list has such a line; the waiting line only when a tick waits. No string calls a list done, good or complete.

### f.5 Copy as text

`groceryText(list, t)` in `groceryFormat.ts`, from the cached list, with the screen's own formatters. Only lines not ticked, and never a line left off. Aisles in order, a blank line between them. One line per item: the name, then a colon and the amount line exactly as the screen reads it, uncut, when there is one.

```
Groceries, Mon 7 Dec to Sun 13 Dec

Fruit and vegetables
Persilja: 1 bunch · 20 g in all
Sipuli, punainen: 150 g more · 450 g in all

Dairy and eggs
Kananmuna: 6 × Medium piece · 360 g in all

Pantry
Oliiviöljy: 15 g + 1 tbsp · 28.5 g in all
Peruna: 1 bag · plan 2.05 kg
Suola: 1 tsp

Other
Tiskiaine
```

It goes through `navigator.clipboard.writeText` inside the press. The toast counts the lines copied.

### f.6 Settings

A **Groceries** section after Food names: **Store links**, a `SelectField` of S-kaupat and No store links, saved through `PATCH /users/me/settings` as the food-name language is, and dropping `["groceries"]`. It sits out of an assistant's reach with every other setting.

### f.7 The Activity sheet (G2)

`changeText` gains the seven cases, each with headline and lines from the summary: "Started a grocery list for 7 to 13 Dec" or "Set the grocery list to 7 to 13 Dec" (the device's short range, `formatWeekRange`, with the year only off the change's year), "Set Chili con carne to 2 batches", "Ticked 3 lines" or "Unticked 1 line" with their names, "Added Tiskiaine to the grocery list" with "Amount: 1 pullo" and "Aisle: Other" under it, "Changed Sipuli on the grocery list" with each field from what to what (left off and put back included), "Removed 2 lines from the grocery list", "Cleared the grocery list". A build that does not know them reads "Made a change", through the guard the gap's slice (a) shipped. Each case has a fixture in `changeTextFixtures.ts`, which `changeTextCoverage.test.ts` reads, and its variants in `groceryChangeText.test.ts`.

## g) Constraints and decisions

- **No inference.** The aisle comes from Fineli's classes and the person's moves, and the search words from a fixed string rule, never from a model.
- **No prices, no store data.** The app builds a link from the line's words and the chosen store. It calls no store. The link holds only the words, and `ExternalLink` opens it with `noopener noreferrer`, so the store learns nothing of the app's page either.
- **Figures come from foods.** The list holds no figures of energy or protein. Its grams come from the recipe lines. "More" is the difference of two of the app's own figures in one unit, which invents nothing.
- **The assistant gets what the screen gets.** `buildGroceryList` runs in the read service, and the tools select fields from its answer.
- **Planned is not eaten.** The list counts planned servings only, and says so in the recipes sheet.
- **No games.** Ticking the last line shows nothing special.
- **Module rules.** The backend's relative imports end in `.js`, the web's do not. `groceries.ts` in `packages/types` imports only `zod` and its siblings.
- **Overlays from the library.** Every sheet is a `FormSheet` or a `BottomSheet`. The clear is a `ConfirmDialog`. Date fields are `NativeDateInput`, the aisle a native `SelectField`.
- **One write rule, one exception.** Every write in the app fails at once offline, except a tick, which is kept on the device and sent later (e). The exception is named in `useTick`'s header comment beside the reason the rule exists.
- **No app-rules cap changes.** Instructions for using the grocery tools live in their tool and parameter descriptions.

### Rejected alternatives

| Option                                                                                  | Why not                                                                                                                                                                                                                                                                                                                                                                               |
| --------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| A stored snapshot with Build and Rebuild                                                | Three workarounds (section 1). The keyed overlay it needs to survive a rebuild is this design's whole store                                                                                                                                                                                                                                                                           |
| Several lists per user, one per range                                                   | Nobody shops two lists at once, a picker of lists is one more screen, and "the list" is what the assistant and the person both mean                                                                                                                                                                                                                                                   |
| Ticks per device in local storage                                                       | FR-GROC-07 asks for ticks across devices                                                                                                                                                                                                                                                                                                                                              |
| Merging by name, as the earlier app did (`category::name`)                              | Lines point at foods now. Two recipes that say "sipuli" and "Sipuli, keltasipuli" for one food merge by id, and two foods with one name stay apart                                                                                                                                                                                                                                    |
| Adding every unit into grams                                                            | "7 cloves" and "2 cans" are how those are bought. The grams in all are kept beside them                                                                                                                                                                                                                                                                                               |
| Converting spoons into millilitres                                                      | "1 tbsp + 2 tsp" reads better for spices than "25 ml". Only g with kg, ml with dl, l and Fineli's dl, and Fineli's spoons with written spoons convert                                                                                                                                                                                                                                 |
| An aisle column on the recipe line (the recipes design's sketch)                        | Adds a list field to the editor, and two recipes' "Salt" could disagree. A choice by key moves it once (c.5)                                                                                                                                                                                                                                                                          |
| Open Food Facts categories for kept products                                            | Not stored today. It would need a new lookup of every kept product and a second mapping. Other, then a remembered move, is one press per product, once                                                                                                                                                                                                                                |
| A batch count stored as a difference from the plan ("one extra")                        | A difference changes the number the person set without a word when the plan changes. Going back to the plan's count with a note says what happened                                                                                                                                                                                                                                    |
| A batch count or tick that holds only while the plan is unchanged                       | The first draft. Eating one planned serving brought a dish the person said they had back onto the list                                                                                                                                                                                                                                                                                |
| A tick that compares the line's totals                                                  | A drop in one recipe hides a rise in another: eat, then fill, and the new dish's onion counts as bought (c.7, case 6)                                                                                                                                                                                                                                                                 |
| A tick that compares per recipe without the days it saw                                 | The same recipe planned again next week, after an overlapping move, counts as bought (c.7, case 7)                                                                                                                                                                                                                                                                                    |
| A tick compared per recipe and per day                                                  | It lapses on every move of a serving between days, inside the days seen as well as across their edge, and asks to buy the same batch twice. Days count only where the tick did not cover them, so only a move across that edge lapses (c.3, known false lapses)                                                                                                                       |
| A days move that adds days and drops days starts a new list                             | The review's option (b). It throws away every tick when the person moves the list by a day, and the per-recipe rule already brings back exactly what the added days need                                                                                                                                                                                                              |
| A separate seen column for removals                                                     | A line is ticked or removed, never both. One `state` and one `seen` hold either                                                                                                                                                                                                                                                                                                       |
| A Removed section with Put back, now                                                    | Deferred: a removal lapses when the plan needs more, so a removed line comes back when it matters. The toast's Undo covers a slip                                                                                                                                                                                                                                                     |
| Recipe rows with steppers above the aisles                                              | Five recipes push the list 320 px down, and the start of the aisles moves from week to week (0.19)                                                                                                                                                                                                                                                                                    |
| Swipe to tick or remove                                                                 | No swipe row in the component library, as the rows design settled. A press ticks, and **⋯** holds the rest                                                                                                                                                                                                                                                                            |
| TanStack's persister for the waiting ticks (`persistQueryClient` with paused mutations) | It persists each mutation, so ten presses on one line replay as ten, and it needs `setMutationDefaults` for every mutation to resume, a second package, and filters to keep the query cache out of storage until offline reading is built. The outbox holds one value per line, about 100 lines of code, keyed by user and list. A deliberate small exception to "prefer the library" |
| Dropping a waiting tick after 10 minutes                                                | The first draft. It unticked the row with only a toast, and a shopper with the phone in a pocket would buy the line again                                                                                                                                                                                                                                                             |
| Left-off lines listed in Settings                                                       | Settings would need its own read and would list names this list does not have. The list's end shows exactly the lines it hides, next to the list they are hidden from                                                                                                                                                                                                                 |
| A two-Fineli-id rule for tap water                                                      | Water also comes as a line not counted (`appRules.ts` rule 8 tells an assistant to enter it so), which no id rule catches. Leaving off covers both, and salt-type staples too                                                                                                                                                                                                         |
| Raising the app rules' caps                                                             | The grocery section fits under the `APP_RULES` cap. The tool instructions belong in the tool descriptions, which no cap counts and every assistant reads at the call                                                                                                                                                                                                                  |
| `get_grocery_list` computing in the tool                                                | Tools compute nothing                                                                                                                                                                                                                                                                                                                                                                 |
| One write tool with an operation field                                                  | The house pattern is one tool per change, with one record action each. A tool per change is also easier for an assistant to read                                                                                                                                                                                                                                                      |

### Non-questions

- Settled by FR-GROC-02 and the pivot plan (2026-11-10): whole recipes by default, adjustable per recipe. Suggestions and day entries stay in servings.
- Settled by the recipes design: a recipe's servings and a batch's yield are whole numbers, written units come from a fixed list, entries from a batch are left off the list.
- Settled by "no prices": nothing on the list costs anything.
- Settled by the rows design: no swipe rows, no kind glyph on lines that are not entries or library items.
- Settled by NFR-UX-05: sheets, dialogs and selects come from the wrappers.
- Settled by the orchestrator for this revision: the store link stays on the row (B1), ticks are persisted and replayed (B3), Removed is deferred (B4), the assistant may tick and clear (B5), no cap rises.

## h) Open questions and risks

1. Planned food entries could join the list (0.2).
   > **Assumption:** recipes only, as FR-GROC-01 says. Flip: one branch in the read and in `buildGroceryList`.
2. The store choice offers "No store links" though only S-kaupat exists (0.12). Not asked for.
   > **Assumption:** offered. Flip: the Settings row goes, the column stays.
3. Aisle moves are remembered per food and per name across lists (0.10). Not asked for.
   > **Assumption:** remembered. Flip: store the aisle on the mark, and Clear takes it.
4. Ticks are kept on the device across a closed app and replayed (0.16). Not asked for in this form.
   > **Assumption:** built. Flip: memory only, with the "Keep the app open." line always shown while ticks wait.
5. Lines left off this and later lists (0.21). Not asked for.
   > **Assumption:** built, put back from the list's end. Flip: the ninth value, the checkbox and the disclosure go.
6. Waiting ticks go on sign-out (0.25).
   > **Assumption:** they go. Flip: keep them under the user's id and replay at the next sign-in.
7. The list covers at most 14 days (0.26). Not in the requirements.
   > **Assumption:** 14, the gap's fill limit. Flip: one constant and one CHECK.
8. The assistant's tools merge before the screen (0.27).
   > **Assumption:** accepted, for one user whose assistant acts on his word. Flip: swap G2 and G3a.
9. A person's own name for a food could be remembered across lists, like its aisle, so a weak search word is fixed once.
   > **Assumption:** not now. The own name is per list, as FR-GROC-06 says "change any line". A second remembered value would go in `grocery_choices` with its own column.
10. Whether S-kaupat search pages keep their address. Checked once, 2026-12-05.
    > **Assumption:** they do. `storeSearchUrl` is one function, and its test pins the address.

**Risks.**

> **Risk: no list offline.** Opening the app with no connection shows "The list needs a connection.", even in the shop, even though the device still holds its waiting ticks. Reading the list offline is "Later" in the requirements, and this design does not build it. It is the natural next step: TanStack's query persister for `["groceries"]` alone, restored on start, with the outbox drawn over it. The outbox already keys by user and list, so it needs no change then. It goes to `TODO.md` as a proposal for Artur.

> **Risk:** the live database's Fineli foods have no classes until the import runs again, so every Fineli line reads Other until then. The hand-over in (j) runs `fineli:import` right after G1 deploys. `differs()` must compare the classes, or the re-run changes nothing: G1's test pins it. If the release Artur holds lacks the class columns, the import still runs and the aisles stay Other: the report's per-aisle count says so at once.

> **Risk:** the role check. G1 creates five tables, the first owned objects since the move to the managed database. G1 merges only with the answer on record, and its custom owner migration covers `schema_admin` and its members.

> **Risk:** the migration numbering race with the gap's slice (c), for both G1 and G2. Whichever merges second regenerates (c.6), and `migrations.test.ts` fails if G1's owner migration is lost or out of place.

> **Risk:** the outbox is the one piece of client state that races with reads and outlives the app. Its tests drive a read that started before a tick and lands after it, a tick that waits through an offline spell, two quick presses on one line, a 409 on replay, a reload with waiting ticks, a second user's tree, sign-out, and a `localStorage` that throws. Each is run against the code without the outbox first and must fail there. The ui-validator kills and reopens the installed app mid-shop on a real phone when one is reachable.

> **Risk:** `getGroceryList` reads recipes with their lines on every tab open, and `moreToBuy` runs per marked line. At tens of recipes and lines this is a few milliseconds. The tick path answers 204 and reads only the list's keys.

> **Risk:** shared files with work in flight: `messages/en.json` (row marks, batch reset, the gap's slices), `settings/_components/changeText.ts` and its coverage test (the gap's slice (c)), `appRules.ts` and its test (the gap's slice (c)), `ASSISTANT_CHANGE_ACTIONS` (the gap's slice (c)), `invalidation.ts`, `AuthContext.tsx`. Every slice rebases on master before review. No cross-file refactor rides along.

> **Risk:** iOS opens `target="_blank"` from an installed app in a browser sheet, and S-kaupat may open its own app. Either way the person comes back by closing it, and waiting ticks survive if iOS reclaims the app meanwhile. The ui-validator checks it on a real iPhone if one is reachable; Artur judges it after the merge.

**Dependencies.** G3a needs `feat/full-bleed-rows` merged (the row primitives). G1 and G2 do not. G1 needs the role check on record.

## i) Docs

- **New feature doc** `docs/features/groceries.md`, from `docs/_templates/feature.md`, title "Grocery list". In detail: the list and its days; what the list is built from; whole batches; lines and how amounts add; aisles and lines left off; ticks, removals and "holds until the plan needs more"; changing and adding; the store link; copying; clearing. How it works: `buildGroceryList` in code, the reads and writes, ticks on a weak connection (the outbox), the API, the data, known gaps (a recipe that leaves the plan and comes back revives its old count and ticks; the three known false lapses of c.3; after a spell offline, the last press to reach the server wins; the principle "When the app cannot know whether what was bought is still there, it asks again."; Other for own foods and products; weak search words for averaged Fineli foods; no offline reading; no Removed section). Where it appears: the Groceries page, Settings, Activity.
- **New page doc** `docs/app/groceries.md`, from `docs/_templates/page.md`: the tab, its states, layout, sheets, what holds still, data and refresh.
- **Catalog** `docs/features.md`: a new `## Groceries` section after The gap, with the line: "**[Grocery list](features/groceries.md)**: one list over the days a person picks, gathered from the recipes planned on them in whole batches, merged by food into lines by aisle, each linking to the store's own search, with ticks every device reads that hold until the plan needs more, the person's own items and changes, lines left off for good, a copy as text and Clear. A connected assistant reads and changes it too." The Pages list gains "**[Groceries](app/groceries.md)**: the list, ticked off in the shop, with its days, recipes and changes." The Connected AI line names the grocery list. The Settings page line names the store.
- **Other feature docs**: `foods.md` (Fineli's classes, the importer columns and report, the aisle they give), `recipes.md` (Where it appears: the list), `connected-ai.md` (the eight tools, the record's seven actions, the count of write tools, reach), `days.md` (no change of rule; no edit). The app rules re-stamp `groceries.md`, `foods.md`, `recipes.md` and `connected-ai.md` in the slices that change them.
- **Page docs**: `shell.md` (Groceries no longer says "Nothing here yet."), `settings.md` (Store links, Activity's new lines).
- **Link map** `docs/design/link-map.md`, a new `## Groceries` area after The gap:

  | Concept                                          | Home                                                | Heading                           |
  | ------------------------------------------------ | --------------------------------------------------- | --------------------------------- |
  | the grocery list, its days, a new list           | `features/groceries.md#the-list-and-its-days`       | `### The list and its days`       |
  | what the list is built from                      | `features/groceries.md#what-the-list-is-built-from` | `### What the list is built from` |
  | whole batches, the batch count                   | `features/groceries.md#whole-batches`               | `### Whole batches`               |
  | a line, merging, units, grams in all             | `features/groceries.md#lines-and-amounts`           | `### Lines and amounts`           |
  | aisles, Fineli classes, moving a line, left off  | `features/groceries.md#aisles`                      | `### Aisles`                      |
  | ticks, removals, holds until the plan needs more | `features/groceries.md#ticks`                       | `### Ticks`                       |
  | store links, search words, the store setting     | `features/groceries.md#store-links`                 | `### Store links`                 |
  | `buildGroceryList`, the list in code             | `features/groceries.md#the-list-in-code`            | `### The list in code`            |
  | the tick outbox, ticks on a weak connection      | `features/groceries.md#ticks-on-a-weak-connection`  | `### Ticks on a weak connection`  |
  | the Groceries tab                                | `app/groceries.md`                                  | Doc                               |

- **READMEs**: `apps/backend/README.md` (routes, the services), `apps/web/README.md` (the groceries components and the outbox, the one write that waits for a connection), `packages/types/README.md` (`groceries.ts`).
- **`TODO.md`**, in G1: the requirement wordings of section 1 (needs Artur); the forks of section 0 as one item listing each choice and its other way (needs Artur); offline reading of the list as the next step (needs Artur); Open Food Facts categories (ready to pick up when Other annoys). In G3b: the Removed section with Put back, deferred (known gap deliberately unbuilt, with its cost from 0.18).
- `docs/design/salvage/`: the files G1 and G3 lift are deleted there, and the salvage README's rows for them go, in the slice that lifts them.

### What is lifted from the salvage, file by file

| Parked file                      | What happens                                                                                                                                                                                                                                                                                                                                                                                  | Slice         |
| -------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ------------- |
| `grocery/shoppingList.ts`        | **Adapted**, its rules kept: one merged line per key, contributors listed side by side and joined with " + ", groups in the aisle order, names sorted in Finnish order. **Left**: the `State` input, the merge by `category::name`, staples and their suppression, and `buildShoppingListByRecipe` (the saved-list hand-off per recipe). Rebuilt as `buildGroceryList`                        | G1            |
| `grocery/shoppingList.test.ts`   | **Adapted**: the cases on merging, side-by-side units, aisle order, Finnish sort and empty aisles are ported to Jest on the new input. The staple and suppression cases (about half of its 32) are left                                                                                                                                                                                       | G1            |
| `grocery/categories.ts`          | **Adapted**: the eight ids and their order become `GROCERY_AISLES`. The Finnish labels are left. English labels go to the catalog                                                                                                                                                                                                                                                             | G1, G3a       |
| `grocery/shared-state.ts`        | **Lifted** in part: `AisleCategorySchema`'s list becomes `GroceryAisleSchema`. Everything else is left                                                                                                                                                                                                                                                                                        | G1            |
| `grocery/shared-index.ts`        | **Left**. Reference only                                                                                                                                                                                                                                                                                                                                                                      | G1 deletes it |
| `grocery/skaupat.ts`             | **Lifted**: `skaupatSearchUrl` becomes the `s_kaupat` case of `storeSearchUrl`. `SKAUPAT_TAB_NAME` is left: `ExternalLink` opens a fresh tab each time                                                                                                                                                                                                                                        | G1            |
| `grocery/useShoppingListUrls.ts` | **Left**: per-section saved S-kaupat list links in local storage, with `window.prompt`. No requirement asks for them                                                                                                                                                                                                                                                                          | G1 deletes it |
| `amount/amount.ts` and its test  | **Adapted in idea only**: `COUNTABLE_UNITS` and rounding up already live in `packages/types/src/recipes.ts`. `scaleAmount` is not needed, since batches are whole numbers and every amount is multiplied by an integer. `formatShoppingAmount`'s rule (round up counts, two decimals otherwise) is kept in `groceryFormat.ts`. Its other users (step 3) decide when to delete the parked copy | G1            |
| `canonicalisation/*`             | **Left** for this step. Their rules (brand prefixes off, "X tai Y" merged, duplicates collapsed) already sit in the app rules for importing recipes. The list needs none: lines merge by food id                                                                                                                                                                                              |               |

## j) Implementation plan

Four slices, in the order G1, G2, G3a, G3b. Each merges on its own and leaves the app usable. Backend and MCP first. Every agent step is logged in `logs.txt`, before and after.

**The assistant before the screen.** G2 can merge before G3a. For some hours, perhaps a day, an assistant can then build and tick a list that the Groceries tab does not show yet, and Activity records changes to a list the person cannot open. This is accepted: there is one user, and his assistant acts only on his word, so the list it makes is the one he asked it for. He can read it through his assistant until G3a lands.

**Size, recounted after this revision.** Five tables (lists, batches, marks, items, choices), each holding something distinct the person did. Eight grocery routes. Eight tools: one read and seven writes. Seven record actions. Cut from the first draft: the Removed section, the put-back route and tool, `counts`, the cap rises, the choices table's food key and its two partial indexes, and the ten-minute drop of waiting ticks.

### Slice G1: the list on the server. `feat/grocery-list-backend`

Can start now. Needs the role check on record before it merges.

- `packages/types/src/groceries.ts` and `__tests__/groceries.test.ts`; `errors.ts`; `auth.ts` (`groceryStore` with its default in `MeSchema`, accepted alone in `SettingsBodySchema`); `index.ts` exports. **No change to `assistantChanges.ts`.**
- `apps/backend/src/db/schema/groceries.ts`, `foods.ts`, `users.ts`, `index.ts`; the generated migration and its snapshot; the custom `grocery_owner` migration (c.6).
- `db/__tests__/support/seedOneOfEach.ts`: one row in each of the five tables, so `userCascade.db.test.ts` reaches them.
- `services/groceryRows.ts`, `services/reads/groceries.ts`, `services/writes/groceries.ts`, `services/writes/settings.ts`; `routes/groceries.ts`, `routes/index.ts`, `routes/users.ts`.
- `scripts/fineliImport/readRelease.ts`, `applyRelease.ts` (`differs()` compares both classes), `report.ts` (foods given a class; foods and recipe uses per aisle), their tests on the fixtures, which already carry `IGCLASS` and `FUCLASS`.
- `mcp/appRules.ts`: section 11's sentence "The grocery list is not in the app yet." becomes "The grocery list is not open to connections yet.", true until G2, and its Sources line names `groceries.md`. `appRules.test.ts` requires every feature doc to be named in some section's Sources. Stamps for `groceries.md` and `foods.md`.
- Tests:
  - `groceries.test.ts`, pure, with the owner-facing examples as invariants, and the wrong values each must never show:
    - Olive oil 15 g (no words) and 13.5 g written "1 tbsp": `15 g + 1 tbsp · 28.5 g in all`. Never "28.5 g" alone, never "16 g", never "15 g + 13.5 g".
    - Chili for 4, planned 2 + 2 + 1.5 servings on three days: 2 batches, buys 8, its 300 g of onion reads 600 g. Never 3 batches (rounded up per entry), never 412.5 g (scaled by 5.5 / 4).
    - Garlic "2 cloves" (10 g) in Chili at 2 batches and "3 cloves" (15 g) in Lohikeitto at 1: `7 cloves · 35 g in all`.
    - Crushed tomato "0.5 can" (200 g) and "1 can" (400 g): `2 cans · 600 g in all`. Never "1.5 cans".
    - Potato 800 g at 2 batches and 450 g: `2.05 kg`. 1234.5 g reads `1.23 kg`, never "1234.5 g".
    - Milk "2 dl" (206 g) and "150 ml" (154.5 g): `3.5 dl · 360.5 g in all`.
    - Milk as Fineli's "2 × Decilitre" (206 g) and written "150 ml" (154.5 g): `3.5 dl · 360.5 g in all`. Never "150 ml + 2 × Decilitre". Fineli's "1 × Tablespoon" and a written "1 tbsp": `2 tbsp`.
    - Eggs as 4 × Medium piece (240 g) and 2 × Medium piece (120 g): `6 × Medium piece · 360 g in all`.
    - "Salt" not counted with "1 tsp", and "salt" not counted with no words: one line "Salt", `1 tsp`.
    - A written "400 g" on a line whose grams say 410: reads `410 g`.
    - A recipe at 0 batches contributes nothing, and a food only it needs leaves the list.
    - The stepper's bound: a 1-serving recipe planned twice a day for 14 days gives `planBatches` 28, and 27 and 100 are accepted, 101 refused.
    - **Batch count, then plan** (c.7, cases 1 to 4): Chili planned 5.5 (plan 2), set to 3 with seen 5.5. Thursday's 1.5 marked eaten, planned 4: still 3, `setBefore` null. Never 1. 2.5 more planned inside the days, planned 6.5: 2 (the plan's), `setBefore` 3. Never 3. Planned back to 5.5: 3 again. Set to 0 over 7 to 13, days moved to 11 to 17 with chili planned 14 to 17: the plan's 1, `setBefore` 0. Never 0.
    - **Ticks, one recipe**: onion ticked at Chili 300 g; Lohikeitto adds 150 g: not ticked, `more` 150 g, reads `150 g more · 450 g in all`. Never "450 g · ticked at 300 g", never "450 g more". Lohikeitto goes: ticked again. Chili falls to 200 g: still ticked.
    - **Eat, then fill** (c.7, case 6): onion ticked at Chili 600 g; Chili falls to 300 g; Sipulikeitto adds 150 g: not ticked, `150 g more · 450 g in all`. Never ticked (the totals rule).
    - **Days moved from one week to the next** (c.7, case 7): list 7 to 13, onion ticked at Chili 300 g and Keitto 300 g; days moved to 11 to 17 with Chili planned 14 to 16 and Keitto 11 to 13: not ticked, `300 g more · 600 g in all`. Never ticked. And a serving moved from Tuesday to Thursday inside 7 to 13: still ticked. Never "300 g more".
    - **A known false lapse, on purpose** (c.7, case 24): seen over 7 to 13, list now 11 to 17, Chili's Friday 12 serving moved to Monday 15: not ticked, `300 g more`. A comment in the test says why: telling a moved serving from a new one needs history the design does not keep, and the rule errs toward buying more. Moved back to Friday: ticked again.
    - **The surplus and servings outside the days seen** (c.7, case 25): tomato "0.5 can" ticked over 7 to 13 with Chili on Fri 12; the list moves to 11 to 17 and Chili is planned again on Mon 15: not ticked, `1 can more`. Never still ticked. And the side effect, pinned with case 24's kind of comment: the serving moved from Fri 12 to Mon 15 lapses, `1 can more`.
    - A lapsed batch count equal to the plan's own count answers `setBefore` null. A "Salt" line with 51 recipes, most with no amounts, can be ticked and holds. A recipe on a line with no amounts that later gains one lapses the tick.
    - **Whole units and their surplus** (c.7, cases 10 and 11): tomato "0.5 can" ticked; another recipe, new to the line, adds "0.3 can": not ticked, `1 can more · 1 can in all` (never still ticked). Adds "0.8 can": `1 can more · 2 cans in all`. **Case 23:** the same recipe grows to "0.8 can": still ticked, the surplus covering it.
    - **Removal** (c.7, case 12): onion removed at Chili 300 g; Lohikeitto adds 1 kg: the line is back in its aisle, not ticked, `1 kg more · 1.3 kg in all`. Without the addition it stays out of every aisle and out of `leftOff`.
    - **A batch raised after a tick** (c.7, case 21): onion ticked at 1 batch; Chili set to 2: not ticked, `300 g more · 600 g in all`.
    - A line with no amounts stays ticked whatever recipe joins it. A line with amounts lapses whenever a recipe new to it adds any amount.
    - Aisles: a choice beats the class, the class beats Other, a name not counted lands in Pantry, `off` moves a line to `leftOff` and out of every aisle, empty aisles are absent, names sort with å, ä and ö after z.
    - `fineliAisle` on every row of the committed import fixture, and on the measured top ingredients by class code.
    - `searchWordsOf` on the ten foods of the table in c.3, each pinned, never "Jauho", "Maito" or "Ruokaöljy keskiarvo"; "(arc)rahka, maustettu" gives "rahka"; two negative pins, where the rule keeps the first part: "Juusto, edam, 24 % rasvaa" gives "Juusto" and a name with no comma ("Sokeri") gives itself; "Ruokaöljy keskiarvo, …" gives "Ruokaöljy" with no trailing space; an own food's whole name; a changed name. `storeSearchUrl` pins the S-kaupat address and encodes "ä" and "&".
    - `groceryNameKey`: case and spaces fold, accents stay. Both key patterns accept and refuse the same strings in zod and in Postgres (the second half in the db suite).
  - `groceries.db.test.ts` on Postgres: which entries count (eaten, from a batch, a saved meal, a food, an estimate, a deleted recipe, a day outside the days); logging a batch that attaches planned entries takes them off the list; every write's refusal codes; a tick on an `f:` or `n:` key the plan does not hold now is stored, and judged by its `seen` when the line returns; a tick or a removal on an `h:` key of a deleted item stores nothing; the 501st mark is refused with `grocery_marks_too_many` and the 500 stay; Clear cascades; aisle choices and `off` survive Clear; another user's list, recipe and item ids are refused; deleting the account removes every grocery row.
  - Races, `groceryRaces.db.test.ts`: two devices tick one line, the last write stands; a list cleared while another device ticks answers `grocery_list_changed` to the tick and leaves no mark; two first creates on two devices make one list; moving the days on one device while the other changes a line; a batch count set while an entry of that recipe is added.
  - Routes, through Supertest: shapes, 204 on ticks, 201 against 200, `invalid_request` on bad bodies, a settings body with `groceryStore` alone accepted.
  - `auth.test.ts` in `packages/types`: a grant without `groceryStore` parses through `SessionGrantSchema` and `BrowserSessionSchema` and reads `s_kaupat`.
  - Importer: re-importing the same release into a catalogue without classes fills them, counting every Fineli food as updated; a second re-run changes nothing, counting every food as unchanged. The report prints the per-aisle counts for the fixture.
  - `migrations.db.test.ts` and the new `migrations.test.ts`: the CHECKs refuse a bad aisle, choice, store, key, state without seen and a removed item; the owner migration sits right after the tables' migration and names all five.
- Docs: `features/groceries.md` (all but the screen and the assistant), `foods.md`, `features.md`, link map rows, `apps/backend/README.md`, `packages/types/README.md`, salvage files and README rows, `TODO.md` (G1's items in (i)).
- **What Artur opens after G1.** Nothing on screen. The hand-over, numbered: (1) the role check, if the gap's slice (c) has not already put it on record; (2) the Fineli import on Fly from `docs/setup/fineli-import.md`, its dry run first, then the real run. What he should see: about every Fineli food counted as updated, a line with the number of foods given a class, and the count per aisle, with Other a small share. A second run should count them all as unchanged.

### Slice G2: the assistant. `feat/grocery-list-assistant`

After G1. Can start before the rows land.

- `packages/types/src/assistantChanges.ts`: the seven actions `grocery_list.days_set`, `grocery_list.cleared`, `grocery_list.batches_set`, `grocery_list.ticks_set`, `grocery_list.item_added`, `grocery_list.line_changed`, `grocery_list.lines_removed`, and `GroceryChangeSummarySchema`.
- The generated migration for the action CHECK (c.6), regenerated if the gap's slice (c) merges first.
- `services/writes/recorded/groceries.ts`: one recorded function per write, each locking the list row `FOR UPDATE` in its before-read as the service does, and deriving the summary from an actual diff (a tick on a line already ticked records nothing). `recordedSetGroceryDays` takes `userLock: "no key update"`, as `recordedRemoveTargets` does, because it can create the list. The others take `"key share"`.
- `mcp/tools/groceries.ts` (`get_grocery_list`), `mcp/tools/writes/groceries.ts` (`set_grocery_days`, `set_grocery_batches`, `tick_grocery_lines`, `add_grocery_item`, `change_grocery_line`, `remove_grocery_lines`, `clear_grocery_list`), `tools/index.ts`, `tools/writes/index.ts`. `set_grocery_days`, `tick_grocery_lines`, `change_grocery_line`, `remove_grocery_lines` and `clear_grocery_list` are marked destructive. The server makes every id. `remove_grocery_lines` removes only: putting a line back is the screen's Undo, and the Removed section with its tool is deferred. The instructions the first draft put in a write rule live in the descriptions:
  - every write's `listId`: "The list's id as get_grocery_list gave it. If the app answers that the list changed, read the list again before anything else."
  - `tick_grocery_lines`: "Ticks or unticks lines by their key. For each line, send seen as get_grocery_list gave it: the list's days and the line's sources. A tick then holds until the plan needs more of that line."
  - `seen`: "Copy it from get_grocery_list. Never build or change it."
  - `clear_grocery_list`: "Deletes the list with its ticks, changes and the items the person added, which cannot be undone. Aisle moves and lines left off stay."
  - `change_grocery_line`'s `leftOff`: "true leaves this food or name off every later list until it is put back; false puts it back."
- `mcp/appRules.ts`: a new section before "What this connection cannot see or do", `*(Sources: groceries.md)*`:

  > get_grocery_list answers the person's one grocery list: its days, each planned recipe with its servings planned and the whole batches bought, lines by aisle, and lines the person left off their lists. Planned servings count; eaten servings and servings from a logged batch do not, and saved meals, foods and estimates are never on it. A line's amounts are added per unit and set side by side, with a food's grams in all. Quote them as given. A tick, a removal or a batch count holds until the plan needs more; then more says what is still to buy. When the app cannot know whether what was bought is still there, it asks again. storeUrl opens the store's own search; the app knows no prices.

  Section 11's sentence goes, and its reach sentence reads "targets, days, foods, saved meals, recipes and grocery list". **`WRITE_RULES` and both caps stay as they are.** Stamps for `groceries.md` and `connected-ai.md`.

- `scripts/mcpSmoke`: `get_grocery_list` compared with `GET /groceries`, and one write leg (`add_grocery_item`, then its replay).
- Web: `changeText.ts` cases and their catalog lines (f.7), with a fixture per action in `changeTextFixtures.ts` and tests that render each action from a recorded summary. A user-visible change in Activity, so it goes through the ui-validator lightly.
- Tests: `groceryTools.db.test.ts` (each tool against its route, replays, a stale `listId` refused, records and their summaries, no record for a no-op, `set_grocery_days` creating a list under the user lock); registries; the write-tools list; `appRules.test.ts` with the caps unchanged; `importBoundary` unchanged and green.
- Docs: `connected-ai.md`, `groceries.md` (the assistant), `settings.md` (Activity), re-stamps.
- **What Artur opens after G2.** Ask his assistant to make the grocery list for next week and read it back, then to tick two lines. Settings, Connected AI, Activity shows each change with its lines. The Groceries tab still says "Nothing here yet." until G3a.

### Slice G3a: the list on screen. `feat/grocery-list-screen`

After G1 and `feat/full-bleed-rows`. Can be built in parallel with G2.

- `app/(app)/groceries/page.tsx`; `app/(app)/layout.tsx` (`TickOutboxProvider`); `contexts/AuthContext.tsx` (`endLocalSession` drops the stored ticks); `components/groceries/` `GroceriesTab`, `ListHead`, `RecipeChips` (chips open the recipes sheet read only: counts, no steppers yet), `AisleSection`, `GroceryLineRow`, `TickMark`, `LeftOffLines` (with Put back), `DaysSheet` (with the "Start new list" warning), `RecipesSheet`, `useGroceryList`, `useTick`, `TickOutboxProvider`, `tickOutbox.ts`, `groceryFormat.ts`, and the part of `useGroceryActions` that sets days and puts a line back; `lib/api/groceries.ts`, `queryKeys.ts`, `queryOptions.ts`, `invalidation.ts`; catalog.
- **Merges only when** the live API answers `GET /api/v1/groceries` without a token with 401, not 404 (one `curl` in the PR checklist), so G1's routes are live.
- Delivers: the no-list state, days with the new-list warning, the list by aisle, ticking that survives a closed app, the waiting line, store links, Copy as text, lines left off with Put back.
- Tests:
  - Every format against the G1 examples, through the real catalog, the lapsed forms included, and the copy text.
  - The across-state properties of f.2 that jsdom can see: row count, order, the `aria-checked` and text of every row before and after a tick, and the waiting line's room present with no words.
  - `useTick` and the outbox, each run against the code without the outbox first, which must fail: a read that started before a tick lands after it; a tick that waits offline, then goes out on `online`; two quick presses on one line send in order and replay as one; a timeout is retried and a 400 is not; a 409 drops that list's entries and toasts the count; a reload (a new provider) with stored ticks replays them; a second user's provider neither shows nor sends the first user's; sign-out removes the items; entries for two lists stay apart, and a 409 on one list drops only its entries; with no user id (an offline launch before renewal) the provider reads, replays and accepts nothing, and replays once the user arrives; two providers on one storage (two tabs) keep each other's entries and see them through the `storage` event; a throwing `localStorage` keeps entries in memory and shows "Keep the app open."; a waiting tick draws check and strike with the ring, a waiting untick an open circle with the ring.
  - `DaysSheet`: "Start new list" and its line shown only when the days share none and something would go; `describeFormSheetContract`.
  - A fake list built through `buildGroceryList`, never by hand; the clock pinned with a spy on `Date.now`.
- ui-validator: f.2's properties at 320, 375, 390 and 1280, both themes, measured in a production build; the longest lapsed line at 320 px; a tick under network throttling, offline then online, and offline then the app killed and reopened online, on a real phone when one is reachable.
- Docs: `docs/app/groceries.md`, `shell.md`, `groceries.md` (the screen, the outbox), `apps/web/README.md`.
- **What Artur opens after G3a.** The Groceries tab: **Choose days**, a week with planned recipes. Tick a line and watch nothing move. Turn on flight mode, tick two lines, and read "2 ticks not saved yet."; close the app, turn flight mode off, open the app again and see the ticks saved on his other device. Open a store link. Copy as text and paste it somewhere. Move the days to a week sharing none and read the warning before saving.

### Slice G3b: changing the list. `feat/grocery-list-changes`

After G3a.

- `RecipesSheet` steppers, `LineSheet` (name, amount, aisle, Leave off my lists), `AddItemSheet`, removal with its Undo toast, Clear with its `ConfirmDialog`, the rest of `useGroceryActions`; Settings' Store links row.
- Tests: each sheet runs `describeFormSheetContract`; Undo for a removed line and for a removed item; Leave off and its Undo, and the line in Left off afterwards; the Aisle field unavailable while Leave off is checked; the steppers' bounds at 0 and 100; Clear's body names what stays.
- ui-validator as in G3a, plus the sheets' stillness rules from `shell.md`.
- Docs: `docs/app/groceries.md`, `settings.md`, `groceries.md`; `TODO.md` gains the deferred Removed section and put back, under known gaps deliberately unbuilt.
- **What Artur opens after G3b.** Tap a chip and change a recipe's batches. **⋯** on a line: change its name, move it to another aisle, and see the move on the next list. **⋯** on Vesi: Leave off my lists, then find it under Left off at the list's end and put it back. Add item. Remove a line and Undo it. Clear the list. Settings, Groceries, Store links: No store links, and the arrows leave the rows.

### Order and agents

| Step | Agent                               | Invoked by                      | Slice | Done when                                                                                            |
| ---- | ----------------------------------- | ------------------------------- | ----- | ---------------------------------------------------------------------------------------------------- |
| 1    | backend-engineer                    | orchestrator                    | G1    | the examples, the c.7 cases and the races pass, migrations regenerated on master's tip, docs updated |
| 2    | validator                           | backend-engineer                | G1    | pass, then reviewer                                                                                  |
| 3    | reviewer                            | validator                       | G1    | pass                                                                                                 |
| 4    | documentation-specialist            | orchestrator                    | G1    | docs checker clean on the changed docs; then PR, merge after the role check                          |
| 5    | backend-engineer                    | orchestrator                    | G2    | tools, records, CHECK migration, rules, smoke; the web `changeText` cases                            |
| 6    | validator → ui-validator → reviewer | chain                           | G2    | pass                                                                                                 |
| 7    | documentation-specialist            | orchestrator                    | G2    | then PR                                                                                              |
| 8    | frontend-engineer                   | orchestrator, after rows merged | G3a   | f.2 and the outbox cases hold in tests                                                               |
| 9    | validator → ui-validator → reviewer | chain                           | G3a   | f.2 measured in a browser, the kill-and-reopen path on a real phone when reachable                   |
| 10   | documentation-specialist            | orchestrator                    | G3a   | then PR                                                                                              |
| 11   | frontend-engineer                   | orchestrator                    | G3b   |                                                                                                      |
| 12   | validator → ui-validator → reviewer | chain                           | G3b   |                                                                                                      |
| 13   | documentation-specialist            | orchestrator                    | G3b   | then PR; the pivot plan's step 8 marked done                                                         |

## Resolved defaults (orchestrator and architect, 2026-12-05, owner may veto)

- The list is computed from the plan on every read, with the person's changes stored by line (0.1).
- Only planned recipe servings count, not eaten ones and not those from a logged batch (0.2).
- A batch count holds until the plan needs more servings of that recipe, days the list did not have when it was set included (0.3). Rev 1.
- A tick holds until the plan needs more of its line, judged per recipe and against the days it saw; a recipe new to the line gives its full need, and a line with no amounts always holds. When the app cannot know whether what was bought is still there, it asks again. (0.4). Rev 2.
- Moving the list to days it shares none with starts a new list, said in the sheet first, in G3a (0.5). Rev 1 for the slice.
- After Clear there is no list until days are chosen (0.6).
- A food line reads words, portion counts or grams per unit, side by side, with the grams in all; Fineli's dl, tbsp and tsp portions convert first (0.7). Rev 1.
- Counted units and piece portions round up after adding (0.8).
- Eight fixed aisles in the earlier app's S-kaupat order (0.9).
- Fineli classes give an aisle; own foods and products start in Other; moves are remembered per food and name (0.10, 0.11).
- Settings offers S-kaupat or No store links (0.12).
- A Fineli food's store search uses a short word by a fixed rule, pinned for the ten most used foods (0.13). Rev 1.
- Copy as text copies the lines not ticked and not left off (0.14).
- A press on a line's body ticks it; the store link and ⋯ sit at its end (0.15).
- Ticks are kept on the device and replayed until confirmed or refused, with no time limit (0.16). Rev 1.
- The assistant may tick and clear; "ask first" stays in the server instructions and write rule 1 alone (0.17). Rev 2.
- No Removed section for now; a removal lapses like a tick and offers Undo (0.18). Rev 1.
- Batch counts show as a chip row opening a sheet (0.19).
- A deleted recipe still planned counts (0.20).
- A food or a name can be left off this and later lists, put back from the list's end (0.21). Rev 1.
- No app-rules cap changes; the gap's slice (c) owns its own overflow (0.22). Rev 1.
- A lapsed line reads "150 g more · 450 g in all", one line (0.23). Rev 1.
- Up to 100 batches of one recipe (0.24). Rev 1.
- Waiting ticks go on sign-out (0.25). Rev 1.
- The list spans 1 to 14 days (0.26).
- The assistant's tools may merge before the screen (0.27). Rev 1.

## Revision 1

What changed after design review 1, by the review's finding number, with the orchestrator's decisions.

- **A1.** A batch count holds until the plan needs more servings, not only while the plan is unchanged. The count also stores the list's days it saw, because without them a frozen pot set to 0 hid next week's same recipe after an overlapping move (c.7, case 4). The review did not name this second half.
- **A2.** Option (a): a tick stores each recipe's amounts and the days it saw. Per recipe alone still missed the same recipe planned again on added days (c.7, case 7), so a recipe planned outside the seen days counts its outside servings as their own batches. A rounding surplus of whole units is subtracted (narrowed in Revision 2 to growth of recipes already seen). Both walk-throughs are worked examples (c.7, cases 6 and 7) and G1 tests.
- **A3.** A lapsed line leads with what is still to buy, "150 g more · 450 g in all", and "plan" replaces "in all" when the person typed their own amount. The amount line is one line, cut at the row's width.
- **A4.** A removal lapses by the same rule, sharing one `state` and one `seen` with ticks. The Removed section and put back are deferred to `TODO.md` in G3b, and FR-GROC-06's proposed wording drops "put a removed line back".
- **A5.** The record's actions and their CHECK move to G2 with a small migration of their own. G1 adds none.
- **A6.** `MeSchema` gives `groceryStore` a default, so a new web parses an old server's grant, and the settings body accepts it alone. Both deploy directions are stated in (d).
- **A7.** `differs()` is named and compares the classes. A test pins that a re-run of the same release fills them and a second re-run changes nothing.
- **A8 and B3.** Waiting ticks are kept in the device's storage per user and list and replayed with no time limit. `useTick` is built on `useFavourite`'s pattern, and (e) states each difference and why the house rule's reason does not apply. Retry includes timeouts. The query refetches on reconnect. A line, not a toast, counts waiting ticks. Sign-out, a cleared or replaced list, and storage that is unavailable are each defined.
- **A9.** A waiting tick draws its requested state in full with a dashed ring.
- **A10.** The amount line is one line, so the row's height holds; tested at 320 px.
- **A11.** Fineli's decilitre, tablespoon and teaspoon portions convert before adding.
- **A12.** The batch cap is 100.
- **A13.** No cap rises. The first draft's rule 11 moved into tool and parameter descriptions. 0.22 now files the overflow with the gap's slice (c).
- **A14.** The owner block is its own custom migration, and a test keeps it in place.
- **A15.** The new-list warning ships with the days sheet in G3a. The order stays G1, G2, G3a, G3b, and (j) says why the assistant may come first. `seedOneOfEach.ts` is in G1. The recorded `setGroceryDays` takes `userLock: "no key update"`.
- **A16.** FR-GROC-03 and 05 are cut back to behaviour. FR-GROC-02 and 07 read "holds until the plan needs more".
- **A17.** The search-word rule drops "keskiarvo" and prefers a one-word compound that ends in the first part. The ten most used foods are pinned.
- **A18.** The importer's report counts foods and recipe uses per aisle. The earlier 0.6 % is stated as a one-off.
- **A19.** The nits: the row primitive names checked against the rows branch, to be taken from `shell.md` once merged; `z.uuid()` and a `https://` type for `storeUrl`; the key and text schemas defined once, the key pattern shared with the CHECKs; the route drops the tick service's changed keys; no comparison with tags; eggs at 240 g and 120 g; the copy text uses the screen's own amount line; `counts` dropped; the recipes sheet's wording ("0 batches", "servings" in both places); "The list changed. It now shows as it is."; "This list's ticks, changes and items go."; "Kept for later lists." under Aisle; a tick on a removed item's key is skipped, so Undo brings back no stray tick.
- **B1.** The store link stays on the row.
- **B2.** "Leave off my lists" per food or name, a ninth value in the choices table, put back from "Left off" at the list's end. Clear forgets neither left-off lines nor aisle moves.
- **B4.** Deferred, as A4 says.
- **B5.** The assistant may tick and clear. The write tools are covered by the server's instructions and the first write rule, which tell an assistant to propose and wait for a yes. (Revision 2 removed the repeat from two tool descriptions.)
- **C.** Size recounted in (j). The choices table keys by one text column, as the review suggested.

## Revision 2

What changed after design review 2, by its finding number, with the orchestrator's decisions. Review 2 approved the design for G1 to start.

- **1.** One tick rule, stated once, on one principle: "When the app cannot know whether what was bought is still there, it asks again." A recipe new to a line gives its full need; the rounding surplus is credited only against growth of recipes already seen, `more = ceil(x_new + max(0, x_seen − slack))`. A line with no amounts always holds. The principle now stands at the top, in 0.4, c.3, the tests, the resolved defaults, the feature doc's contents and the proposed FR-GROC-07 wording. Case 10 reads "1 can more · 1 can in all", and case 23 pins growth within the surplus.
- **2.** The days-seen rule stays. c.3 lists its three known false lapses (a serving moved across the edge, a shared pot across the edge, shrink then tick then grow), each erring toward buying more. The edge move is a deliberate G1 test and case 24. The rejected per-day alternative now says it lapses on every move. The line sheet names what asks more and why, with four strings in f.4.
- **3.** Marks for `f:` and `n:` keys are stored whatever the plan holds now; only an `h:` key whose item does not exist is skipped. A list holds at most 500 marks, refused with `grocery_marks_too_many`. Case 20 and the db tests follow.
- **4.** The outbox keeps entries per list (`{ [listId]: entries }`), stores one item per line so two tabs never overwrite each other, listens for `storage`, is inert until a user id exists (the offline launch through `AuthGuard`), states that the last press to reach the server wins after a spell offline, and notes that an involuntary session end also drops waiting ticks.
- **5.** The waiting line's four forms are given exactly, fit one line at 320 px in 14 px type, and are tested there with a count of 100 in both modes. The memory-only form is now "Keep the app open."
- **6.** "Ask first" is dropped from both tool descriptions; it lives once, in the server instructions and write rule 1. `clear_grocery_list` keeps "which cannot be undone". 0.17, B5 and the resolved defaults follow.
- **7.** Section d no longer describes a 404 window: G3a changes only the web, and merges only when the live API answers `GET /api/v1/groceries` without a token with 401.
- **8.** Search words: "trim and collapse spaces" after dropping "keskiarvo", and two negative pins ("Juusto, edam, …" and a name with no comma).
- **9.** `migrations.test.ts` is named as new, and the custom step's command is `pnpm --filter @hovimestari/backend db:generate --custom --name grocery_owner`.
- **10.** c.7's opening now says no stored change applies to another line or survives Clear, with dormant marks named. FR-GROC-06's proposed wording reads "off this and later lists".

## Revision 3

What changed after G1's validation and review, with the orchestrator's decisions.

- **The surplus and servings outside the days seen.** c.3's formula and prose disagreed: the formula set the whole-unit surplus against all of `x_seen`, servings outside the days seen included, and so held a tick the prose said must lapse. The prose wins. `more = ceil(x_new + x_outside + max(0, growth − slack))`, where the surplus is credited only against growth, inside the days seen, of recipes already seen. Case 25 pins it. Side effect: a whole-unit serving moved across the edge of the days seen now lapses, a fourth known false lapse, erring toward buying more.
- **Bodies bounded to what the tables hold.** A batch count's `seen` and a tick's `seen` both cover 1 to 14 days, the last on or after the first. `seen.planned` is above 0, at most 99999.99 and has at most two decimals (`numeric(7,2)`). Anything else is `invalid_request`, never a 500.
- **Keys take the canonical UUID shape**, `[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}`, in zod and in the CHECKs. Migration 0013 was regenerated (it was not live), `0014_grocery_owner` right after it.
- **A tick's `seen` and many recipes.** Recipes that give a line no amounts are left out of a stored `seen`, and `moreToBuy` treats a recipe seen with no amounts as not seen. They cannot cause a lapse, and once one gives an amount it lapses the tick as a recipe new to the line. Every c.7 case and "a line with no amounts always holds" are unchanged. The cap on recipes in one `seen` rises from 50 to 200. Recipe ids are stored in lower case.
- **`more` is `{ amounts }`.** Its `gramsTenths` was always null, because grams are never tested.
- **`setBefore` is null when it equals the plan's count**, so the screen never says "You set 2" beside ×2.
- **Fineli portions sort by `GROCERY_FINELI_UNITS`, not by label.** The server holds no portion labels, and a fixed order is stable across languages.
- **One known miss, stated.** c.3 claimed the false outcomes never err toward a miss. One does: a serving eaten and the recipe planned again inside the days seen holds the tick, though what was bought is eaten. The rule stays. A pure test pins it as a known gap, and `TODO.md` asks Artur about counting an eaten serving after the tick as used up.
- **The custom migration command takes no `--`.** `pnpm --filter @hovimestari/backend db:generate --custom --name grocery_owner`. With `--`, drizzle-kit 0.31 stops with "Unrecognized options for command 'generate': --".

## Revision 4

What G2 settled, after its validation, review and browser check, with the orchestrator's decisions. The rule behind them: nothing is recorded without a change the list shows. Two writes store without a record, by design: a tick or a removal on a key the list does not show (a dormant mark), and a lapsed mark sent again with the same outgrown `seen`, which is rewritten with the same `seen` and a new `state_at` while the list shows the same `more`.

- **The read's `seen`.** `get_grocery_list` answers the route's list with each line's `sources` renamed to `seen`, `{ from, to, recipes: [{ recipeId, amounts }] }`, the shape a tick and a removal send, and a `seen` on each recipe, `{ planned, from, to }`, the shape a batch count sends. The assistant copies it and never builds it. A line's recipe names are in the list's `recipes`, which the tool description says.
- **Every write answers the list**, under `groceries`, as `get_grocery_list` reads it, a tick included, though the REST tick answers 204.
- **Clear with a stale id** answers `unchanged` and records nothing, as DELETE answers 204. The answer shows the list there is now. It is the one grocery write that never answers `grocery_list_changed`.
- **Tick detection.** `setGroceryTicks` answers the keys whose tick changed: a tick where there was none, a lapsed tick sent again, a tick taken away. A tick on a line that shows ticked keeps the stored `seen`, so a held tick sent again stores nothing and records nothing. Telling a held tick from a lapsed one builds the list, only when a sent key already has a tick.
- **A removal of a left-off line is skipped**, in the service, so REST and the tool agree. A left-off line is on no list, and putting it back brings it back.
- **A tick on a removed line** turns the mark to ticked and brings the line back ticked. The record is decided by what the list shows after the write, so it reads "Ticked 1 line" with the line's name.
- **An added item's details** read "Amount: 1 pullo" and "Aisle: Other", labelled as a changed line's fields are.
- **`WRITE_RULES`** names the grocery list among what a writing key can change. Both caps hold.
- **Removals are held as ticks are.** `setGroceryRemovals` keeps the stored `seen` of a removal the list shows holding (the line is off the list, or a dormant key) and replaces only a lapsed one. One helper, `heldMarks`, answers which stored marks of a state hold for both writes: a mark has lapsed when its line, in an aisle or left off, shows a `more`. A re-removal with a larger `seen` no longer hides a line the first removal would bring back, and one with an older, smaller `seen` no longer brings a hidden line back under "unchanged". The REST route behaves the same, since it calls the same service.
- **A change is counted by what the list shows.** The recorded tick and the recorded removal record each line whose shown state differs before and after the write: where it sits (an aisle, removed, left off), whether it is ticked, and its `more`. A tick or a removal sent with a `seen` the plan has outgrown lapses at once and gives the line a `more`, so it is recorded under the call's own action ("Ticked 1 line", "Removed 1 line") with the line's name, and the tool answers `changed`. It is not refused: the tool calls the service the screen's route calls and gets what the screen gets. An untick of a lapsed tick takes away the line's `more`, so it is recorded too. A tick or a removal on a key the list does not show at all still stores a dormant mark and records nothing, filed in `TODO.md` under known gaps.

## Revision 5

What changed after G3a's validation, browser check and review, with the orchestrator's decisions.

- **The waiting cue shows only while a press is held back.** The dashed ring, the row's "Waiting for a connection." description, and the count in the waiting line with its `role="status"` announcement show while a press's send is paused because the browser is offline, or after a send failed and the press waits to be tried again. A press whose first send is on its way shows its requested state with no cue. Why: the cue flashed on every online tick for one round trip, a screen reader heard "1 tick not saved yet." each time, and the row said "Waiting for a connection." while one existed. The waiting line keeps its reserved room either way. The outbox marks such an entry `stalled`. Once stalled, an entry keeps the cue until the server answers it or a new press replaces it, so the cue does not flicker on the way back online. A press from another tab is stalled when this device is offline. The days sheet's new-list warning still counts every unconfirmed press, stalled or not.
- **A superseded press is not sent.** Each press stays its own mutation in the line's scope, so the order holds, and each checks before sending that it is still the line's latest press and still waits. Ten presses made offline, or before the first one went out, send one tick.
- **The provider tries a tick again itself**, inside the mutation, rather than through TanStack's `retry`. A sleep between tries ends early on the browser's `online` event, so a press waiting on a 60 s backoff goes at once when the connection returns. A 401 is tried again, because it is the session renewing. A session that really ends unmounts the provider, which stops the loop.
- **Stored presses carry `v: 1`.** An item that cannot be read, is of another version, or has no `name` is removed quietly on load, never sent or toasted. Storage is probed on load, never while rendering. A write that fails later, on a full storage, switches the waiting line to "Keep the app open."
- **`seenOf` is `seenToKeep` over the line's sources**, in `components/groceries/groceryLine.ts`, so the device sends exactly what the server keeps, and a removal in G3b reuses it.
- **The empty states are chosen from what the list holds.** No recipe planned and no line: "No recipes are planned on these days. Plan them on the Day tab." until Add item exists. Recipes planned and nothing to buy: "Nothing to buy on these days.", with the chips and Left off still shown. Copy as text with nothing to buy copies nothing and says "Nothing left to buy."
- **The head sits closer to the list.** Between the head and the first aisle, 16 px (`gap-4`, the Library's head to list) in place of 32 px. Aisles keep 32 px between them. Copy as text keeps its row, because Add item joins it in G3b.

## Revision 6

From the confirm review of the fix batch.

- **A new press on a stalled line stays stalled**, and wakes that line's sleeping retry, so the old press ends and the new one goes at once. Sleepers are keyed by `listId:key`. The `online` event and unmount wake them all.
- **An offline sleep ends after 60 s at most**, so a tab that missed the `online` event still tries again.
- **Removing a stored press is guarded on the storage being there**, not on `canPersist`, so a press stored before a quota error leaves storage once it is answered. A failed write also removes the line's older item.
- **`load()` keeps a press the outbox already holds**, so StrictMode's second load leaves `stalled` as it was.
- **Two contexts**: `{ outbox, press }`, which never changes, and the version. `useTickEntry` reads only the first, so a row redraws for its own entry alone. `useTick` and `DaysSheet` read the version through `useTickVersion`.
- **An error that is not a request's is logged** with `console.error`, beside the toast.
- **Put back tries focus once**, on the render of the list Put back answered.
- **The days sheet warns of a new list only for a valid span.** An invalid span shows its error alone.
