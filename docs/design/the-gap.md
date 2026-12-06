# Design: the gap

Status: in review (round 1 answered)
Branch: `feat/the-gap`
Requested by: Artur, step 7 of `docs/design/pivot-plan.md` (FR-GAP-01 to FR-GAP-11)

**Verdict: build.** The requirements fit what is built. Every gap figure is derived from the day reading `summarizeDay` already computes. The ranked list and the fill are one fixed rule over the person's own library, kept in `packages/types` so that the server, the MCP tools and the web's test fakes all run the same code. A proposal is never stored: it lives in the request and in the open sheet. **One migration**, in slice (c). It re-creates the CHECK on `assistant_changes.action` so the record can hold `entries.planned` for the assistant's batch write. Altering a CHECK creates no object with an owner. See (c).

## 0. Product decisions the owner may want to shelve

The rest of this doc assumes every recommendation below.

| #   | Fork                                                                                                                | Recommendation, and why                                                                                                                                                                                                                                                                 | Cost if flipped                                                                                                                                                                                              |
| --- | ------------------------------------------------------------------------------------------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| 0.1 | A past day: show its gap and a list, or neither                                                                     | **Neither.** A list of things to add to a day that is over invites logging food that was not eaten. The summary already shows how far a past day stands from each bound. Today and later days get the gap and the list.                                                                 | Remove the `relation === "past"` check in `gapOf`: one line and its tests. The section then shows on past days. The proposed FR-GAP-01 wording below is not needed.                                          |
| 0.2 | A favourite food never eaten: leave it out of the list, or propose a set amount (100 g, or one of its portions)     | **Leave it out until it has been eaten once.** The app holds no amount of the person's for it, and the log sheet's **+** has none either ("A food never eaten starts empty"). Any set amount would be a number the app chose. One tap on a suggestion is exactly the log sheet's **+**. | `candidatesOf` gives such a food 100 g or its first portion: one branch, two tests, one sentence in the feature doc. The proposed FR-GAP-02 wording is not needed.                                           |
| 0.3 | "Used least recently": the last use before the day only, or the nearest use before or after the day                 | **The nearest use either way.** On Thursday, a recipe already planned for Friday counts as used one day away. A past-only reading would rank it as long unused and propose it two days running. Measured on a sample library in (g).                                                    | `daysAway` reads uses before the date only: one function and its tests. FR-GAP-06 keeps its wording.                                                                                                         |
| 0.4 | Where the list sits on the Day tab: after the entries, above them, or in a sheet                                    | **After the entries.** The entries stay on the first screen, which the Day tab is sized for to the pixel. The list arriving moves nothing above it. On an empty day the list shows straight under "Nothing planned yet.". One mount site at every width.                                | Above the entries: every summary-to-entries measurement in `day.md` changes, and the first entry leaves the first screen on every phone. In a sheet: FR-GAP-02's "without the user asking" is no longer met. |
| 0.5 | Where "Fill days" starts: the Day tab's "From your library" heading, or the week sheet                              | **The section's heading row** (orchestrator, 2026-12-05). The gap and the button to fill it are seen together. The section shows on every day a fill can apply to: today and later, with targets. One mount site, and the week sheet stays as it is.                                    | Move the button to the week sheet's footer. On a phone that needs a footer row of its own, and the height the week sheet holds changes.                                                                      |
| 0.6 | Defect found in passing: the Activity sheet crashes on a change action its build does not know                      | **Fixed in slice (a)** (orchestrator). `changeText`'s `default` returns the action string, and `spokenText` throws on it. Without the fix, any installed build older than slice (c) breaks when it meets `entries.planned`.                                                             | None. This is a fix, not a choice.                                                                                                                                                                           |
| 0.7 | A suggestion that takes protein past its upper bound: hide it like one that goes past the calorie bound, or list it | **List it.** FR-GAP-03 names the calorie bound only. The row's "Planned becomes" line shows the protein.                                                                                                                                                                                | `rankCandidates` filters on the protein upper bound too, and the checkbox covers both. One more line of copy.                                                                                                |
| 0.8 | The fill preview: swap and remove only (FR-GAP-09), or also change an item's amount                                 | **Swap and remove only.** The amount is the person's own last amount. Changing it after **Add to plan** is one tap on the entry, in the entry sheet that already does it.                                                                                                               | An amount field per item in the preview, with its own validation and live figures. Slice (d) grows.                                                                                                          |
| 0.9 | Which days the fill sheet ticks when it opens                                                                       | **The day the Day tab shows, when it can be filled** (orchestrator). The other six days start unticked.                                                                                                                                                                                 | Tick every day that can be filled: one line in `FillSheet`.                                                                                                                                                  |

## 1. Requirements validation

Verdict: **aligned.** Three readings (0.1, 0.2, 0.3) come with proposed wording below.

| Requirement          | How this design meets it                                                                                                                                                                                                                                                                                                                                                                                                                                                                                        | Note                                                                       |
| -------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | -------------------------------------------------------------------------- |
| FR-GAP-01            | `gapOf` works from the day's `withPlan` reading and its targets. It answers the protein to the floor, the kcal to the lower bound, the kcal to the upper bound and the kcal past it. Every day answer carries `gap`. On screen the summary's Planned column already shows the first two. The section adds the one figure the summary lacks, labelled Planned.                                                                                                                                                   | Today and later days only (0.1).                                           |
| FR-GAP-02            | `GET /days/:date/suggestions` ranks active recipes, active saved meals and the favourite foods the person has eaten. The Day tab reads it with the day, without being asked, and shows it after the entries on every day with a gap.                                                                                                                                                                                                                                                                            | Never-eaten favourites are left out (0.2).                                 |
| FR-GAP-03            | A candidate is not listed when the day's planned kcal with it added would pass the upper bound. `includeOver=true`, a checkbox on screen, lists those after the rest under a heading of their own. A fill never goes past the upper bound.                                                                                                                                                                                                                                                                      |                                                                            |
| FR-GAP-04            | Each suggestion answers its amount (`add`), its own `figures`, and `after`: the day's planned reading with it added, computed by `totalOf` and `positionOf`.                                                                                                                                                                                                                                                                                                                                                    |                                                                            |
| FR-GAP-05            | **+** adds the suggestion as planned, at the proposed amount, through the log sheet's own one-press add. A press on the row opens the log sheet on that item, with the amount filled in and Planned chosen. Ignoring a suggestion takes no action and stores nothing.                                                                                                                                                                                                                                           |                                                                            |
| FR-GAP-06            | One rule, `rankCandidates` in `packages/types/src/gap.ts`, stated in the feature doc and in the app rules. No model and no randomness. Recency breaks ties within a band.                                                                                                                                                                                                                                                                                                                                       | Nearest use either way (0.3).                                              |
| FR-GAP-07            | The rule reads only the day's planned reading, its targets and when each item was used. Planning from zero and planning around fixed meals are the same call. The test pins this with entries whose sources are not candidates, such as an estimate or a food that is not a favourite. Those give the same list as an empty day with the same reading. An item that is itself already on the day ranks later within its band, by recency. That is the rule working, not a difference in how the day is treated. |                                                                            |
| FR-GAP-08            | `POST /fills/propose` runs the rule greedily, day by day in date order, and only adds. **Fill days** in the section's heading row opens the fill sheet.                                                                                                                                                                                                                                                                                                                                                         |                                                                            |
| FR-GAP-09            | The fill sheet's preview has **Add to plan**, **Swap** per item (`POST /fills/alternatives`), a remove button per item, and **Different proposal**. A different proposal counts every proposal already shown as used on its day.                                                                                                                                                                                                                                                                                | Amounts cannot be changed in the preview (0.8).                            |
| FR-GAP-10            | `repeats` lists each recipe proposed on two days or more. Each such row says "Also proposed for Fri 4 Dec." next to its remove button.                                                                                                                                                                                                                                                                                                                                                                          | Recipes only, as the requirement words it.                                 |
| FR-GAP-11            | A day the rule cannot bring to the floor and the range says so, and keeps what the rule reached: "Your library cannot bring this day's plan to the floor and the range. This is as near as the app gets."                                                                                                                                                                                                                                                                                                       | "As near" means the rule's own greedy result, and the feature doc says so. |
| FR-AI-06, FR-AI-07   | `get_day` and `get_days` carry `gap`. `get_suggestions`, `propose_fill` and `get_fill_alternatives` are read tools. `plan_entries` plans a whole proposal in one recorded change.                                                                                                                                                                                                                                                                                                                               |                                                                            |
| NFR-AI-02, NFR-AI-03 | Every tool calls the service its route calls, and only selects fields. `plan_entries` and `POST /entries/plan` share `planEntries`.                                                                                                                                                                                                                                                                                                                                                                             |                                                                            |
| NFR-ADV-01           | Copy states distances and the rule. No "should", no "good", no red or green. The rule line says the list is the person's own library in the rule's order.                                                                                                                                                                                                                                                                                                                                                       | Copy in (f).                                                               |
| NFR-UX-05, NFR-UX-06 | The fill sheet is a `FormSheet`, and the swap sheet is a `BottomSheet` in its `stacked` slot. The list does not reorder under the finger, and a press lands on nothing while the list changes.                                                                                                                                                                                                                                                                                                                  |                                                                            |

**The problem, without the proposed mechanism.** A person with their own targets wants to see what a day still lacks once the plan holds. They want to close it from what they already eat, one item at a time or a set of days at once. The app must not choose for them by anything they cannot read. The mechanisms the requirements name all fit this codebase without workarounds: a list shown without being asked for, a separate fill action, and a preview with swap and remove. Placing the fill opener in the section heading (0.5) needs no workaround either. The section shows on every day a fill can apply to, and past days and days without targets cannot be filled.

