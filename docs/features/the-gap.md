# The gap

The gap is what a day's plan still lacks once everything on it is eaten: the protein to the floor and the calories to the range, with the room left to the upper bound. It is worked out for today and every later day that has [targets](targets.md#setting-your-targets) and is not marked [untracked](days.md#an-untracked-day).

Against that gap the app ranks the person's own recipes, saved meals and the favourite foods they have eaten, each at the amount they had last time, by one rule written out below. The Day tab shows the list under the day's entries, where an item goes on the plan in one press. The same rule fills the days the person chooses with a proposal, which goes on the plan in one write once they accept it. On the Day tab the person picks the days, swaps or removes items, and adds the rest to the plan. A connected assistant reads the gap with every day it reads, the list for today or any later day, and a proposal for the days it is asked to fill.

## In detail

### What the gap is

The gap reads [the planned total](days.md#the-two-totals), everything on the day whether eaten or still planned. It holds four distances:

- the protein still needed to reach the floor, the lower bound of the protein range,
- the calories still needed to reach the lower bound of the calorie range,
- the calories left before the upper bound,
- the calories past the upper bound.

A distance that is already reached is 0. Each has at most one decimal and is counted as [a position's distance](days.md#where-a-day-stands) is, so 129.9 g of protein planned against a floor of 130 g still lacks 0.1 g. A day is closed when its planned protein is at the floor or past it and its planned calories are at the lower bound or past it. A day past the upper bound is closed once its protein is at the floor, and its calories past the bound show in the fourth distance. The gap says when the planned total includes an estimate.

A past day has no gap: it is over, and a list of things to add to it would invite logging what was not eaten. A day without targets has no gap either, and neither has an untracked day. An empty today or later day with targets has a gap: the whole range is still ahead.

With targets of 1900 to 2200 kcal and 150 to 200 g, a day planned at 1030 kcal and 72 g lacks 78 g of protein and 870 kcal to the lower bound, and has 1170 kcal of room to the upper bound.

### The list

The list holds the person's own library:

- every recipe they have not archived, at the servings they last ate of it, or one serving when they have never eaten it,
- every saved meal they have not archived, at the count they last ate, or one meal,
- every favourite food they have eaten, at the amount they last ate, from the 200 foods most recently marked as favourites. A count of a portion stays a count, weighed at what the portion weighs now. When the portion is gone, the grams are used.

A favourite never eaten has no amount of the person's, so it is not in the list. Nor is anything archived or deleted, an estimate, or an item that comes to 0 kcal and 0 g of protein at its amount. An item an entry cannot hold is left out too: a recipe whose one serving is past 10000 kcal or 1000 g of a macro, and a food amount past 5000 g.

An item is listed when the day's planned calories with it added stay at the upper bound or under it. Asked for, the items that would go past the bound follow the rest, the least past first, then by the same order as the rest. The answer always says how many items go past the bound, listed or not. It holds 20 items by default and 50 at most, with as many again past the bound when those are asked for. Each item comes with its amount, its own figures as the entry would store them, and the day's planned total with it added, placed against the targets.

Nothing in the list is stored, and leaving an item where it is takes no action. A past day, an untracked day and a day without targets have no list.

The person can leave whole kinds, or saved meals from chosen sources, out of the list, as [leaving things out of the list](#leaving-things-out-of-the-list) describes.

On the Day tab each item goes on the plan [in one press](quick-logging.md#adding-from-the-gaps-list), at its amount. A tap on the item opens it in the log sheet instead, to change the amount first.

### How the list is ordered

One rule orders the list, with no model and nothing random. The same library and the same day always give the same order.

1. **What it covers.** While the day lacks protein, the open need is the protein to the floor. Once the floor is reached, it is the calories to the lower bound. Each item covers some share of that need, counted in quarters from 0 to 4, rounded down. An item that meets the whole need is 4. With no need left, every item covers all of it. Higher comes first.
2. **When it was last on a day.** Among items in the same quarter, the one whose nearest day, before or after this one, is furthest away comes first. A day counts whether the item was eaten or planned there, and only days within 56 days either side count. An item on no day in that window comes first in its quarter, and an item already on this day comes last. So a plan varies from day to day.
3. **Calories.** Then the item that covers more quarters of the calories to the lower bound comes first. When no calories are left to cover, every item covers all four.
4. **Name.** Then by name in Finnish order, and two items with the same name in a fixed order.

On the day above, which lacks 78 g of protein and 870 kcal, take three items that were on no day in the last or next 56 days. A 690 kcal recipe with 45 g of protein covers 2 quarters of the protein and 3 of the calories. A 300 kcal item with 58.5 g covers 3 quarters of the protein and comes before it. A 200 kcal item with 39 g covers 2 quarters of the protein too, and comes after the recipe, because it covers no whole quarter of the calories.

The rule looks only at the day's planned total and its targets, and at the days each item is on. A day planned from nothing and a day planned around fixed meals that come to the same total rank items the same way, apart from the fixed meals themselves, which are already on the day.

### Leaving things out of the list

The person can leave things out of the list and out of every fill:

- a whole kind: recipes, saved meals or favourite foods,
- saved meals from a chosen source, such as one delivery service. The source is the meal's own [source tag](saved-meals.md#finding-a-meal-by-its-source), compared exactly as it is written.

The choice names what is left out, so anything it does not name is listed. A saved meal from a source added later is listed until the person leaves that source out too. Sources apply to saved meals alone. A meal with no source, and every favourite food, is left out only with its whole kind.

While saved meals are left out as a kind, a left-out source takes nothing more out. What the app says is left out names only what takes effect, so it names no source then and counts none. The choice keeps the sources, and they take effect again once saved meals are listed.

The choice is stored on the person's account, and the person sets it on the Day tab with [the list's filter sheet](../app/day.md#the-lists-filter-sheet). Their connected assistant can set it too, with a key that can make changes, and the change is recorded under the connection's name. The list on every device, every fill, its alternatives and a connected assistant's reads all use it. Each answer says what was left out, and the list says how many items that took out. A day with nothing listed because everything is left out is told apart from a library with nothing in it.

For example, a person whose saved meals all come from Calori, a service they cannot order from this week, leaves Calori out. The list and the fill then draw on their recipes, their favourite foods and their other meals only. Leaving Calori in again lists its meals at once.

### Filling days

A fill proposes items for the days the person chooses, today or later, from the list less what the person [leaves out](#leaving-things-out-of-the-list). It takes up to 14 days, all within 42 days, the first and the last both counted. It leaves every entry already on a day where it is and only adds.

Each day is filled in date order by the list's rule. The fill takes the first item in the list that fits under the upper bound and covers some of the protein to the floor or of the calories to the lower bound. It adds that item to the day's planned total and ranks the list again. An item the fill has added counts as used on that day, so the next day ranks it as recent. A day takes each item once and at most 6 items. An untracked day and a day without targets get no items.

The fill stops on a day when nothing that fits covers any of what is still open, or when the day holds 6 items. A day that reaches the protein floor and the lower bound of the calories has nothing open, so the fill stops there.

Each day of a proposal comes with its planned total before, its targets and gap, the items with their amounts and figures, the planned total after, the gap after, and whether the day closes. A recipe, saved meal or food proposed on two days or more is named once in the repeated items, with its dates, so the person can decline the repeat. The recipes among them are also listed on their own, as the repeats.

A proposal stores nothing. It goes on the plan only when the person accepts it, as [one write of planned entries](quick-logging.md#planning-a-fill) in the order proposed. If one item can no longer be planned, because its food, recipe or saved meal is gone, nothing goes on the plan. The entries it adds are ordinary planned entries, changed, marked and removed like any other.

### A different proposal and swapping

The person in the fill sheet, and a connected assistant, can ask for a different proposal, and for alternatives to any one item. A removed or swapped item changes only its own day, which is worked out again with the items left. For a different proposal, the items of the proposals already shown count as used on their days, so the fill starts its choice elsewhere within each quarter. The quarters themselves stay as they were, so a different proposal can repeat an item when nothing else covers as much.

The alternatives to an item are the list for that day, ranked with the rest of the day's proposal added, with the whole proposal counted as used and without the items already proposed for that day. Up to 5 alternatives are given, each that fits under the upper bound. When an item the proposal keeps on that day is no longer in the library at its proposed amount, the swap is refused with "Something in this proposal is no longer in your library. Ask for a different proposal."

### When the fill leaves a day open

A day the fill leaves open is one whose items do not bring the planned total to the protein floor and the lower bound of the calories. The day keeps the items the fill reached and says it does not close. Its gap after them states what is still open: the protein to the floor and the calories to the lower bound. A day where nothing fits under the upper bound gets no items.

An open day is as near as the rule gets, one item at a time. Another set of items from the same library can sometimes close it.

## How it works

### The gap in code

`gapOf(relation, targets, withPlan)` in `packages/types/src/dayGap.ts` answers the gap, or null on a past day and on a day without targets. `summarizeDay` gives it no targets for an untracked day, so that day has none either. It subtracts in integer tenths, as `positionOf` does, so a gap never disagrees with a position. `summarizeDay` in `packages/types/src/days.ts` calls it with the planned reading it has just made, so every day the API answers carries its gap: `GET /days/:date`, every day of `GET /days`, and every day a write answers. `dayGap.ts` imports `days.ts` for types only, and `days.ts` imports it for values. `gap.ts` imports both, and neither imports it back. Three test files, `gapModules.*.test.ts`, load the modules in each order to prove it.

### The candidates and their uses

`candidatesOf` in `apps/backend/src/services/reads/gap.ts` reads the library through the reads the log sheet uses: `listRecipes` for the active recipes, `listSavedMeals` for the active meals, and `listFavouriteFoods` for the 200 newest favourites with their last amounts. A last amount is the latest eaten entry's. One more query reads the portions those amounts name, as they are now, through the visibility rule every portion read uses. `recipeGapItem`, `mealGapItem` and `foodGapItem` in `packages/types/src/gap.ts` turn each into an item: its add, as `POST /entries` takes it, and its figures from `entryFigures` on the basis the entry would store. A food's item also carries its amount as the entry would store it, its grams and the portion with its count. A builder answers null for what an add would refuse: a recipe whose serving is more than [an entry can hold](recipes.md#a-recipes-figures), and a food amount that weighs more than 5000 g, or nothing.

`usesOf` reads every distinct pair of item and date among the person's entries within 56 days either side of the day, planned or eaten. Estimates are no item. An entry from a batch is an entry of its recipe.

### The rule in code

`rankCandidates` in `packages/types/src/gap.ts` is the rule. It takes the date, the planned reading, the targets, the candidates, the uses, the items to leave out, whether to include the items past the bound, and the limit. Every comparison is in integer tenths. It answers the fitting items in order, at most `limit`, then with `includeOver` the items past the bound, at most `limit` more, and `overCount`, the number past the bound either way. Each suggestion carries `after`, the planned figures with the item added by `totalOf` and placed by `positionOf`, `fits`, and `nearestUse`, the nearest date within the window that holds it, the earlier of two as near. Names compare with `byNameThenId` in `listFilter.ts`, the comparator the recipe sort and the meal sort use. The server answers through it. `fixtures/gapLibrary.ts` next to its tests is an invented library of 18 items, on which the tests pin the order by hand.

`getSuggestions` reads the day, the candidates, the uses and what the person leaves out at once, takes the left-out items away with `withoutLeftOut`, and ranks the rest. A past day answers at once, with only what is left out read. An untracked day and a day without targets answer an empty list once the day is read.

### Leaving things out in code

`withoutLeftOut(items, leftOut)` in `packages/types/src/gap.ts` answers the items the choice keeps, in their order, and how many it took out. An item is left out when its kind is, or when `itemSource(item)` is one of the sources. `itemSource` reads a saved meal's `source` and answers null for a recipe and a food, so a food's catalogue `source` never matches. `packages/types/src/listLeftOut.ts` holds the kinds, the choice's shape, the body's schema, `normalLeftOut`, which stores kinds in their order and sources once each in Finnish order, and `NOTHING_LEFT_OUT`.

`storedLeftOut` in `apps/backend/src/services/reads/gap.ts` reads the choice from the user's row. `getSuggestions`, `proposeFillFor` and `fillAlternatives` each apply it after `candidatesOf` and before the rule ranks anything, so the list, the fill and the alternatives draw on the same items. `candidatesOf` still answers the whole library: `fillAlternatives` rebuilds the items a day keeps from it, so an item left out after it was proposed still counts on its day and is never refused for that. `setListLeftOut` in `apps/backend/src/services/writes/listLeftOut.ts` stores the choice under the user's row lock, `FOR NO KEY UPDATE`, so two saves run one after the other. The same choice again writes nothing.

In the web app, `leftOutInEffect` in `apps/web/src/lib/leftOut.ts` gives the part of a choice that takes effect, the part the left-out line names and **Filter** counts.

### The fill in code

`proposeFill` in `packages/types/src/gapFill.ts` is the fill. It takes the days with their planned readings, their targets and whether each is untracked, the candidates, the uses and the items shown before. For each day in date order it calls `rankCandidates` with the day's items excluded and the fill's own items counted as uses, and takes the first suggestion that fits and covers some of an open need. An untracked day gets no items and no gap, before or after. `fillOutcome(before, targets, items)` gives the planned figures after, placed against the targets, the gap after, and `closes`. `fillAlternatives` places a day's kept items with it, and a client works a day out again with it after a swap or a removal. `repeatedItemsOf(days)` lists the items of every kind on two days or more, by their first date and then by name. `repeatsOf(days)` lists the recipes among them, in that order. The fill sheet works its repeat notes out with `repeatedItemsOf` from the rows it shows, so a swap or a removal changes them at once. `gapItemAt(item, add)` rebuilds an item at the amount a proposal gives it. A food proposed as a count of a portion is rebuilt only when the library's last amount is that portion at that count.

`proposeFillFor` in `apps/backend/src/services/reads/gap.ts` reads the days, the candidates, the uses and what is left out at once, and calls `proposeFill` with the items kept. `fillAlternatives` rebuilds the items the day keeps from the whole library through `gapItemAt` and ranks the kept items against that day. Both refuse a date before today.

`fixtures/gapLibrary.ts` next to the tests holds the invented library of 18 items and its targets, and the tests fill five weekdays from it. The tests pin the fill's invariants on that week and on 100 generated libraries of recipes, saved meals and foods: no day goes past its upper bound, each item once a day, at most 6, only adds, every item covers some open need, and `fillOutcome` agrees with the proposal. They also pin both proposals of the sample week item by item, with each day's figures after. They run again on the 100 libraries with a choice of kinds and sources left out, and no proposal holds a left-out item.

### Planning in code

`planEntries` in `apps/backend/src/services/writes/entryPlans.ts` plans up to 100 entries in one transaction, all or nothing. Each entry is planned, takes the id the caller chose and takes its figures from its food, saved meal or recipe now, as adding one entry does. It reads every source and holds it before the first insert, in kind and id order, so an edit of a recipe or of a food on it waits for the plan, or the plan waits for the edit and reads what it left. The entries then go in in request order, so each takes the next position on its day. An id the person already holds is skipped, and so is one they removed, so a late retry never brings back what Undo took. Another person's id answers 409 `entry_id_taken`. `newIds` in `entryValues.ts` compares ids without case, as Postgres compares them, so an id sent in upper case is the same id.

### API

All under `/api/v1`, all Bearer. A refused request answers `{ message, code }`.

| Method | Path                      | Answers                                                                                                                                                                                                                                                                                                        |
| ------ | ------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| GET    | `/days/:date/suggestions` | 200 `{ date, gap, suggestions, overCount, leftOut, leftOutCount }`. `:date` is a date or `today`. `includeOver`, `true` or `false`, is false by default. `limit`, 1 to 50, is 20 by default. 400 `invalid_date` for a date, `invalid_request` for the query                                                    |
| POST   | `/fills/propose`          | Takes `{ dates, shownBefore }`: 1 to 14 distinct dates within 42 days, both ends counted, and up to 200 `{ kind, id, date }` already shown. 200 `{ days, repeats, repeatedItems, leftOut }`, days in date order. 400 `fill_date_past` for a date before today, `invalid_request`                               |
| POST   | `/fills/alternatives`     | Takes `{ date, proposal, replace }`: up to 100 `{ date, add }`, and `{ kind, id }`, an item of the proposal on `date`. 200 `{ alternatives, leftOut }`, at most 5. 400 `fill_date_past`, `invalid_request`. 404 `fill_item_not_found` for an item the day keeps that is no longer in the library at its amount |
| PUT    | `/users/me/list-left-out` | Takes `{ kinds, sources }`, the whole choice: kinds of `recipe`, `saved_meal` and `food`, and up to 50 sources of 1 to 40 characters, trimmed. A repeated kind or source is dropped before the limits count. 200 with [the signed-in user](authentication.md#api). 400 `invalid_request`                       |

A past day, an untracked day or a day without targets answers `gap` null, no suggestions, `overCount` 0 and `leftOutCount` 0, with `leftOut`.

`leftOut` is `{ kinds, sources }`, what the person leaves out, kinds in the order recipe, saved meal, food and sources in Finnish order. `leftOutCount` is how many items of the library it took out of the list, and `overCount` counts listed items only. The signed-in user carries the same choice as `listLeftOut`. A web app that meets a server without these fields reads them as nothing left out.

`gap` is `{ proteinToFloorG, energyToLowerKcal, energyToUpperKcal, energyPastUpperKcal, closed, includesEstimate }`, and every day of [the days API](days.md#api) carries it too. A suggestion has `kind` and its item: `recipe` with `recipe`, as `GET /recipes` lists it, `saved_meal` with `meal`, or `food` with `food`, a favourite food with its `lastAmount`. Then `add`, the fields `POST /entries` takes for it without the id, date and status, `figures`, `after`, `fits` and `nearestUse`. A food's suggestion also has `amount`, `{ grams, portion }`, where `portion` is `{ id, unit, name, count }` or null. The shapes are in `packages/types/src/dayGap.ts` and `gap.ts`.

`POST /fills/propose` and `POST /fills/alternatives` write nothing and are safe to repeat. A day of a proposal is `{ date, untracked, before, targets, gap, items, after, afterGap, closes }`. An untracked day keeps its `targets`, has no items, and answers `gap` and `afterGap` null and `closes` false. `POST /fills/alternatives` answers it no alternatives, as it does a day without targets, and refuses nothing the day keeps. An item is a suggestion without `after`, `fits` and `nearestUse`. `repeatedItems` holds `{ kind, id, name, dates }` for each item of any kind on two days or more, by its first date and then its name. `repeats` holds `{ recipeId, name, dates }` for the recipes among them, in the same order. The shapes are in `packages/types/src/gapFill.ts`. An accepted proposal goes on the plan through `POST /entries/plan`, in [the entries API](quick-logging.md#api).

A connected assistant reads the same answers with `get_suggestions`, `propose_fill` and `get_fill_alternatives`, as [what an assistant reads](connected-ai.md#what-an-assistant-reads) describes. It plans an accepted proposal with `plan_entries`, which calls `planEntries` and is recorded as one change. It sets what the list leaves out with `set_list_left_out`, which calls `setListLeftOut`, as [what an assistant can change](connected-ai.md#what-an-assistant-can-change) describes.

### The list in the web app

The web app reads the list through `suggestionsQuery(date, includeOver, leftOut)` in `apps/web/src/lib/queryOptions.ts`, one cache entry per date, per value of `includeOver` and per choice of what is left out (`leftOutKey` in `apps/web/src/lib/leftOut.ts`). A saved choice therefore reads the list again, and a list built under another choice never shows. An answer that says it was built under another choice than the account on screen holds makes that choice the one on screen (`useListLeftOut` in `apps/web/src/hooks/`), and is kept under its own key, so it is not read again. It is never changed in place. A save or such a change of choice drops every cached list, because a list cached under an older key can say a newer choice. Every write that changes a day, a recipe, a saved meal, a favourite, a portion or the targets reads it again, and so do a change of the food-name language or the time zone and the server's today moving at midnight (`queryKeys.suggestions()` in `apps/web/src/lib/invalidation.ts`). The answer carries the gap it was ranked against. A list whose gap differs from the day's on screen was ranked for another plan, and is read again, once for each plan (`useGapList` in `apps/web/src/components/day/useGapList.ts`).

### The fill in the web app

`FillSheet` in `apps/web/src/components/day/` offers the day shown and the six after it, read with `dayRangeQuery`. A day can be ticked when it has a gap that is not closed (`fillable` in `FillDays.tsx`), and the day shown starts ticked when it can be. The sheet sends `POST /fills/propose` and `POST /fills/alternatives` through `apps/web/src/lib/api/fills.ts` and keeps the proposal in `fillState.ts`. A removal or a swap works its day out again with `fillOutcome` from the day's `before` and `targets` as the server answered them, so the screen shows the figures the server would. A different proposal sends every item shown since the last **Propose** as `shownBefore`, the newest 200 at most. **Propose** from the days starts afresh. Each item has the id its entry takes, made when the item arrives or is swapped in, and **Add to plan** sends them through `useEntryActions.plan`, as [planning a fill](quick-logging.md#planning-a-fill) says. A server without the fill routes answers 404, and the sheet says "The proposal did not load.". The swap sheet's answer belongs to one open of it (`queryKeys.fillAlternatives`), so each open asks again.

### Data

The gap, the list and a proposal store nothing. Each is worked out on every read from the days, the library and the entries. An accepted proposal is stored as ordinary planned entries.

What the list leaves out is two text arrays on `users`: `list_left_out_kinds` and `list_left_out_sources`, both empty by default, which leaves nothing out. A CHECK keeps the kinds to `recipe`, `saved_meal` and `food`, and another keeps the sources to 50.

### Known gaps

- A food kept in a proposal as a count of a portion can be swapped only while the library's last amount of it is that same count. Otherwise the swap sheet says the item is no longer in the library, until a different proposal is asked for.
- A connected assistant that removes or swaps an item has no tool that works the day out again with the items it kept. It can ask for alternatives, or plan and read the day.
- Two plans with the same gap look the same to the web app. Once Planned is past the protein floor, a change of protein alone leaves the gap as it was, so a row's "Planned becomes" protein can be a read behind until the next read lands.
- A choice can leave out at most 50 sources. The filter sheet lets a person untick more, and the save then says "Something went wrong. Try again."

Requirements: FR-GAP-01 to FR-GAP-11, FR-AI-06 (requirements 3.8 and 3.10)

## Where it appears

- [Day](../app/day.md#from-your-library): "From your library" lists the items under the entries on today and later days, each added in one press or opened in the log sheet. Its **Fill** opens [the fill sheet](../app/day.md#the-fill-sheet), which proposes a fill for the days the person ticks, swaps and removes items, asks for a different proposal and adds it to the plan.
- [Settings](../app/settings.md#connected-ai): a connection made there lets the person's assistant read the gap and the list, propose a fill and plan it.