**Changes proposed that were not asked for** (each is also in (h)):

- A one-line statement of the rule above the list, so the order reads as the person's library ranked by a rule.
- Caps: a fill proposes at most 6 items per day and takes at most 14 dates.
- A batch REST write, `POST /entries/plan`, so **Add to plan** is one request with one Undo.
- A read ahead of the list for the days either side of the one shown.

**Requirements drift.** Proposed wording for Artur, needed only if he keeps 0.1, 0.2 and 0.3:

- FR-GAP-01: "The system shall show for today and each later day the gap after everything eaten and planned: the protein still needed to reach the floor, and the calories left before the lower and the upper bound of the range."
- FR-GAP-02: "The system shall show, on any day that has a gap, a list of recipes, saved meals and the favourite foods the user has eaten, from the user's own library, ranked by how well adding them closes it, without the user asking."
- FR-GAP-06: "The system shall rank and fill by a fixed rule that the app documents, with no model. Among items that fit equally well it prefers the one whose nearest use, before or after that day, is furthest away, so the plan varies."

## a) Overview

The gap is what a day still lacks once everything on it is eaten. That is the protein to the floor and the calories to the range, with the room left to the upper bound. A pure function next to `summarizeDay` computes it from the day's planned reading, so every day the API answers carries it.

On today and later days the Day tab lists, under the entries, the person's own recipes, saved meals and favourite foods in the order of one documented rule. Each item comes with the amount the person last had and what the day's planned totals become with it. One tap adds it. **Fill days**, in the same section's heading row, proposes a set of planned entries for each chosen day. It applies the same rule again and again. The person sees the proposal and can accept it, swap or remove items, or ask for a different one.

A connected assistant reads the same gap, list and proposal through three read tools. With a key that can make changes, it applies a proposal in one recorded change with `plan_entries`.

## b) Components and responsibilities

| Component                                                                                        | Change        | Owns                                                                                                                                                                      | Depends on                                                                                                               |
| ------------------------------------------------------------------------------------------------ | ------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------ |
| `packages/types/src/dayGap.ts`                                                                   | new           | `DayGapSchema`, `gapOf`                                                                                                                                                   | `figures.ts`, `targets.ts`, a type-only import of `DayReading`                                                           |
| `packages/types/src/days.ts`                                                                     | modified      | `summarizeDay` adds `gap: gapOf(...)`, and `DaySummarySchema` gains `gap`                                                                                                 | `dayGap.ts`                                                                                                              |
| `packages/types/src/gap.ts`                                                                      | new           | the rule (`rankCandidates`, `proposeFill`), `fillOutcome`, `repeatsOf`, and the suggestion and fill schemas                                                               | `days.ts`, `dayGap.ts`, `figures.ts`, `recipeFilter.ts` (name order). One direction only: nothing it imports imports it. |
| `packages/types/src/entries.ts`, `results.ts`, `errors.ts`, `assistantChanges.ts`                | modified      | `PlanEntriesBodySchema`, `PlanEntriesResultSchema`, the codes `fill_date_past` and `fill_item_not_found`, and the action `entries.planned`                                |                                                                                                                          |
| `apps/backend/src/services/reads/gap.ts`                                                         | new           | `getSuggestions`, `proposeFillFor` and `fillAlternatives`, with their reads `candidatesOf` and `usesOf`                                                                   | `getDay`, `getDayRange`, `listRecipes`, `listSavedMeals`, `listFavouriteFoods`                                           |
| `apps/backend/src/services/writes/entryPlans.ts`                                                 | new           | `planEntries`: up to 100 planned adds in one transaction                                                                                                                  | `valuesFor` and `removedOwnerOf` from `writes/entries.ts`, now exported                                                  |
| `apps/backend/src/services/writes/recorded/entries.ts`                                           | modified      | `recordedPlanEntries`, recorded as `entries.planned`                                                                                                                      | `planEntries`, `replayEntryBatch`                                                                                        |
| `apps/backend/drizzle/migrations/0016_*.sql`                                                     | new           | drops and adds `assistant_changes_action` with `entries.planned`                                                                                                          |                                                                                                                          |
| `apps/backend/src/routes/days.ts`, `fills.ts` (new), `entries.ts`                                | modified      | `GET /days/:date/suggestions`, `POST /fills/propose`, `POST /fills/alternatives`, `POST /entries/plan`                                                                    | the services                                                                                                             |
| `apps/backend/src/mcp/tools/gap.ts`, `tools/writes/entries.ts`                                   | new, modified | `get_suggestions`, `propose_fill`, `get_fill_alternatives`, `plan_entries`                                                                                                | the services                                                                                                             |
| `apps/backend/src/mcp/appRules.ts`                                                               | modified      | a new section "The gap and the list", a write rule, and the stamp for `the-gap.md`                                                                                        | `docs/features/the-gap.md`                                                                                               |
| `apps/web/src/app/(app)/settings/_components/changeText.ts`                                      | modified      | an unknown action reads as unreadable (slice a). The `entries.planned` case (slice c)                                                                                     |                                                                                                                          |
| `apps/web/src/components/day/GapSection.tsx`, `SuggestionRow.tsx`, `gapLine.ts`                  | new           | the Day tab's section, its heading row with **Fill days**, its rows and its Planned line                                                                                  | `suggestionsQuery`, `useLogAgain`, `entryMeta.ts`                                                                        |
| `apps/web/src/components/day/FillSheet.tsx`, `FillDays.tsx`, `FillProposal.tsx`, `SwapSheet.tsx` | new           | the fill sheet, its two views and the stacked swap sheet                                                                                                                  | `FormSheet`, `BottomSheet`, `Checkbox`, `fillOutcome`                                                                    |
| `apps/web/src/hooks/useFillActions.ts`                                                           | new           | **Add to plan**, its ids and its Undo, composed into `useEntryActions` the way `useCopyActions` is                                                                        | `lib/api/entries.ts`                                                                                                     |
| `apps/web/src/components/day/DayTab.tsx`, `DayLauncher.tsx`                                      | modified      | `DayTab` mounts `GapSection` and `FillSheet`. The log sheet's open state moves up into `DayTab`, so the list can open it on an item                                       |                                                                                                                          |
| `apps/web/src/components/foods/FoodSheet.tsx`, `useFoodSheetStack.ts` (new)                      | modified, new | `start`: open the sheet on one food, meal or recipe, with an amount and Planned chosen. The navigation stack and its first view move out to keep the file under 500 lines |                                                                                                                          |
| `apps/web/src/lib/api/gap.ts`, `fills.ts`, `queryKeys.ts`, `queryOptions.ts`, `invalidation.ts`  | new, modified | `suggestionsQuery(date, includeOver)` under `["suggestions"]`, dropped after every write that can change it                                                               |                                                                                                                          |

## c) Data model

Nothing new is stored. A proposal exists only in the request, its answer and the open sheet. Ignoring a suggestion stores nothing.

**One migration, slice (c).** `ASSISTANT_CHANGE_ACTIONS` gains `entries.planned`, and drizzle-kit generates `0016` with the same two statements as `0009_recipes.sql` and `0011_recipe_cooks.sql`: `ALTER TABLE "assistant_changes" DROP CONSTRAINT "assistant_changes_action"` and `ADD CONSTRAINT … CHECK (… IN (…, 'entries.planned'))`.

- **Ownership.** A CHECK belongs to its table and is not an object with an owner of its own. The migration creates nothing owned, so the mixed ownership that the `TODO.md` role item worries about cannot come from it.
- **Privilege.** Altering the table needs its owner's rights. If the server's role lacks them, `drizzle-kit migrate` fails in Fly's `release_command`, the deploy stops, and the running version keeps serving. Nothing is lost, and the fix is a role grant and a redeploy.
- **Lock.** `ADD CONSTRAINT … CHECK` takes a short exclusive lock on `assistant_changes` and scans it. The table holds one row per assistant change, so the scan takes milliseconds.
- **Rollback.** Forward only, as every migration here (`apps/backend/README.md`): a bad migration is undone by a new one. The record rows that hold `entries.planned` stay, and a build that does not know the action reads them as "Made a change".
- **Order.** Slice (c) merges only after Artur has run the role check in (h).

Reads the feature adds, all on existing indexes:

- `usesOf(ctx, from, to)` runs `SELECT DISTINCT kind, food_id, saved_meal_id, recipe_id, date FROM entries WHERE user_id = $1 AND date BETWEEN $2 AND $3 AND kind <> 'estimate'` on `entries_user_date_idx`. The window is the requested dates widened by 56 days each way. A recipe entry from a batch counts as its recipe, through `recipe_id`.
- The candidates come from the reads the log sheet already makes: `listRecipes(ctx, { archived: false })`, `listSavedMeals(ctx, { archived: false })` and `listFavouriteFoods(ctx, { limit: 200 })`. One more query reads the current grams of each favourite's last portion from `food_portions` by id, through the visibility rule that an entry's portion read uses.

`packages/types/src/dayGap.ts`. Numbers are kept at `positionOf`'s precision, one decimal at most:

```ts
/** What a day still lacks with everything on it eaten. Null on a past day and on a day without targets. */
export const DayGapSchema = z.object({
  /** The floor minus planned protein, or 0 at the floor or past it. */
  proteinToFloorG: z.number(),
  /** The lower bound minus planned kcal, or 0 from the lower bound on. */
  energyToLowerKcal: z.number(),
  /** The upper bound minus planned kcal, or 0 past it. */
  energyToUpperKcal: z.number(),
  /** Planned kcal minus the upper bound, or 0 up to it. */
  energyPastUpperKcal: z.number(),
  /** Protein at the floor or past it, and kcal at the lower bound or past it. */
  closed: z.boolean(),
  /** The planned reading holds an estimate. */
  includesEstimate: z.boolean(),
});
export function gapOf(relation: DayRelation, targets: TargetRanges | null, withPlan: DayReading): DayGap | null;
```

`packages/types/src/gap.ts` imports `days.ts` and `dayGap.ts`. Neither of those imports it back:

```ts
/** The fields of an add, as POST /entries, POST /entries/plan and the log tools take them. */
export const SuggestionAddSchema = z.discriminatedUnion("kind", [
  z.object({ kind: z.literal("food"), foodId: z.uuid(), amount: FoodAmountSchema }),
  z.object({ kind: z.literal("saved_meal"), savedMealId: z.uuid(), count: EntryCountSchema }),
  z.object({ kind: z.literal("recipe"), recipeId: z.uuid(), servings: EntryCountSchema }),
]);

const item = {
  add: SuggestionAddSchema,
  /** The item at that amount: entryFigures on its basis now, the figures the entry will store. */
  figures: FiguresSchema,
};
const ranked = {
  /** The day's planned reading with this item added: totalOf of the two, placed by positionOf. */
  after: DayReadingSchema,
  /** after's kcal is at the upper bound or under it. */
  fits: z.boolean(),
  /** The nearest date, before or after, within 56 days, that holds this item. Null when no date does. */
  nearestUse: IsoDateSchema.nullable(),
};
/** A library item with its proposed amount, as the lists answer it. */
export const GapItemSchema = z.discriminatedUnion("kind", [
  z.object({ kind: z.literal("recipe"), recipe: RecipeSummarySchema, ...item }),
  z.object({ kind: z.literal("saved_meal"), meal: SavedMealSchema, ...item }),
  z.object({ kind: z.literal("food"), food: FavouriteFoodSchema, ...item }),
]);
export const SuggestionSchema = z.discriminatedUnion("kind", [
  z.object({ kind: z.literal("recipe"), recipe: RecipeSummarySchema, ...item, ...ranked }),
  z.object({ kind: z.literal("saved_meal"), meal: SavedMealSchema, ...item, ...ranked }),
  z.object({ kind: z.literal("food"), food: FavouriteFoodSchema, ...item, ...ranked }),
]);

export const SuggestionListSchema = z.object({
  date: IsoDateSchema,
  gap: DayGapSchema.nullable(),
  /** The fitting items, at most `limit`, then with includeOver the items past the bound, at most `limit` more. */
  suggestions: z.array(SuggestionSchema),
  /** How many candidates go past the upper bound, whether includeOver is set or not. */
  overCount: z.number().int(),
});

export const FillDaySchema = z.object({
  date: IsoDateSchema,
  /** The withPlan reading the proposal started from. */
  before: DayReadingSchema,
  /** The targets in force on the date. Null on a day without targets, which gets no items. */
  targets: TargetRangesSchema.nullable(),
  gap: DayGapSchema.nullable(),
  items: z.array(GapItemSchema),
  /** fillOutcome(before, targets, items). */
  after: DayReadingSchema,
  afterGap: DayGapSchema.nullable(),
  /** afterGap.closed. */
  closes: z.boolean(),
});
export const FillProposalSchema = z.object({
  days: z.array(FillDaySchema),
  /** Each recipe proposed on two days or more, with those dates in order. */
  repeats: z.array(z.object({ recipeId: z.uuid(), name: z.string(), dates: z.array(IsoDateSchema) })),
});
```

`DaySummarySchema` gains `gap: DayGapSchema.nullable()`. Every day answer carries it, including the days of a range.

## d) API interface

Every route is under `/api/v1`, needs a Bearer token and is scoped to the user. A refusal answers `{ message, code }`. Every change is additive. The only new value an old build can meet is the action `entries.planned` in the record, and slice (a) prepares the web for it (0.6).

| Method | Path                      | Takes                                                                                                                                                                                                  | Answers                                                                                                                                                                                                                                          |
| ------ | ------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| GET    | `/days/:date`, `/days`    | unchanged                                                                                                                                                                                              | each day gains `gap`                                                                                                                                                                                                                             |
| GET    | `/days/:date/suggestions` | `:date`, a date or `today`. `includeOver`, `true` or `false`, false by default. `limit`, 1 to 50, 20 by default                                                                                        | 200 `SuggestionList`. A past day or a day without targets gets `gap` null, no suggestions and `overCount` 0. Refusals: 400 `invalid_date`, `invalid_request`                                                                                     |
| POST   | `/fills/propose`          | `{ dates, shownBefore? }`. `dates`: 1 to 14 distinct dates, with the first and the last at most 42 days apart. `shownBefore`: up to 200 `{ date, kind, id }`, the items of the proposals already shown | 200 `FillProposal`, days in date order. Refusals: 400 `fill_date_past` for a date before today, `invalid_request`                                                                                                                                |
| POST   | `/fills/alternatives`     | `{ date, proposal, replace }`. `proposal`: up to 100 `{ date, add }`, every item of the proposal shown, across all its days. `replace`: `{ kind, id }`, an item of `proposal` on `date`                | 200 `{ alternatives }`: at most 5 fitting suggestions for `date`, ranked with the rest of that day's proposal added and the whole proposal counted as used. Refusal: 404 `fill_item_not_found`                                                   |
| POST   | `/entries/plan`           | `{ entries }`: 1 to 100 `SuggestionAdd`, each with an `id` and a `date`. Every entry is planned                                                                                                        | 201 `{ entries, days, outcome }`, or 200 `replayed` when it added nothing. All or nothing. Refusals: 404 `food_not_found`, `saved_meal_not_found`, `recipe_not_found`, `portion_not_found`; 409 `entry_id_taken`; 400 `recipe_serving_too_large` |

`POST /fills/propose` and `POST /fills/alternatives` are reads with a body. They write nothing and are safe to repeat. `fill_item_not_found` names an item in `proposal` that is no longer an active recipe, an active saved meal or a favourite the person has eaten. Its figures cannot be computed from a library the person no longer has, so the screen asks for a different proposal.

`planEntries` takes its ids rule from `copyEntries`. An id the user already holds is skipped. An id the user removed is skipped too, so a late retry never brings back what Undo took. Another user's id answers 409. It takes its values rule from `addEntry`. After the user lock, it reads each source's basis now, holding the sources `FOR SHARE` in kind and id order before any insert. Entries insert in request order, so they take positions in that order. `days` holds every date it touched, read through `getDay` after the write. The screen's Undo is the existing `POST /entries/remove`.

New error codes, each with a catalog line in the same slice:

- `fill_date_past`: "Only today and later days can be filled."
- `fill_item_not_found`: "Something in this proposal is no longer in your library. Ask for a different proposal."

### The rule

`rankCandidates({ date, planned, targets, candidates, uses, exclude, includeOver })` is one pure function. Every comparison is in integer tenths, as in `positionOf`.

1. **Candidates.**
   - Included: active recipes at their last servings, or one serving if never eaten. Active saved meals at their last count, or one meal. Favourite foods the person has eaten, at their last amount: the portion count when the portion still exists, weighed at its grams now, otherwise the grams. This is the amount the log sheet's **+** adds (`againItems.ts`).
   - Left out: archived and deleted items, never-eaten favourites (0.2), estimates, any item whose figures at that amount are 0 kcal and 0 g protein, and every item in `exclude` (the items already in the proposal for that day).
   - Recipes: lines not counted add nothing, as everywhere else. A recipe with a deleted or retired food keeps its computed figures and stays a candidate.
2. **Fits.** An item fits when `planned.energyKcal + item.energyKcal ≤ upper`. Only fitting items are listed, up to `limit`. With `includeOver`, the items past the bound follow, up to `limit` more. They are ordered by kcal past the bound, least first, then by steps 3 to 6, so the order is total.
3. **The open need.** While `proteinToFloorG > 0` the need is protein. Otherwise it is calories to the lower bound. The **band** is how much of the need the item covers, in quarters: `floor(4 × min(item, need) / need)`, from 0 to 4, where 4 means the item meets the need. Higher bands come first.
4. **Recency.** Within a band, the item whose nearest use (before or after `date`, within 56 days) is furthest away comes first. An item with no use in the window comes before all others. An item already on the day is 0 days away.
5. **Calories.** Then the **higher** calorie band first: quarters of `energyToLowerKcal` covered, or 4 when there is nothing left to cover.
6. **Name**, then id, compared as `sortRecipes` compares them (`localeCompare(…, "fi")`, then id). Slice (a) exports that comparator from `recipeFilter.ts` as `byNameThenId` so both lists share it. The order is total, so two reads of the same data never disagree.

**Filling.** `proposeFill` runs the rule for each day in date order:

- It adds the first fitting item whose share of an open need is above 0 (`min(item, need) > 0` for the protein need or for calories to the lower bound). So it never adds an item that brings the day no nearer.
- It adds that item's figures to the day's planned reading, counts the item as used on that date for the later days, puts it in `exclude` for this day, and ranks again.
- It stops when the gap is closed, when nothing fits and helps, or when the day holds 6 items.
- `shownBefore` items count as used on their dates. A different proposal therefore changes the choice within each band and keeps the bands.
- A day left open keeps what the rule reached. The feature doc calls it "the nearest the rule reaches", not the best possible.

`fillOutcome(before, targets, items)` gives the after-reading and its gap: `totalOf` of the before figures and the items, placed by `positionOf`. The server answers with it. After a swap or a removal, the fill sheet recomputes the day with it from the proposal's own `before` and `targets`, never from a cache. `repeatsOf(days)` lists the recipes on two days or more.

### Assistant tools

The read tools live in `mcp/tools/gap.ts` and are added to `READ_TOOLS`. Each is marked read-only, idempotent and reaching nothing outside the app. Each input is a strict object built from its route's schemas, with dates as `DayDate` (a date or `today`).

| Tool                    | Service and route                               | Input                                                                          | Answers                                 |
| ----------------------- | ----------------------------------------------- | ------------------------------------------------------------------------------ | --------------------------------------- |
| `get_suggestions`       | `getSuggestions`, `GET /days/:date/suggestions` | `date`, `includeOver` (boolean), `limit` (1 to 50)                             | `{ date, gap, suggestions, overCount }` |
| `propose_fill`          | `proposeFillFor`, `POST /fills/propose`         | `dates` (1 to 14), and `shownBefore`: the items of the proposals already shown | `{ days, repeats }`                     |
| `get_fill_alternatives` | `fillAlternatives`, `POST /fills/alternatives`  | `date`, `proposal`, `replace`                                                  | `{ alternatives }`                      |

The write tool `plan_entries` goes in `tools/writes/entries.ts` with `defineWriteTool`. It only adds, so it is not destructive.

- Input: `entries`, 1 to `MAX_ENTRY_BATCH`, each `{ date, ...SuggestionAdd }`, plus `requestKey`. The server makes the ids, as `copy_entries` does.
- It calls `recordedPlanEntries`, which runs `planEntries` and records `entries.planned` with `{ entity: "entries", entries: lineOf(...), toDate: null }`. The entity ids are the new entries. A replay goes through `replayEntryBatch`.
- One call counts once against `WRITES_PER_MINUTE` (30) and once against `CHANGES_PER_HOUR` (300). The largest fill, 14 dates of 6 items, is 84 entries in one call. Item by item, those 84 calls would trip the per-minute limit after 30 and leave half a fill applied.

`get_day` and `get_days` answer `gap` with no change to the tools, because they answer the day field for field. Their descriptions gain one clause naming it. The smoke check (`scripts/mcpSmoke`) adds the read tools to its parity legs and `plan_entries` to its write leg.

**App rules.** `APP_RULES` gains a new section before "What this connection cannot see or do", with `*(Sources: the-gap.md)*`:

> gap is what a day with targets, today or later, still lacks with everything on it eaten: proteinToFloorG, energyToLowerKcal, energyToUpperKcal and energyPastUpperKcal. It is a withPlan figure, so say it is the planned reading. closed means protein is at the floor and energy at the lower bound, or past them. A past day and a day without targets have gap null. get_suggestions lists the person's own recipes, saved meals and favourite foods for a day in the app's fixed order. First comes how much of the protein to the floor each one covers, in quarters, or of the calories to the range once the floor is reached. Then the one used furthest from that day, then calories. Each comes with the amount the person had last time, and with after, the day's planned reading with it added. Items past the upper calorie bound are left out unless includeOver. propose_fill proposes items for several days by taking the first of that list again and again. It says when a day stays open and which recipes repeat. The order is the person's library ranked by a rule. Quote it as "the app lists", never as a recommendation of what to eat.

`WRITE_RULES` gains a numbered rule, and `the-gap.md` joins its sources:

> 10. To apply a proposal, show it as a list of days with each item's name and amount, and say which recipes repeat. On a yes, plan it in one call with plan_entries, passing each item's date and its add fields as they are.

`APP_RULES_SOURCES` gains `"the-gap.md"`. `days.md`, `quick-logging.md` and `connected-ai.md` are re-stamped in the slices that change them.

### The record on screen

- **Slice (a)** makes `changeText`'s `default` branch keep its compile-time check (`const unhandled: never = change.action; void unhandled;`) and return `unreadable(t)` at runtime. An action the build does not know then reads "Made a change" with no lines, and the Activity sheet stays whole.
- **Slice (c)** adds the `entries.planned` case. Its headline, `settings.connectedAi.activitySheet.headline.entriesPlanned`, reads "{count, plural, one {Planned # entry} other {Planned # entries}}". Its lines come from `entriesFor`, each entry's name with its day.
- **The window.** Slice (a) is the first slice to merge, and (c) is the third. It also waits for Artur's role check. Installed builds therefore have at least the time it takes (b) and (c) to pass the pipeline, likely days, to take a build that has the guard.
- **What an older build shows.** A build from before (a) that meets an `entries.planned` row crashes the Activity sheet, which is today's behaviour for any unknown action. A build from (a) or (b) shows "Made a change". A build from (c) on shows "Planned 9 entries" with the names and days.

## e) Data flow

**The list on the Day tab.**

1. The tab shows a day. Once the day is on screen, `GapSection` reads `suggestionsQuery(date, false)`, and the tab reads ahead the same query for the days either side.
2. The server reads the day (`getDay`), the candidates and the uses in parallel, ranks them, and answers.
3. The section shows the Planned line from `day.gap` at once, because the day is already loaded. Its rows show when the list lands.
4. A press on **+** goes through `useLogAgain` with `statusAt: () => "planned"`. That is `useEntryActions.add` with a pending id. The day's answer goes into the cache, and the toast says "Added Chicken curry to the plan." with Undo.
5. `afterEntryWrite` drops every `["suggestions"]` query, so the one shown is read again. The section takes no press from the moment **+** is pressed until the new list has rendered and settled (f).

**Changing the amount first.** A press on a row's body calls the log sheet opener, now lifted into `DayTab`, with `start: { item, status: "planned" }`. `FoodSheet` opens on that item's view (food, meal or recipe), with the proposed amount in the field and Planned chosen. **Log** sends the ordinary add. Back goes to the sheet's lists.

**The fill.**

1. **Fill days** in the section's heading row opens `FillSheet` on the shown day and the six days after it.
2. The sheet reads those days with `dayRangeQuery`. The shown day is ticked when it can be filled (0.9).
3. **Propose** sends `POST /fills/propose`. The server reads the range's summaries once (`getDayRange` from the first date to the last), the candidates once and the uses once, then runs `proposeFill`. The preview shows.
4. **Swap** opens `SwapSheet` stacked on the fill sheet, which sends `POST /fills/alternatives`. Choosing an alternative replaces the item, and the device recomputes the day's Planned line with `fillOutcome` from that day's `before` and `targets`.
5. Removing an item recomputes the day the same way.
6. **Different proposal** sends `POST /fills/propose` again, with every item shown so far as `shownBefore`.
7. **Add to plan** sends `POST /entries/plan` with ids the sheet made, one per item, kept for as long as the item stays.
8. The answered days go into the cache (`afterEntryWrite`), the sheet closes, and the Day tab says "Added 9 entries to the plan." with Undo. Undo sends `POST /entries/remove` with those ids.

**When something fails.**

- **A failed list read** shows its line in the section with **Try again**, and the rest of the tab is untouched.
- **A failed **+**** shows in the shell's toast region, as a failed mark does, with **Try again**. The toast never takes focus. `onGone` drops the row and reads the list again.
- **A failed propose or alternatives read** shows in the sheet's footer line.
- **A failed **Add to plan**** shows in the footer line and keeps the preview.
- **An **Add to plan** that could not confirm** keeps its ids, so a second press adds each entry once. It also reads the proposal's days again at once, as an unconfirmed add does.

## f) Frontend architecture

### The Day tab's section

`GapSection` sits after `EntryList` in the tab's single content column. From `lg` it sits at the end of the right column, under the entries. It renders on today and later days with targets, and renders nothing otherwise. A past day and a day without targets look exactly as they do now.

From top to bottom:

1. **The heading row.** "From your library", styled like **Entries**, with **Fill days** at the row's end as a text button, styled like **Copy** in the Entries row. The heading row is the same in every state of the section.
2. **The Planned line**, in small type. It holds the one figure the summary lacks: while Planned is below the range, "Planned: 960 kcal to the upper bound." In every other position the summary already shows everything, and the line keeps its room empty. A figure from a reading that holds an estimate starts with "≈".
3. **The rule line**, small and muted: "Your recipes, saved meals and favourite foods, in order of how much of the distance to the floor and the range each one covers."
4. **Up to 5 rows**, then **Show 15 more**, which shows the rest of the 20 in place.
5. **The checkbox.** Under the rows, while `overCount > 0` or the box is ticked, the shared `Checkbox` "Include what goes past 2200 kcal". Ticked, the rows past the bound follow under the subheading "Past 2200 kcal", in the same row form. While that read loads, the fitting rows stay on screen (`placeholderData: keepPreviousData`).

**A row** has two press targets, like a row in the log sheet.

- The body is a button named by the item. It opens the log sheet on that item.
- **+** is `LogAgainButton`, named "Add Chicken curry to the plan". It adds the item.
- The body shows the name (two lines at most) and the amount line, written the way an entry row writes it (`entryMeta.ts`): "1 serving", "2 meals · Calori", "250 g", "1 × Tub · 200 g".
- Under that come the item's kcal over its protein, with the macro dots, and a muted line, "Planned becomes 1980 kcal · 132.0 g".
- A screen reader hears "Chicken curry, 1 serving, 620 kcal, 48 g protein. Planned becomes 1980 kcal, 132 g protein."

**States**, in the order they are decided:

| State                 | Shows under the heading row and the Planned line                                                 |
| --------------------- | ------------------------------------------------------------------------------------------------ |
| loading               | the rule line and three empty row frames                                                         |
| failed                | "The list did not load." with **Try again**. Offline: "The list needs a connection."             |
| `gap.closed`          | "Planned is at or past the protein floor and the lower calorie bound." No rule line and no rows. |
| no candidates at all  | "Your recipes, saved meals and the favourite foods you have eaten show here."                    |
| candidates, none fits | "Everything in your library would take the plan past 2200 kcal." and the checkbox                |
| rows                  | the rule line, the rows, **Show 15 more** and the checkbox                                       |

**A day with no gap** shows exactly this: the heading row with **Fill days**, an empty Planned line, and "Planned is at or past the protein floor and the lower calorie bound."

**What holds between states.**

- **Above the section.** The header, the summary and the entries never move because of the section. It is the last thing on the tab, so its arrival, its failure and its number of rows change only what sits under its own heading row.
- **After an add.** The new entry row appears at the end of the entries, above the section, and the section moves down by that row's height. That move is the visible confirmation of the add. Undo moves the section back up by the same height. Nothing scrolls the page by hand.
- **Presses during the change.** The section is disarmed from the press of **+** until the list that replaces it has rendered and settled. Every row and every **+** in it ignores presses, and their look does not change. `useArmedAtRest` over the section's rows does this, keyed by the day's planned reading. The same disarm follows every change of the planned reading, from the log sheet, from an Undo or from another device. So a second tap aimed at a row that has moved lands on nothing.
- **Order.** The rows hold their order while the planned reading is the same, as `heldList.tsx` holds the log sheet's lists. A new answer for the same reading changes a row's data in place, drops rows that are gone, and moves no row. A new answer for a new reading replaces the rows in one render.
- **The checkbox and Show more** add rows under themselves only. The Planned line keeps the room of its longest form at the width shown.

**Data.**

- `suggestionsQuery(date, includeOver)` reads `GET /days/:date/suggestions`, keyed `["suggestions", date, includeOver]`. It stays fresh for 30 seconds and is read again when the page shows or the connection returns.
- Once the day is on screen, the tab reads it ahead for the day before and the day after.
- `afterEntryWrite`, `afterAddUnconfirmed`, and every recipe, saved meal, favourite and targets write drop `["suggestions"]`. The query is a read and is never patched.
- One read costs about 7 queries: the day, the recipes with their lines, the meals and their last counts, the favourites and their last amounts, the portions, and the uses. Reading ahead triples that per day shown. That is fine at this scale. The recipes read is the heavy one (Risk 3).

**Opening the log sheet on an item.**

- `DayLauncher` mounts `FoodSheet` today. Its open state moves up into `DayTab` (`useLogSheet`: `{ open, start }`), and `DayLauncher` and `GapSection` both call its `open`. There is still one mount site.
- `FoodSheet` gains `start?: { item: GapItem; status: "planned" }`. It pushes that item's view onto the navigation stack as the first view, with the amount from `item.add` in the field and Planned chosen.
- The stack and its first-view logic move into `foods/useFoodSheetStack.ts`, which keeps `FoodSheet.tsx` under 500 lines. Today it is 495.

### The fill sheet

`FillSheet` is a `FormSheet` with `size="tall"` and `md:max-w-lg`, titled "Fill days" and mounted once by `DayTab`. Its two views share one sheet, so its top edge never moves. It returns focus to the **Fill days** button that opened it.

**Days.**

- Description: "Proposes planned entries from your library for each day you choose. Entries already on a day stay."
- One row per day: the shown day and the six days after it, each with the shared `Checkbox`. A row shows the day ("Today", or "Wed 2 Dec" in the device's format) and its Planned distances in the summary's own words, labelled: "Planned: 38 g below the floor · 660 kcal below the range".
- A day that cannot be filled has its box disabled, with one muted phrase in place of the distances: "No targets" or "Planned: at the floor and range". No day in the list is ever past.
- The shown day is ticked when it can be filled.
- Submit: **Propose**. With nothing ticked, the footer line says "Choose at least one day.".

**Proposal.**

- The body starts with **Days** (back to the days view), then a count line such as "9 planned entries for 3 days.".
- Then one group per day, in date order:
  - the day as a heading;
  - one note line, which keeps one line of room on every day. It reads "Your library cannot bring this day's plan to the floor and the range. This is as near as the app gets.", "Nothing in your library fits this day under 2200 kcal.", or nothing;
  - the item rows: name, amount line, kcal and protein, **Swap**, and a remove button named "Remove Chicken curry from the proposal";
  - the day's result: "Planned becomes 2010 kcal · 152.0 g. 190 kcal to the upper bound · 48 g to the upper bound.". The positions use the summary's own words.
- A recipe in `repeats` has "Also proposed for Fri 4 Dec." under its row. The other dates are formatted by the device as a list.
- A day left with no items says "Nothing proposed for this day.".
- Footer: **Different proposal** in `footerStart`, then **Cancel** and **Add to plan**.
- **Revision, 2026-12-06, slice (d) fix batch** (decided by the coordinator after validation, UI validation and review):
  - **Different proposal** sits in the proposal's first row, opposite **Days**, as a body submit button with `data-submit-mode="different"`. `FormSheet` reads the mode from the pressed button (`onClickCapture`), so it keeps the form's guard and its own busy label, and the footer is the same in both views. `footerStart` is not used.
  - The count line sits on its own line under that row. A proposal with no item at all says "Nothing proposed for these days." there, and **Add to plan** is disabled.
  - The note comes after the day's result line, with no reserved room. It reads "This proposal does not bring the day's plan to the floor and the range." or "Nothing in your library fits within {upper} kcal for this day.". A day whose targets are gone shows figures only and no note.
  - A swap that changes a name's line count moves the days below by 24 px. Accepted, and listed in `TODO.md` as a known gap.
  - A proposal arriving moves focus to its first day's heading. Chosen over a status region, which is not announced reliably when it is inserted with its content, and which would read twice next to the focus move.
  - `shownBefore` holds everything shown since the last **Propose** from the days.

**Swap.**

- `SwapSheet` is a `BottomSheet` in the fill sheet's `stacked` slot, titled "Instead of Chicken curry".
- It shows up to five suggestion rows, written as on the Day tab, each with its "Planned becomes" line for that day. A press swaps the item and closes the swap sheet. With no alternatives it says "Nothing else in your library fits here.".
- While the swap sheet is open, the fill sheet cannot submit or close: its Escape, outside press and drag are refused, and its footer is covered.
- If **Add to plan** is somehow in flight, its success closes the swap sheet first, then the fill sheet (`mobile-ui-lessons.md`, lesson 10).

**What holds between states.**

- The sheet's top edge, title and footer stay put in both views and through every request.
- In the proposal, the count line and each day's result line keep their room, and the note comes last in its day. A removal or a swap that opens or closes a day moves nothing above that day's rows. (Revised in the slice (d) fix batch: the note keeps no room.)
- A removal moves only the rows under the removed one. A swap changes one row in place. **Different proposal** replaces the body's content and scrolls it to the top.
- The ids for **Add to plan** belong to the sheet. Each is made when its item arrives in a proposal or is swapped in, and kept while the item stays. The sheet does not use `pendingIds`, which lets an id go after 60 s.

### Copy

Every string is a catalog entry. Each one was re-read against the no-advice rule and the UI copy rules:

- No string says what to eat or how much.
- No string calls a day good, bad, over, failed, done or on track.
- Every figure that comes from the planned reading is labelled Planned, or sits in a sentence that starts with Planned.
- "Close" is not used on screen. The rule line says "covers", and the states say "at or past the floor".
- There are no semicolons and no dashes.

| Key                                                          | English                                                                                                                         |
| ------------------------------------------------------------ | ------------------------------------------------------------------------------------------------------------------------------- |
| `day.gap.title`                                              | From your library                                                                                                               |
| `day.gap.fillDays`                                           | Fill days                                                                                                                       |
| `day.gap.plannedToUpper`                                     | Planned: {upper} kcal to the upper bound.                                                                                       |
| `day.gap.rule`                                               | Your recipes, saved meals and favourite foods, in order of how much of the distance to the floor and the range each one covers. |
| `day.gap.closed`                                             | Planned is at or past the protein floor and the lower calorie bound.                                                            |
| `day.gap.emptyLibrary`                                       | Your recipes, saved meals and the favourite foods you have eaten show here.                                                     |
| `day.gap.noneFits`                                           | Everything in your library would take the plan past {upper} kcal.                                                               |
| `day.gap.includeOver`                                        | Include what goes past {upper} kcal                                                                                             |
| `day.gap.overHeading`                                        | Past {upper} kcal                                                                                                               |
| `day.gap.more`                                               | Show {count} more                                                                                                               |
| `day.gap.after`                                              | Planned becomes {kcal} kcal · {protein} g                                                                                       |
| `day.gap.afterSpoken`                                        | Planned becomes {kcal} kcal, {protein} g protein.                                                                               |
| `day.gap.add`                                                | Add {name} to the plan                                                                                                          |
| `day.gap.failed`                                             | The list did not load.                                                                                                          |
| `day.gap.offline`                                            | The list needs a connection.                                                                                                    |
| `day.gap.retry`                                              | Try again                                                                                                                       |
| `day.fill.title`                                             | Fill days                                                                                                                       |
| `day.fill.description`                                       | Proposes planned entries from your library for each day you choose. Entries already on a day stay.                              |
| `day.fill.planned`                                           | Planned:                                                                                                                        |
| `day.fill.noTargets`                                         | No targets                                                                                                                      |
| `day.fill.atFloorAndRange`                                   | Planned: at the floor and range                                                                                                 |
| `day.fill.propose`                                           | Propose                                                                                                                         |
| `day.fill.noneChosen`                                        | Choose at least one day.                                                                                                        |
| `day.fill.back`                                              | Days                                                                                                                            |
| `day.fill.count`                                             | {entries, plural, one {# planned entry} other {# planned entries}} for {days, plural, one {# day} other {# days}}.              |
| `day.fill.notReached`                                        | This proposal does not bring the day's plan to the floor and the range.                                                         |
| `day.fill.nothingFits`                                       | Nothing in your library fits within {upper} kcal for this day.                                                                  |
| `day.fill.nothingLeft`                                       | Nothing proposed for this day.                                                                                                  |
| `day.fill.after`                                             | Planned becomes {kcal} kcal · {protein} g. {positions}.                                                                         |
| `day.fill.repeat`                                            | Also proposed for {dates}.                                                                                                      |
| `day.fill.swap`                                              | Swap                                                                                                                            |
| `day.fill.swapSpoken`                                        | Swap {name}                                                                                                                     |
| `day.fill.remove`                                            | Remove {name} from the proposal                                                                                                 |
| `day.fill.swapTitle`                                         | Instead of {name}                                                                                                               |
| `day.fill.swapNone`                                          | Nothing else in your library fits here.                                                                                         |
| `day.fill.different`                                         | Different proposal                                                                                                              |
| `day.fill.addToPlan`                                         | Add to plan                                                                                                                     |
| `toast.filled`                                               | Added {count, plural, one {# entry} other {# entries}} to the plan.                                                             |
| `errors.fill_date_past`                                      | Only today and later days can be filled.                                                                                        |
| `errors.fill_item_not_found`                                 | Something in this proposal is no longer in your library. Ask for a different proposal.                                          |
| `settings.connectedAi.activitySheet.headline.entriesPlanned` | {count, plural, one {Planned # entry} other {Planned # entries}}                                                                |

`{distances}` and `{positions}` are built from `day.summary.proteinBelow`, `energyBelow`, `energyWithin`, `energyAbove`, `proteinWithin` and `proteinAbove`, unchanged and joined by " · ". So a distance has one wording across the whole app.

**Colour.** The rows use the macro dots, so `SuggestionRow.tsx` and `FillProposal.tsx` join the hue allowlist test on purpose. **Add to plan** is the accent primary button, and **Fill days** is a text button in ink, like **Copy**. No new token.

## g) Constraints and decisions

- **One rule, shared, with no import cycle.** `dayGap.ts` depends only on `figures.ts` and `targets.ts`, plus a type-only import of `DayReading`, so `days.ts` can import it. `gap.ts` imports `days.ts` in one direction. The server answers through these files. The web recomputes a fill day with `fillOutcome`. The web's test fakes call the rule and do not copy it.
- **Nothing computed twice.** `gapOf` reads the `withPlan` reading `summarizeDay` already made, in the same tenths arithmetic as `positionOf`. A suggestion's `figures` are `entryFigures` on the basis the add will store, so "Planned becomes" is the total the add answers.
- **Quarters, then recency, then calories.** This order was measured with a Python copy of the rule on an invented library, because Artur's real library cannot be read from here. The library was 18 items: 5 delivered meals, 8 recipes and 5 favourites, with targets of 1900 to 2200 kcal and a 150 g floor.
  - With the calorie band before recency, a weekday fill after a breakfast and lunch of 1030 kcal and 72 g proposed the same two items on all five weekdays.
  - With recency first, it proposed five different pairs, and every day closed.
  - With **Different proposal** counting everything shown as used, three more proposals in a row each closed 7 of 7 days with different pairs.
  - As a hard exclusion of everything shown, the second proposal left 7 of 7 days open.
  - One recipe that alone fits a 35 to 40 g gap under 480 kcal still came up on 4 of 7 days. The repeat line is there for that case.
  - Slice (c) commits this library as a fixture next to its test, so the claims can be run again.
  - **Revision, 2026-12-06, measured on the committed fixture** (`packages/types/src/__tests__/fixtures/gapLibrary.ts`, the TypeScript rule). The claims above came from the Python copy and do not all hold for the committed library and rule.
    - The first proposal for five weekdays after 1030 kcal and 72 g closes 4 of 5 days. Monday stays at 2085 kcal and 147.5 g, 2.5 g under the floor.
    - Cause: on Monday seven items tie on protein quarters (2 of 4) and on recency. Burrito plate (890 kcal) is the only one in calorie quarter 4 of the 870 kcal to the lower bound, so it goes first. That leaves 280 kcal of room. Chicken fillet (165 kcal) follows, 115 kcal are left, and the smallest item, Rahka at about 148 kcal, does not fit.
    - The library can close Monday: Chicken curry, Chicken fillet and Rahka come to about 1963 kcal and 180.8 g. The greedy rule does not reach that set. This is the cost of the rejected exhaustive search, not an implementation fault.
    - The second proposal, with the first as `shownBefore`, closes 3 of 5. It leaves Wednesday open, which the first closed. It also puts the saved meal Burrito plate with the food Chicken fillet on both Wednesday and Friday, with no repeat line, because repeats cover recipes only.
    - The rule stays as designed until Artur decides (`TODO.md`, "Needs a decision from Artur"). The fixture assertions in `gapFill.test.ts` pin these measured results and say so in their names.
    - Copy, decided for slice (d): `day.fill.notReached` reads "This proposal does not bring the day's plan to the floor and the range.", in place of the line that said the app gets no nearer. Slice (d) words `day.fill.nothingFits` "Nothing in your library fits within 2200 kcal for this day.", because the catalog's judgement-word test refuses "under".
- **The list is a read.** It is never patched into the cache. A write drops it and it is read again, so the order on screen is always the server's.
- **Additive for one deploy.** A web build from before this change ignores `gap` and calls none of the new routes. Slice (b) merges after (a) has deployed, and (d) after (c). The one new value an old build can meet, `entries.planned`, is covered in "The record on screen".
- **Bounds.**
  - A list read covers the day, every active recipe with its lines (as the log sheet reads them), every active saved meal, at most 200 favourites, and the distinct uses within 56 days either side. For a person who logs daily that is a few hundred rows.
  - Ranking is linear in the number of candidates.
  - A fill reads its range's summaries once (at most 42 days), the candidates once and the uses once. It ranks at most 14 days of 6 steps each.
- **Imports.** The backend uses NodeNext, with `.js` on relative imports. The web uses Bundler, without them.

### Rejected alternatives

| Alternative                                                        | Why it was rejected                                                                                                                                                                              |
| ------------------------------------------------------------------ | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| A score that blends protein and calories into one number           | A continuous score never ties, so the requirement's tie-break by recency never acts and the plan never varies. It is also harder to state in one sentence.                                       |
| The calorie band before recency                                    | Measured: the same two items on five weekdays out of five.                                                                                                                                       |
| An exhaustive search over item sets for the fill                   | It would find closures the greedy fill misses. But it cannot be told in a sentence, its cost grows with the cube of the library, and the fill would stop being "the top of the list, again".     |
| Storing proposals in a table                                       | A proposal lives for minutes. A table needs a migration, a cleanup and its own deletion rules, and the sheet already holds the proposal.                                                         |
| The gap as a third distance in the summary's Planned column        | Every summary line keeps the room of its longest form, measured to the pixel at four widths. A longer calorie line would move the entries on every phone.                                        |
| Repeating the summary's distances in the section                   | One figure with two wordings, and unlabelled. The section shows only the figure the summary lacks.                                                                                               |
| Scrolling the page after an add so the section holds still         | A hand-built correction that moves the summary and entries instead, fights momentum scrolling on iOS, and does not cover Undo. The rows change anyway, and the disarm already stops a stray tap. |
| A dismiss control per suggestion                                   | Ignoring a suggestion is doing nothing. A dismissal is state with no home, and it would need a migration.                                                                                        |
| **Different proposal** as a hard exclusion of what was shown       | Measured: left every day open on the second press.                                                                                                                                               |
| The fill opener in the week sheet's footer                         | It needs a footer row of its own on a phone, it changes the height the sheet holds, and it puts the button two levels away from the gap.                                                         |
| Applying a fill from an assistant with `log_*` item by item        | Not all or nothing. 84 calls would trip the limit of 30 a minute partway through. The Activity sheet would show N lines for one yes.                                                             |
| Recording the batch as `entries.copied` or as N `entry.added` rows | `entries.copied` renders "Copied N entries to {date}", which would be false. Request keys are unique per connection, and a replay reads one row.                                                 |
| A new sheet for changing a suggestion's amount                     | The log sheet's item views already do it, with figures, units and portions.                                                                                                                      |
| N single adds for **Add to plan**                                  | 20 requests on a weak signal, a partial result to explain, and an Undo spread over several requests.                                                                                             |

### Non-questions

- Settled by "no inference": the rule is arithmetic on stored figures. No model is involved.
- Settled by FR-GAP-07: the rule never looks at which entries make up the day, only at its planned reading and the uses.
- Settled by "planned is not eaten": the gap uses `withPlan`, and is labelled Planned wherever it shows. Everything the list and the fill add is planned, today included.
- Settled by "figures come from foods": a suggestion's figures are `entryFigures` on stored values. Estimates are never candidates.
- Settled by "overlays come from the library": the fill sheet is a `FormSheet`, and the swap sheet a `BottomSheet` in its `stacked` slot.
- Settled by the owner on 2026-11-15: the ranked list and the fill are both in the MVP.
- Settled by the orchestrator on 2026-12-05: the assistant's batch write ships in slice (c), the fill opens from the section heading, and there is no scroll correction.

## h) Open questions and risks

1. Past days get no gap and no list (0.1).
   > **Assumption:** today and later days only. Flip: drop the relation check in `gapOf`.
2. A favourite food that has never been eaten is left out of the list (0.2).
   > **Assumption:** it is left out. Flip: give it its first portion, or 100 g.
3. Recency counts uses after the day too (0.3).
   > **Assumption:** the nearest use in either direction counts. Flip: count past uses only.
4. Protein's upper bound filters nothing (0.7).
   > **Assumption:** only the calorie bound filters. Flip: add one more condition in `rankCandidates`.
5. These were not asked for: the rule line on screen, the caps of 6 items per day and 14 dates per fill, `POST /entries/plan`, and reading ahead the days either side.
   > **Assumption:** all of them are in. Each can come out on its own.

**A step before slice (c) merges: the role check.** Artur runs this once. It prints the two role names and never the database address:

1. `fly ssh console -a hovimestari-backend`
2. `cd /app/apps/backend`
3. `node --input-type=module -e 'import pg from "pg"; const c = new pg.Client({ connectionString: process.env.DATABASE_URL }); await c.connect(); console.log((await c.query("select session_user, current_user")).rows[0]); await c.end();'`
4. `exit`

The backend engineer checks the command against the live image before it goes to Artur. If the server needs TLS options for `pg`, they go into the command then. If the answer is `schema_admin` (directly, or as `fly-user` acting as it), slice (c) merges. If it is another role, the same migration still runs, because it creates nothing owned. The `TODO.md` item is then rewritten with that answer. Slices (a) and (b) do not wait for the check.

**Risks.**

> **Risk:** adding `gap` to `DaySummarySchema` breaks web tests and fixtures that build a `DaySummary` by hand, or that compare whole days with `toEqual`. Slice (a) fixes them in the same PR, building them through `summarizeDay` where they do not already.

> **Risk:** an installed build older than slice (a) crashes its Activity sheet on the first `entries.planned` row. The slice order gives the time of (b) and (c) through the pipeline for builds to update. A build that has not updated recovers when the PWA picks up a new build.

> **Risk:** `listRecipes` reads every active recipe's lines on each list read, and the read ahead triples that. This is fine at tens of recipes. If a person keeps hundreds, the list read is the place to add a summary cache. That cache is not built now.

> **Risk:** the preview can go stale when another device or the assistant changes a day while the sheet is open. **Add to plan** still adds exactly what was shown, and the answered days show what is true. That is acceptable for a person and their own assistant.

> **Risk:** slices (b) and (d) both touch `messages/en.json`, `DayTab.tsx`, `GapSection.tsx` and `docs/app/day.md`. Slices (a) and (c) both touch `gap.ts` and `the-gap.md`. The slices run in order, each rebased on master.

## i) Docs

- **Feature docs.**
  - `docs/features/the-gap.md`, new, from `docs/_templates/feature.md`. In detail: "What the gap is", "The list", "How the list is ordered" (the rule in plain words, with a worked example), "Filling days", "A different proposal and swapping", "When the fill leaves a day open". How it works: the rule in code, the reads and their bounds, the API and the assistant tools. Slices (a) and (c).
  - `docs/features/days.md`: the `gap` field in the API paragraph, and a sentence in "Where a day stands" linking to the gap. Its requirements line drops "(positions only)". Slice (a).
  - `docs/features/quick-logging.md`: **+** on the Day tab's list (slice b). `POST /entries/plan` in the writes, the API table and "Writes from the web app" (slices c and d).
  - `docs/features/connected-ai.md`: the three read tools in "What an assistant reads" and the tools table, and `gap` on days (slice a). `plan_entries` in "What an assistant can change", the write tools, the count of write tools, the record's `entries.planned`, and the Activity sheet reading an unknown change as "Made a change" (slices a and c).
- **Page docs.**
  - `docs/app/day.md`: "From your library" under In detail, with its layout, data and focus (slice b). "The fill sheet" and **Fill days** in the section's heading row (slice d).
  - `docs/app/log-sheet.md`: the sheet opened on an item from the Day tab's list (slice b).
  - `docs/app/settings.md`, "Activity": the "Planned N entries" line (slice c), and "Made a change" for a change the build does not know (slice a).
- **Catalog.** A new section, "The gap", in `docs/features.md` after "Recipes", with the line: "**[The gap](features/the-gap.md)**: what a day's plan still lacks to reach the protein floor and the calorie range, the person's own recipes, saved meals and favourite foods ranked by one documented rule to add in one tap, and a proposal that fills the days they choose, to accept, swap, trim or ask again for." The Days line gains "and its gap". The Day page line gains "and what in the library would close its gap". The Connected AI line gains planning a proposal.
- **Link map.** A new `## The gap` group after Recipes:

  | Concept                      | Home                                  |
  | ---------------------------- | ------------------------------------- |
  | the gap                      | `features/the-gap.md#what-the-gap-is` |
  | the ranked list, suggestions | `#the-list`                           |
  | the rule, bands, recency     | `#how-the-list-is-ordered`            |
  | filling days, a proposal     | `#filling-days`                       |
  | swap, a different proposal   | `#a-different-proposal-and-swapping`  |
  | From your library            | `app/day.md#from-your-library`        |
  | the fill sheet               | `app/day.md#the-fill-sheet`           |

- **App rules.** The new section and rule 10 in `appRules.ts`, `the-gap.md` in `APP_RULES_SOURCES`, and a re-stamp of every doc a slice changes.
- **TODO.md.** Slice (a) changes nothing there. Slice (c) rewrites the role item with Artur's answer, or deletes it once (c) has deployed.

## j) Implementation plan

Four slices. Each is its own branch from `origin/master` and its own PR through the whole pipeline, and each is usable alone. The orchestrator invokes each engineer. Each engineer invokes the validator. The validator invokes the ui-validator for (b) and (d), and the reviewer otherwise. The ui-validator invokes the reviewer. After the reviewer passes, the orchestrator invokes the documentation-specialist. Every agent logs its start and end in `logs.txt`. Each new test is run once against the code without its fix, to confirm it fails there.

### Slice (a): the gap, the list and the record guard. Backend and MCP

Usable alone: Artur's assistant reads the gap on every day, and the ranked list through `get_suggestions`. The Activity sheet survives an action it does not know.

- **Files.**
  - `packages/types/src/dayGap.ts` (new: `DayGapSchema`, `gapOf`).
  - `packages/types/src/gap.ts` (new: `SuggestionAddSchema`, `GapItemSchema`, `SuggestionSchema`, `SuggestionListSchema`, `SuggestionsQuerySchema`, `rankCandidates`).
  - `packages/types/src/days.ts`, `recipeFilter.ts` (export `byNameThenId`), `index.ts`.
  - `apps/backend/src/services/reads/gap.ts` (new: `getSuggestions`, `candidatesOf`, `usesOf`).
  - `routes/days.ts`.
  - `mcp/tools/gap.ts` (new: `get_suggestions`), `mcp/tools/index.ts`, `mcp/tools/days.ts` (descriptions), `mcp/appRules.ts`.
  - `scripts/mcpSmoke/checks.ts`.
  - `apps/web/src/app/(app)/settings/_components/changeText.ts`.
  - Web fixtures that the new `gap` field breaks.
- **Tests.**
  - `packages/types/src/__tests__/dayGap.test.ts`:
    - Pinned example: with targets of 1900 to 2200 kcal and 150 to 200 g, a planned 1030 kcal and 72 g gives `proteinToFloorG` 78, `energyToLowerKcal` 870 and `energyToUpperKcal` 1170.
    - 129.9 g planned against a floor of 130 gives 0.1. 130.0 gives 0.
    - Negative: null on a past day and on a day without targets. Never null on today with targets, also with no entries.
    - The module loads alone and through `days.ts` in either order, so no cycle.
  - `packages/types/src/__tests__/gap.test.ts`:
    - A 690 kcal, 45 g item is band 2 for protein and band 3 for calories.
    - A 1171 kcal item is never listed without `includeOver`. With it, it comes after every fitting item.
    - `overCount` is the same with and without `includeOver`.
    - `limit` caps the fitting rows and the over rows separately.
    - The over rows are ordered by kcal past the bound, then by the rest of the rule.
    - FR-GAP-07: an empty day, and a day whose entries are an estimate and a food that is not a favourite adding up to the same reading, rank the same.
    - Recency: an item on the day itself ranks last in its band. An item planned tomorrow ranks after one eaten 3 days ago.
    - The higher calorie band comes first within equal recency.
    - Shuffled input gives the same output.
  - `services/reads/__tests__/gap.db.test.ts` on Postgres:
    - Archived and deleted recipes and meals are left out, and so is a never-eaten favourite.
    - A favourite's last portion is weighed at its grams now.
    - Uses more than 56 days away are ignored.
    - Another user's entries are never counted.
    - A batch entry counts as its recipe.
  - `routes/__tests__/days.test.ts` (suggestions: query parsing, a past day, `today`). `mcp/__tests__/readTools.db.test.ts` (`READ_TOOL_NAMES`, `get_suggestions`). The app rules stamp test. The import boundary is unchanged.
  - `changeText.test.ts`: an unknown action gives `unreadable`, and `spokenText` of it does not throw. This test fails on today's code.
- **Docs.** `the-gap.md` (the gap and the list), `days.md`, `connected-ai.md` (the read tools, and an unknown change in the record), `settings.md` (Activity), `features.md`, the link map rows, and the app rules stamps.

### Slice (b): the Day tab's section

Usable alone: the list on the Day tab, one tap into the plan, or the log sheet first. The heading row has no **Fill days** until slice (d).

- **Files.**
  - `components/day/GapSection.tsx`, `SuggestionRow.tsx` and `gapLine.ts` (new). `DayTab.tsx`, `DayLauncher.tsx`.
  - `components/foods/FoodSheet.tsx` and `useFoodSheetStack.ts` (new).
  - `lib/api/gap.ts` (new), `lib/queryKeys.ts`, `lib/queryOptions.ts`, `lib/invalidation.ts`.
  - `messages/en.json`, the hue allowlist test, and the day test harness's fake, which calls `rankCandidates`.
- **Tests.**
  - Each state in the table in (f). The Planned line is empty when Planned is within or past the range, and labelled when it is below. "≈" shows with an estimate.
  - **+** on today sends `status: "planned"`. This test fails if `statusAt` is borrowed from the log sheet, which sends eaten on today.
  - A **+** failure goes to the toast, and a gone item drops its row and reads the list again.
  - Order: a refetch that answers the same reading in another order keeps the rows' order. One that answers a new reading replaces it.
  - The section is disarmed from the press of **+** until the new list has rendered and settled. A press in between reaches no handler.
  - The checkbox stays after it is ticked. While the over rows load, the fitting rows stay.
  - The row body opens `FoodSheet` on that item's view, with its amount and Planned.
  - The suggestions for the days either side are read ahead.
- **ui-validator.** On a production build at 320 by 568, 375 by 667, 390 by 844 and 1280 by 800, in both themes, and on a real iPhone:
  - The summary and the entries do not move as the list arrives, loads, fails or goes offline.
  - After **+** and after Undo, the section moves by exactly one entry row.
  - A second tap during the change lands on nothing.
- **Docs.** `day.md`, `log-sheet.md`, `quick-logging.md`, `the-gap.md` (Where it appears), and the Day page line in `features.md`.

### Slice (c): filling days and the batch write. Backend and MCP

Usable alone: the assistant proposes a fill for any days and, on a yes, plans it in one call. **This slice merges after Artur's role check** (h).

- **Files.**
  - `packages/types/src/gap.ts` (`proposeFill`, `fillOutcome`, `repeatsOf`, the fill schemas). `entries.ts`, `results.ts`, `errors.ts`, `assistantChanges.ts` (`entries.planned`).
  - `apps/backend/drizzle/migrations/0016_*.sql` and its `meta`, generated.
  - `services/reads/gap.ts` (`proposeFillFor`, `fillAlternatives`). `services/writes/entryPlans.ts` (new). `services/writes/entries.ts` (export `valuesFor` and `removedOwnerOf`). `services/writes/recorded/entries.ts` (`recordedPlanEntries`).
  - `routes/fills.ts` (new), `routes/index.ts`, `routes/entries.ts`.
  - `mcp/tools/gap.ts` (`propose_fill`, `get_fill_alternatives`), `mcp/tools/index.ts`, `mcp/tools/writes/entries.ts` and `writes/index.ts` (`plan_entries`), `mcp/appRules.ts`.
  - `scripts/mcpSmoke/checks.ts` and `writeLeg.ts`.
  - `apps/web/messages/en.json` (the two error lines and `headline.entriesPlanned`), and `changeText.ts` (the `entries.planned` case).
- **Tests.**
  - `gap.test.ts` gains the replica library as a committed fixture, `packages/types/src/__tests__/fixtures/gapLibrary.ts`.
  - Invariants of the rule:
    - No day's planned kcal after the fill passes the upper bound.
    - At most 6 items a day, each once.
    - The fill only adds.
    - It never adds an item that covers 0 of every open need.
    - A recipe on two days is in `repeats`.
    - A day left open says `closes: false` and keeps the items reached.
    - `fillOutcome` from a `FillDay`'s `before` and `targets` equals its `after`.
  - Fixture assertions, labelled as such: the weekday fill does not propose the same pair on two weekdays in a row. A second proposal, with the first as `shownBefore`, differs on at least one day and keeps the fixture's closing days closed. (Revised 2026-12-06: it does not. It leaves Wednesday open, and the test pins the measured result. See the revision under (g).)
  - `entryPlans.db.test.ts`:
    - All or nothing when one source is gone.
    - A repeat answers `replayed`. An undone id stays undone. Another user's id answers 409.
    - Positions follow request order.
    - A plan and a recipe edit at the same time do not deadlock.
  - `migrations.db.test.ts`: the CHECK takes `entries.planned` and still refuses an unknown action.
  - MCP: `plan_entries` records one `entries.planned` row and replays it. The write-tools list test and the registries test. `readTools.db.test.ts` for the two read tools. The app rules stamps.
  - `changeText.test.ts`: the `entries.planned` headline and its lines.
  - Route tests for `/fills/*` and `/entries/plan`.
- **Docs.** `the-gap.md` (filling days, the API, the tools), `quick-logging.md`, `connected-ai.md` (`plan_entries`, the record, the number of write tools), `settings.md` (Activity), the app rules stamps, and `TODO.md` (the role item).

### Slice (d): filling days on screen

Usable alone: **Fill days** in the section's heading row, the preview, swap, remove, a different proposal, and **Add to plan** with Undo.

- **Files.**
  - `components/day/FillSheet.tsx`, `FillDays.tsx`, `FillProposal.tsx` and `SwapSheet.tsx` (new). `GapSection.tsx` (the button), `DayTab.tsx`.
  - `hooks/useFillActions.ts` (new), `hooks/useEntryActions.ts`.
  - `lib/api/fills.ts` (new), `lib/api/entries.ts`, `lib/invalidation.ts`.
  - `messages/en.json` and the hue allowlist test.
- **Tests.**
  - The days view lists the shown day and the six after it, ticks the shown day when it can be filled, and disables days without targets and days at the floor and range, each with its phrase.
  - A removal and a swap recompute the day with `fillOutcome` from the answer's `before`. Assert the figure itself, not a mock of the function.
  - The repeat line comes and goes with the repeat.
  - **Add to plan** pressed twice after no answer sends the same ids. Undo removes every id sent. The ids are the sheet's own and outlive 60 s.
  - The fill sheet refuses to close while the swap sheet is open.
  - Focus returns to **Fill days**.
  - Across states: each day's heading keeps its offset when an item of another day is removed or swapped.
- **ui-validator.** At the same four sizes and on a real iPhone:
  - The sheet's top edge and footer hold across both views and every request.
  - The heading row of the section is the same before and after **Fill days** is added.
  - The stacked swap sheet opens and closes over the fill sheet and follows the finger.
- **Docs.** `day.md` (the fill sheet, and **Fill days** in the section), `the-gap.md` (Where it appears), `quick-logging.md`, `features.md`.

| Step | Agent                    | Invoked by                                 | Work                                     | Exit check                                                                                     |
| ---- | ------------------------ | ------------------------------------------ | ---------------------------------------- | ---------------------------------------------------------------------------------------------- |
| 0    | reviewer                 | orchestrator                               | Design review, round 2                   | No open critical or major findings                                                             |
| 1    | backend-engineer         | orchestrator                               | Slice (a)                                | The pinned examples, the negative assertions and the `changeText` guard test pass. CI is green |
| 2    | frontend-engineer        | orchestrator, after (a) is deployed        | Slice (b)                                | The new tests fail on the unfixed code and pass after                                          |
| 3    | backend-engineer         | orchestrator, after the role check         | Slice (c)                                | The fill invariants pass, the migration test passes, `plan_entries` records one row            |
| 4    | frontend-engineer        | orchestrator, after (c) is deployed        | Slice (d)                                | As in step 2                                                                                   |
| 5    | validator                | each engineer                              | Validate against section 1               | Pass, or at most 2 fix cycles, then escalate                                                   |
| 6    | ui-validator             | validator, for (b) and (d)                 | A real browser and a real iPhone         | The properties that must hold between states, in (f), hold when measured                       |
| 7    | reviewer                 | ui-validator, or validator for (a) and (c) | Diff review, docs included               | No open critical or major findings                                                             |
| 8    | documentation-specialist | orchestrator                               | Catalog, feature and page docs, link map | `pnpm docs:check` reports zero findings                                                        |

## Resolved defaults (orchestrator, 2026-12-05, owner may veto)

- **Past days show no gap and no list.** A list there invites logging what was not eaten. Veto cost: one check in `gapOf` and its tests.
- **A favourite food never eaten is not a candidate.** The app has no amount of the person's for it. Veto cost: one branch.
- **Recency is the nearest use in either direction, within 56 days.** This gives variety across a planned week. Veto cost: one function.
- **Bands are quarters of the open need.** Coarse enough for recency to act. Veto cost: one constant and the measured tests.
- **The list sits after the entries at every width.** The entries keep the first screen. Veto cost: the Day tab's measured layout.
- **The section's Planned line shows only the room to the upper bound while below the range.** The summary shows the rest. Veto cost: one copy key and the line's room.
- **The list shows 5 rows, and Show more goes up to 20.** A phone's scroll length. Veto cost: two constants.
- **Fill days lives in the section's heading row and covers the shown day and the six after it.** The gap and its action are seen together. Veto cost: a week-sheet footer row instead.
- **The fill sheet ticks only the shown day.** Veto cost: one line.
- **A fill takes 1 to 14 dates and proposes at most 6 items per day, each once, each one covering some open need.** Veto cost: constants.
- **Amounts cannot be changed in the preview.** The entry sheet edits them afterwards. Veto cost: an amount field per item.
- **Different proposal counts everything shown as used on its day.** Measured with the Python copy to keep every day closed. The committed fixture does not bear that out: see the revision of 2026-12-06 under (g). Veto cost: the `shownBefore` rule.
- **Only recipes get the repeat line**, as FR-GAP-10 words it. Veto cost: `repeatsOf` takes meals too, and one more copy key.
- **The assistant plans a fill with `plan_entries`, recorded as `entries.planned`, with one migration of the CHECK.** Veto cost: drop the tool and the migration, and the assistant plans item by item.
- **Protein's upper bound filters nothing.** Veto cost: one condition.
- **Add to plan is one all-or-nothing request with one Undo.** Veto cost: a sequence of adds with partial results.
