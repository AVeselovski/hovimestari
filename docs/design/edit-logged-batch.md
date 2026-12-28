# Design: editing a logged batch

Status: built. An edit reaches every entry from the batch, as decisions 0.1, 0.4 (the read-only list) and 0.6 below say. For part of 2026-12-28 it reached one entry alone. [`batch-edit-one-entry.md`](batch-edit-one-entry.md#what-now-holds) says what stayed of that: line ids, what counts as the same, and the route for one entry. Where the two docs differ on those, that one holds.
Branch: `fix/edit-logged-batch`
Requested by: Artur, 2026-12-18: "I cannot edit [a logged batch]. I'd make a mistake, or change my mind on ingredient, and then I'm forced to delete and redo. Open recipe as expected opens the original recipe. Let's make and ship a fix for that, allowing editing batch log, and ship it asap."

This is the "R3b + R4b" of `docs/design/recipes.md` (`updateCook`, `PUT /cooks/:id`, `cook.changed`, Edit in the entry sheet), cut to the smallest change that solves the owner's problem. Where this doc and `recipes.md` differ, this doc wins: the edit adds no servings (0.4), a date-only change recomputes nothing (0.3), and a restore takes the batch's figures from the batch row instead of an edit rewriting `removed_entries` (g, "One basis, under concurrency").

## 0. Product decisions the owner may want to shelve

| #    | Fork                                                                                                                                 | Recommendation, and why                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                   | Cost if flipped                                                                                                                                                                                                                                                                                                                                                                                                                                                                                   |
| ---- | ------------------------------------------------------------------------------------------------------------------------------------ | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| 0.1  | An edit of a batch changes **every entry from it, eaten and past days included**, or only its planned entries from today on          | **Every entry.** FR-REC-13 says so by name ("every entry that comes from that cook, so that a pot eaten over several days is adjusted once"). The owner's own workaround today, delete every serving and log the batch again, already rewrites eaten past days. A batch is the day's own record of what was cooked, not a library source, so FR-DAY-07 does not protect it (the clarifying FR-DAY-07 wording already waits in `TODO.md`). This answers `recipes.md` decision 0.2, which `TODO.md` holds open "before the first change that lets a batch be corrected": the owner's request is that change | **Not undoable in the data.** The code flip is one predicate on the entries `updateCook` locks (`status = 'planned' AND date >= today`) plus a different line in the sheet. Every past entry an edit rewrote before a flip keeps its new figures. And the flip breaks the batch's one-basis rule (entries of one batch would show different serving figures), so `entryOf`'s single `cook.basis` assumption, `getCook`'s `entries` and the sheet's list would need per-entry figures. About a day |
| 0.2  | Where an edit starts                                                                                                                 | **Edit batch in the entry sheet of a serving from a batch**, beside Open recipe, where Log a batch stands on a plain serving. The entry sheet is the only place on screen a batch is visible. It opens the existing batch sheet loaded with that batch. One mount site, no second editor                                                                                                                                                                                                                                                                                                                  | A list of batches on the recipe's page: a new read (`GET /recipes/:id/cooks`), a new section, a second way into the same sheet. Additive later, nothing here changes                                                                                                                                                                                                                                                                                                                              |
| 0.3  | What recomputes                                                                                                                      | **A change to the servings or to any line recomputes the batch's figures from its foods as they are now, and rewrites every entry. A change of Made on alone changes no figure.** Consequence of `recipes.md` 0.15 (no per-line snapshot of food values): an own food edited since the batch was logged reaches the batch's entries at the next edit of its lines or servings, and only then. Fineli foods change only at an import                                                                                                                                                                       | Snapshot each line's values per 100 g on `cook_ingredients`: four columns, a backfill, `recipeBasis` fed from them. About a day, and a migration on a live table                                                                                                                                                                                                                                                                                                                                  |
| 0.4  | Whether the edit sheet also adds servings on other days or ticks other planned servings                                              | **No.** Editing corrects what went into the batch. Its servings are listed read-only, so the person sees exactly what a save changes. A serving's own amount, day and state change in its own entry sheet, as today                                                                                                                                                                                                                                                                                                                                                                                       | Show `CookServings`' add rows in edit mode and add `add` to `CookEditBody` (the `recipes.md` d.3 shape). Half a day, plus the toast counting days                                                                                                                                                                                                                                                                                                                                                 |
| 0.5  | Undo after saving an edit                                                                                                            | **No Undo**, as Log a batch has none. An Undo would send the old batch back, which recomputes from the foods now and so is not an exact undo. The edit can be edited again                                                                                                                                                                                                                                                                                                                                                                                                                                | An Undo that PUTs the batch as read when the sheet opened. Small, but inexact in the 0.3 case                                                                                                                                                                                                                                                                                                                                                                                                     |
| 0.6  | Warning before a save that changes other days                                                                                        | **A plain line in the sheet, no dialog.** The sheet lists every serving from the batch with its day and state, and says "Saving changes the figures of all 3 servings.". Nothing is lost by a save: the edit can be edited again                                                                                                                                                                                                                                                                                                                                                                          | A confirm dialog when a serving is eaten or past. One more sheet and one more press on every correction                                                                                                                                                                                                                                                                                                                                                                                           |
| 0.7  | Two devices, or the screen and an assistant, editing one batch at once                                                               | **The last save wins**, as a recipe's edit does. Each save sends the whole batch                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                          | A version token (`updatedAt`) in the body, 409 `cook_changed` and a footer line. Half a day                                                                                                                                                                                                                                                                                                                                                                                                       |
| 0.8  | A batch of a recipe deleted since                                                                                                    | **Editable.** A deleted recipe that days use is hidden, not gone, and still opens by its id. Editing its batch adds no entry. One rule for every serving from a batch: it has Edit batch                                                                                                                                                                                                                                                                                                                                                                                                                  | Hide Edit batch for a deleted recipe, and `updateCook` uses `ownRecipe`. One condition each side                                                                                                                                                                                                                                                                                                                                                                                                  |
| 0.9  | File separately: FR-REC-14's "save the changed version as a new recipe" has no way on screen                                         | **File separately** (`TODO.md`, ready to pick up). `POST /cooks/:id/recipe` and `save_cook_as_recipe` exist, the screen has no button. The edit sheet is the natural home for it later (`recipes.md` f.6 item 6)                                                                                                                                                                                                                                                                                                                                                                                          | None for this change                                                                                                                                                                                                                                                                                                                                                                                                                                                                              |
| 0.10 | File separately: `docs/app/batch-sheet.md` Known gaps says "A logged batch is changed by an assistant only." No tool changes a batch | **Fixed in this change**: the line goes, with the gap it describes                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                        | None                                                                                                                                                                                                                                                                                                                                                                                                                                                                                              |

## 1. Requirements validation

**Verdict: aligned.** FR-REC-11 to FR-REC-13 describe a cook that can be changed and whose changes reach every entry. What exists is logging only. Nothing in the ask conflicts with a requirement or a product rule.

| Requirement                     | How this design meets it                                                                                                                                         | Note                                                                        |
| ------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------- | --------------------------------------------------------------------------- |
| FR-REC-11                       | The edit takes the same changes as logging: an amount, a food swapped, a line left out or added, the servings it gave                                            | Batch wording waits in `TODO.md`. A new FR-REC-13 wording is proposed below |
| FR-REC-12                       | Figures recomputed from the batch's lines by `recipeBasis`. The recipe is never written                                                                          |                                                                             |
| FR-REC-13                       | Every entry whose `cook_id` is the batch takes the new basis, in one transaction, any day and state. A removed entry restored within ten minutes takes it too    | Decision 0.1                                                                |
| FR-REC-14                       | `cook.diff` is computed at read against the recipe now, so "batch with changes" follows the edit at once. `saveCookAsRecipe` copies the cook's lines as they are | Screen path for save-as-recipe: 0.9                                         |
| FR-DAY-05, FR-DAY-07            | The edit corrects the days' own records. Recipe and food edits still never touch a batch's entries                                                               | FR-DAY-07 clarification already in `TODO.md`, restated below                |
| FR-GROC-01                      | Servings from a logged batch are not on the grocery list. An edit attaches and detaches nothing, so the list does not change                                     | Pinned by a negative test                                                   |
| FR-AI-06, FR-AI-07              | `update_cook`, through the same `updateCook` the route calls, recorded as `cook.changed`                                                                         | "A feature ships with its assistant tools"                                  |
| No advice, planned is not eaten | Figures only. Both readings of every affected day come back in the answer                                                                                        |                                                                             |

**The problem, stripped of the mechanism.** After a batch is logged, nothing can change what went into it, so a mistake costs removing every serving and logging again. The owner's mechanism, "allow editing the batch log", passes the workaround test: the entry sheet already stacks the batch sheet through `useCookSheet`, the sheet already holds a batch's lines, marks and figures, and `GET /cooks/:id` already answers every field the sheet needs. Edit mode differs from log mode in where its lines start, what its servings section shows and what Save sends. Those are a mode, not workarounds. No second mount site, no duplicate control, no empty-state copy.

**Changes proposed that were not asked for** (each also in h):

1. A restore of an entry from a batch takes the batch's figures as they are now, not the figures it was removed with (g). Needed so an edit inside an Undo window cannot leave one batch with two figures.
2. In the entry sheet of a serving from a batch, "From the batch made on Sat 21 Nov." moves from the actions row to its own line just above it, since Edit batch takes its place in the row.

**Requirements wording proposed** (for `TODO.md`, needs a decision from Artur; the build follows it meanwhile):

- FR-REC-13, replacing the current text: "The system shall let a user change a logged batch, its day, its ingredients and the servings it gave, and shall apply the change to every entry that comes from that batch, eaten or planned, on any day, so that a pot eaten over several days is adjusted once."
- FR-AI-07, on top of the wording `TODO.md` already proposes: "log a batch of a recipe" becomes "log and change a batch of a recipe".
- FR-DAY-07, already proposed in `TODO.md`, unchanged: "The system shall keep the totals of a past day unchanged when a food, recipe or saved meal used on it is later edited or deleted. An entry the user attaches to a cook takes that cook's figures, and a correction to a cook recomputes every entry that comes from it, on any day, from its foods as they are then."

The `TODO.md` item "Recipes: whether correcting a batch changes days already eaten" is closed by this change (0.1), and the report to Artur states the consequence plainly.

## a) Overview

A serving from a batch gets **Edit batch** in its entry sheet. It opens the batch sheet loaded with that batch: Made on, It gave, its lines with their marks against the recipe, its live figures, and a read-only list of every serving from it. **Save** sends `PUT /cooks/:id` with the whole batch. The server recomputes one serving's figures from the batch's lines and its foods now, writes the batch, and gives every entry from it the new figures in one transaction, then answers the batch and the days its servings are on, so both readings of each day update at once. A connected assistant does the same with `update_cook`, recorded as `cook.changed` in Activity. No table changes. One migration adds `cook.changed` to the Activity action CHECK.

## b) Components and responsibilities

### Backend and shared types

| Component                                                                                                     | Change   | Owns                                                                                                                | Depends on                                                               |
| ------------------------------------------------------------------------------------------------------------- | -------- | ------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------ |
| `packages/types/src/cooks.ts`                                                                                 | modified | `CookEditBodySchema`, `CookEditResultSchema`, `CookEditLineDraftSchema`, their types                                | `CookLineBodySchema`, `cookLines`                                        |
| `packages/types/src/assistantChanges.ts`                                                                      | modified | `cook.changed` in `ASSISTANT_CHANGE_ACTIONS`, `CookEditFieldChangeSchema`, the `cook_change` summary                | `RecipeLinesChangeSchema`, `AssistantEntryLineSchema`                    |
| `apps/backend/src/services/writes/cooks.ts`                                                                   | modified | `updateCook` (split to `cookEdits.ts` if `cooks.ts` passes 500 lines)                                               | `readLineFoods`, `checkLine`, `cappedServingBasis`, `getCook`, `getDays` |
| `apps/backend/src/services/writes/entries.ts`                                                                 | modified | `restoreEntry`: an entry with a `cook_id` comes back with the cook's basis, read `FOR SHARE`                        | `cooks`                                                                  |
| `apps/backend/src/routes/cooks.ts`                                                                            | modified | `PUT /cooks/:id`                                                                                                    | `updateCook`                                                             |
| `apps/backend/src/services/writes/recorded/cooks.ts`                                                          | modified | `recordedUpdateCook`: before-read under the service's locks, the `cook.changed` record, replay through `replayCook` | `recordedWrite`                                                          |
| `apps/backend/src/services/recipeChanges.ts`                                                                  | modified | `cookEditChanges(before, after)`: date, servings and lines changed from the batch as it was                         | the lines comparison `editedChanges` runs                                |
| `apps/backend/src/mcp/tools/writes/cooks.ts`, `index.ts`                                                      | modified | `update_cook`                                                                                                       | `recordedUpdateCook`                                                     |
| `apps/backend/src/mcp/appRules.ts`                                                                            | modified | section 9's cook paragraph, write rule 9, re-stamps                                                                 |                                                                          |
| `apps/backend/drizzle/migrations/0020_cook_changed_action.sql` + snapshot, and the action CHECK in the schema | new      | `cook.changed` in `assistant_changes_action`                                                                        |                                                                          |

### Web

| Component                                                                                             | Change   | Owns                                                                                                                         | Depends on                                 |
| ----------------------------------------------------------------------------------------------------- | -------- | ---------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------ |
| `apps/web/src/lib/api/cooks.ts`                                                                       | modified | `getCook(id)`, `updateCook(id, body)`                                                                                        |                                            |
| `apps/web/src/hooks/useCookActions.ts` (new) wired into `useEntryActions` and the `EntryActions` type | new      | `saveCook`: counted against the batch's dates, applies the answer's days, the toast, re-reads days after an unconfirmed save | `counted`, `apply`, `afterCookUnconfirmed` |
| `components/recipes/useCookSheet.tsx`                                                                 | modified | `CookOpening.cookId`: reads the recipe and the batch before opening, both or nothing                                         | `readRecipeForForm`, `getCook`             |
| `components/recipes/CookSheet.tsx`                                                                    | modified | edit mode, by a `cook` prop                                                                                                  |                                            |
| `components/recipes/cookDraft.ts`                                                                     | modified | `editLinesOf(recipe, cook)`, `readCookEdit(draft)`                                                                           | `cookDiff`                                 |
| `components/recipes/CookBatchEntries.tsx`                                                             | new      | the read-only list of the batch's servings and the line under it                                                             |                                            |
| `components/entries/EntrySheet.tsx`                                                                   | modified | Edit batch, the batch line above the actions row                                                                             | `useCookSheet`                             |
| `app/(app)/settings/_components/changeText.ts`, `recipeChangeText.ts`                                 | modified | `cook.changed` in Activity                                                                                                   |                                            |
| `apps/web/messages/en.json`                                                                           | modified | the new copy (f)                                                                                                             |                                            |

## c) Data model

No table or column changes. A batch already stores everything an edit writes: `cooks.date`, `cooks.servings`, the four `basis_*` columns, `updated_at`, and its `cook_ingredients` rows. Line ids are referenced by nothing (`from_line_id` points at recipe lines, and nothing points at a cook line), so an edit may replace a batch's lines whole.

One migration, `0020_cook_changed_action.sql`, in the pattern of `0019_list_left_out_action.sql`:

```sql
ALTER TABLE "assistant_changes" DROP CONSTRAINT "assistant_changes_action";
ALTER TABLE "assistant_changes" ADD CONSTRAINT "assistant_changes_action" CHECK ("assistant_changes"."action" IN (
  -- every value of 0019, then:
  'cook.changed'));
```

Safe on the live table: every stored row holds an action of the old list, which the new list contains. The `ADD` validates under a short exclusive lock on a table of a few thousand rows. Rollback: the same two statements with the old list, valid while no `cook.changed` row exists.

## d) API interface

All under `/api/v1`, Bearer, the owner's own batch only.

| Method | Path         | Body           | Answers                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                          |
| ------ | ------------ | -------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| GET    | `/cooks/:id` |                | Unchanged. 200 `Cook`: recipe, date, servings, lines with `fromLineId`, figures, `diff`, every entry. 404 `cook_not_found`. The edit sheet reads this                                                                                                                                                                                                                                                                                                                                                                            |
| PUT    | `/cooks/:id` | `CookEditBody` | 200 `CookEditResult` with `outcome` `changed` or `unchanged`. 404 `cook_not_found` (unknown, another user's, not a uuid, purged). 400 `invalid_request`, `invalid_date`, `recipe_servings_invalid`, `recipe_lines_required`, `recipe_lines_too_many`, `recipe_serving_too_large`, or a refused line with its `line` (`food_not_found`, `portion_not_found`, `entry_grams_invalid`, `entry_count_invalid`, `line_name_required`, `line_name_too_long`, `line_note_too_long`, `written_amount_invalid`). 409 `ingredient_id_taken` |

No new error codes. Every code above already has its catalog line.

```ts
// packages/types/src/cooks.ts

/**
 * `PUT /cooks/:id`: the batch whole, as the batch sheet holds it. Its lines
 * replace the batch's lines. A line keeps the id it is sent with. The
 * entries from the batch are not named: every one of them takes the result.
 */
export const CookEditBodySchema = z.object({
  /** The day it was made. */
  date: IsoDateSchema,
  /** What the batch gave, a whole number from 1 to 100. */
  servings: RecipeServingsSchema,
  lines: cookLines, // CookLineBodySchema[], 1 to 60, distinct ids, distinct fromLineIds
});

/** What `PUT /cooks/:id` answers: the batch, and every day one of its entries is on. */
export const CookEditResultSchema = z.object({
  cook: CookSchema,
  days: z.array(DaySchema),
  outcome: z.enum(["changed", "unchanged"]),
});

/** A line of a batch an assistant changes: a draft line, with the id get_cook gave it to stay that line. */
export const CookEditLineDraftSchema = z.discriminatedUnion(
  "counted",
  [
    z.strictObject({ id: z.uuid().optional(), ...countedLineFields, fromLineId: FromLineIdSchema }),
    z.strictObject({ id: z.uuid().optional(), ...notCountedLineFields, fromLineId: FromLineIdSchema }),
  ],
  { error: "invalid_request" },
);

export type CookEditBody = z.output<typeof CookEditBodySchema>;
export type CookEditResult = z.infer<typeof CookEditResultSchema>;
```

```ts
// packages/types/src/assistantChanges.ts

/** What an edit of a batch changed, from the batch as it was. */
export const CookEditFieldChangeSchema = z.discriminatedUnion("field", [
  z.object({ field: z.literal("date"), from: IsoDateSchema, to: IsoDateSchema }),
  z.object({ field: z.literal("servings"), from: z.number().int(), to: z.number().int() }),
  RecipeLinesChangeSchema, // added, removed, changed, reordered
]);

// In AssistantChangeSummarySchema:
// cook.changed: the batch as it is after the change, what changed from the batch as it was,
// and every entry from it, with its figures after.
z.object({
  entity: z.literal("cook_change"),
  recipeName: z.string(),
  date: IsoDateSchema,
  changes: z.array(CookEditFieldChangeSchema),
  entries: z.array(AssistantEntryLineSchema),
}),
```

**Concurrency rule:** the last save wins (0.7). A repeated PUT after a lost answer writes the same batch again, or answers `unchanged`, so it is safe to resend with no idempotency key.

**One deploy.** The route, the tool and the action are additive. An old web app never calls `PUT /cooks/:id`. Its Activity shows a `cook.changed` row through `changeText`'s `default` branch as "Made a change" with no lines, until it updates. The restore change returns the same shape. A new web app on an old server (Vercel can land before Fly) answers 404 on the PUT, which the sheet shows as its footer failure line. Merge order in i) removes that window.

## e) Data flow

**Opening.** In the entry sheet of a serving from a batch, Edit batch calls `cook.open(opener, { recipeId, cookId: entry.cook.id, entry, day: entry.date })`. `useCookSheet` reads the recipe (`readRecipeForForm`, its 30-second copy allowed) and the batch (`getCook`, always fresh, `queryKey: ["cooks", id]`, `staleTime: 0`) in parallel, the button `aria-busy` meanwhile. Both answer and `mayOpen` still holds: the sheet opens with `{ recipe, cook }`. Either fails: nothing opens and the entry sheet's footer says why, as Log a batch does today. Offline: the same offline line.

**Saving.** `readCookEdit` builds the body from the kept lines in order. `saveCook({ cookId, body, name, dates })`, with `dates` the batch's entry dates from the read, goes through `counted(dates, …)` so the day reads hold, then `PUT /cooks/:id`.

`updateCook(ctx, cookId, body)`, one transaction:

1. `lockUserForWrite` (key share).
2. Read the cook's `recipe_id` with no lock. Unknown or another user's: 404 `cook_not_found`.
3. The recipe row `FOR SHARE` by id and user, **not** through `ownRecipe`, so a hidden recipe is taken (0.8). Gone: 404 `cook_not_found`, since a recipe's hard delete cascades its cooks.
4. The cook `FOR NO KEY UPDATE` by id and user. Gone meanwhile (purged): 404 `cook_not_found`. `NO KEY UPDATE`, not `UPDATE`, so an entry insert's foreign-key check (`FOR KEY SHARE` on the cook, from an add with `cookId` or a restore) is not blocked by it.
5. Compare the body with what is stored: date, servings, and the lines in order by id, `fromLineId`, food, grams or portion and count, written amount, name and note. All equal: answer `unchanged` and write nothing, even when a food changed since.
6. Only the date differs: update `cooks.date` and `updated_at`, answer `changed`. No basis, no entry is touched (0.3).
7. Otherwise: `readLineFoods` with `known` = the recipe's line foods and the cook's current line foods, `{ lock: true }`. `checkLine` on each line, a refusal answers its code and `line`. `cappedServingBasis` over the counted lines and `servings`. Null: 400 `recipe_serving_too_large`, nothing written.
8. Write the cook row (date, servings, basis, `updated_at`). Delete its `cook_ingredients` and insert the lines as sent, positions in order (`lineRow`, shared with `createCook`). A unique violation on `cook_ingredients_pkey`: 409 `ingredient_id_taken`.
9. Lock every entry with `cook_id = id` of the user `FOR NO KEY UPDATE` in id order. When the new basis differs from the stored one, set the four `basis_*` columns and `updated_at` on all of them. Status, date, servings, position and `eaten_at` never change.
10. After commit: answer `{ cook: getCook(id), days: getDays(dates of its entries), outcome: "changed" }`.

**On screen.** The answer's days go into the cache as every entry write's do (`apply`), so each affected day's two readings, its rows and its "batch with changes" mark update at once. `["cooks", id]` takes the answer's `cook`. Both sheets close in one update and the toast says "Saved the batch of Shakshuka.". No Undo.

**Failures.** As the sheet's log path: a line refusal under its line with focus there, a field refusal under its field, anything else in the footer through `useFailureLine("full", "save")`. Offline: "You are offline. Changes need a connection.". No answer or a server fault: the unconfirmed line, the batch's days read again, and the next press sends the same PUT, which is safe. `ingredient_id_taken`: new ids for the lines and "This could not be saved. Try again.". `cook_not_found`: its catalog line, "This batch is no longer there. Close this and open it again.".

**The assistant.** `update_cook` → `recordedUpdateCook` → `recordedWrite({ before, run: updateCook, record })`. `before` takes the same locks in the same order (user, recipe `FOR SHARE`, cook `FOR NO KEY UPDATE`) and reads `getCook` under them. `record` on `changed` only: `cook.changed`, `entityIds: [cook.id, ...cook.entries ids]`, the `cook_change` summary from `cookEditChanges(before, after)`. A replay by `requestKey` answers through `replayCook`.

## f) Frontend architecture

### The entry sheet

For a serving from a batch, the recipe block under the figures reads, top to bottom:

1. "From the batch made on Sat 21 Nov." with " It differs from the recipe." while it does, `data-entry-batch`, `text-sm text-ink`, on its own line. (Moved from the actions row.)
2. The actions row, unchanged in height (`min-h-11`): **Open recipe**, then **Edit batch** (`btnText`, `aria-haspopup="dialog"`, `aria-busy` while reading, `data-edit-batch`). Dimmed and described by the why line while the sheet is dirty, as Log a batch.
3. The why line, its room kept, "Save or cancel first." while dirty.

A plain serving keeps Open recipe and Log a batch as today. Every serving from a batch has Edit batch, a deleted recipe's too (0.8). Within one sheet nothing moves between states: the batch line is there for the sheet's whole life, and the why line keeps its room.

### The batch sheet in edit mode

`CookSheet` gains `cook?: Cook`. With it:

- **Title** unchanged, "A batch of Shakshuka".
- **Made on** starts as `cook.date`. **It gave** starts as `cook.servings`, its line still "The recipe makes 2.".
- **Ingredients** start from `editLinesOf(recipe, cook)`: for each recipe line in its order, the cook line whose `fromLineId` is that line (its own id, `leftOut: false`), or the recipe line itself under a new id with `leftOut: true` when none is. Then every other cook line in its stored order, which `cookDiff` counts as added: a line with no `fromLineId`, or one naming a recipe line the recipe no longer holds. So the marks `lineMarks` draws equal `cook.diff`, and Reset, Leave out, Put back and Add ingredient behave as when logging.
- **Figures** as now, live from `batchFigures`.
- **Servings from this batch** is `CookBatchEntries`, read-only: one row per entry of `cook.entries`, "Sat 21 Nov · 1 serving · Eaten", in the batch's order, then a muted line: "Saving changes the figures of this serving." for one, "Saving changes the figures of all 3 servings." for more. No ticks, no add rows, and `useOtherServings` reads nothing in edit mode (an `enabled` flag, since the hook cannot be skipped).
- **Footer** Cancel and **Save** ("Saving…" busy). Save waits only while the app asks for today (`actions.holding`). Save with nothing changed closes the sheet and sends nothing.
- Dismissal, focus, the one-height rule and the line sheets are the log mode's, unchanged.
- No `sameBatch` check: a PUT is not an add, and a resend writes what is on screen.

`CookSheet.tsx` is 487 lines and the file limit is 500. The engineer moves the refusal mapping (`failed`, `FIELD_OF`, `ID_TAKEN`) into `cookFailure.ts` and the read-only list into `CookBatchEntries.tsx`, so the sheet stays one component with one mode prop and under the limit. Not a second sheet.

### Copy (`apps/web/messages/en.json`)

| Key                             | Text                                                                                                                            |
| ------------------------------- | ------------------------------------------------------------------------------------------------------------------------------- |
| `entries.sheet.editBatch`       | Edit batch                                                                                                                      |
| `recipes.cook.save`             | Save                                                                                                                            |
| `recipes.cook.saving`           | Saving…                                                                                                                         |
| `recipes.cook.entryRow`         | {day} · {amount} · {status} (or reuse `servingOn` plus the existing Eaten and Planned words, whichever the catalog already has) |
| `recipes.cook.editReaches`      | {count, plural, one {Saving changes the figures of this serving.} other {Saving changes the figures of all # servings.}}        |
| `recipes.cook.tryAgainSave`     | This could not be saved. Try again.                                                                                             |
| `toast.savedBatch`              | Saved the batch of {name}.                                                                                                      |
| `settings…headline.cookChanged` | Changed a batch of {name}                                                                                                       |
| a date change line in Activity  | Made on {date}, was {from} (the engineer fits it to the existing change-line pattern)                                           |

### Activity

`changeText` gains `case "cook.changed"`: the headline, the batch line ("Made 21 November 2026", `batchLine`), the servings and lines changes through the renderers `recipe.changed` uses, the date change, then one line per entry with its figures after (`cookEntryLine` without the attached word).

### Phone and desktop

Nothing new in layout. The sheet is the batch sheet at the tall size, stacked on the entry sheet. At 320 pixels the actions row holds Open recipe and Edit batch on one line (two short text buttons, `gap-x-6`). `ui-validator` measures that, the batch line wrapping at 320 and 375, the read-only list with a batch of five servings, both themes, and the date field's top across the dirty toggle in the entry sheet.

## g) Constraints and decisions

- **One editor.** The batch sheet in a mode, opened by the existing `useCookSheet` from the existing stack slot.
- **No new read route.** `GET /cooks/:id` answers every field the sheet needs.
- **Whole-batch PUT, lines replaced.** Cook line ids are referenced by nothing, so delete-and-insert is correct and simpler than the recipe's pairing rule. A line keeps its sent id, which lets the Activity record pair lines by id.
- **Lock order** matches `createCook` and every recipe write: user (key share), recipe (share), cook (no key update), own foods (share, id order), entries (no key update, id order). `addEntry` with a `cookId` (recipe share, then cook share) and `saveCookAsRecipe` (cook share, then foods) wait for an edit, or the edit waits for them. `purgeExpired` skips a held cook. A food edit holds its food before entries and never a cook. No cycle.
- **One basis, under concurrency.** Every entry from a batch carries the batch's basis. An entry removed during the Undo window can miss the edit's rewrite in two races (removed while the edit runs, or restored while it runs), and no statement order in the edit closes both. So **`restoreEntry` takes the basis from the cook**: when the removed row names a `cook_id`, it reads that cook `FOR SHARE` (waiting for an edit in flight) and restores the row with the cook's four `basis_*` values. The edit never touches `removed_entries`. Quick-logging's "a restore is exact" gains one stated exception: an entry from a batch comes back with the batch's figures now.
- **The assistant gets what the screen gets.** `update_cook` calls `updateCook`. The tool makes ids only for lines sent without one.
- **The rules text fits its caps** (measured on 6926a36: `APP_RULES` 11 991 of 12 000, `WRITE_RULES` 3 476 of 3 500):
  - Section 9's cook paragraph, before: "A batch is logged whether it differs from the recipe or was made as written, such as one pot whose servings go on several days. Every entry from a cook carries its figures. They are worked out when the cook is logged, from its foods as they are then. Editing a food or the recipe does not change a cook or its entries." After: "A batch is logged whether it differs from the recipe or was made as written. Every entry from a cook carries its figures. They are worked out when the cook is logged or changed, from its foods as they are then. Changing a cook changes all its entries, past ones too. Editing a food or the recipe does not." `APP_RULES` lands at 11 978.
  - Write rule 9, after: "9. Log a batch with log_cook, changed or as written, and change one with update_cook. Plain servings go in with log_recipe. Give each line from the recipe its fromLineId from get_recipe, and none to a line the batch added. Change the recipe only when asked." `WRITE_RULES` lands at 3 499. The opening capability sentence stays as it is: the tool list and rule 9 name the change.
- **`update_cook`** (`destructive: true`). Description: "Change a logged batch, given whole as get_cook answers it: the day it was made, the servings it gave and its lines. Every entry from it, eaten and on past days too, takes its new figures, worked out from its foods now. Changing only the day changes no figures. Nothing else on their days changes, and the recipe stays as written. Answers the batch and the days of its entries." Input: `requestKey`, `cookId`, `date` (`DayDate`), `servings`, `lines` (`CookEditLineDraftSchema`, refined by `distinctFromLines`, described: "The batch's lines whole. A line keeps its id and fromLineId from get_cook to stay that line. A line without an id is new. A line left out is removed."). Answer `data: { cook, days }`. Replay through `replayCook`. `get_cook`'s description adds "Read it before update_cook.".

**Out of scope:** adding or attaching servings in an edit (0.4), save-as-recipe on screen (0.9), a list of batches on the recipe's page (0.2), version tokens (0.7), per-line food snapshots (0.3), a batch dated after today (open in `TODO.md`).

### Rejected alternatives

| Alternative                                                                        | Why it was rejected                                                                                                                                                                    |
| ---------------------------------------------------------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| A second sheet, "Edit batch", beside `CookSheet`                                   | Two copies of the line editing, marks and figures. `TODO.md` already flags one copy of the recipe editor inside the batch sheet                                                        |
| Edit opens the recipe editor on the batch                                          | The editor writes recipes, has name, steps and tags, and has no marks against the recipe or list of servings                                                                           |
| Delete-and-relog under the hood (the web removes the entries and logs a new batch) | Not one transaction, loses entry ids, positions and `eaten_at`, and the Activity record would be a removal plus a log                                                                  |
| `PATCH` with line operations                                                       | More shapes and refusals for the assistant to learn. The sheet holds the whole batch anyway                                                                                            |
| The edit rewrites `removed_entries.row` basis keys (`recipes.md` c.2)              | Leaves two races open (g). Reading the cook at restore closes them with one statement's change                                                                                         |
| A new `GET /cooks/:id/edit` read                                                   | `GET /cooks/:id` answers everything                                                                                                                                                    |
| Reusing the `cook` summary of `cook.logged` for `cook.changed`                     | Its `changes` mean "from the recipe" and its entries carry `attached`. An edit's changes mean "from the batch as it was". One shape meaning two things would mislead the Activity text |

### Non-questions

- Whether figures may be typed into a batch: no, figures come from foods.
- Whether the recipe changes: never.
- Whether the grocery list changes: it cannot, since servings from a batch are not on it and an edit attaches and detaches nothing.
- Whether a batch's servings must cover its entries' servings: no such rule exists today and none is added. Entries keep their servings count and take one serving's new figures.
- Whether an edit changes an entry's state, day or servings: never.

## h) Open questions and risks

| #   | Question or risk                                                                                                            | Assumption, so work starts now                                                                    | Who                                     |
| --- | --------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------- | --------------------------------------- |
| h.1 | Decision 0.1, every entry including eaten past days                                                                         | Built as every entry. Stated plainly in the report to Artur, with the irreversibility             | Artur                                   |
| h.2 | The proposed FR-REC-13 and FR-AI-07 wordings                                                                                | The build follows them. `TODO.md` gets the item under "Needs a decision"                          | Artur                                   |
| h.3 | Not asked for: a restore of a batch's entry takes the batch's figures now                                                   | Built (g). The only way it shows is a restore after an edit, where the old figures would be wrong | Artur may veto, at the cost of the race |
| h.4 | Not asked for: the batch line moves above the actions row                                                                   | Built (f). The alternative, the line in the why slot, moves the date when dirty toggles           | Artur                                   |
| h.5 | 0.3's consequence: an own food edited since the batch was logged reaches its past entries at the next line or servings edit | Accepted, as `recipes.md` 0.15 decided. Said in `features/recipes.md`                             | Artur                                   |

> **Risk:** `CookSheet.tsx` is at 487 of 500 lines. Mitigation: the extraction in f, done first in the frontend slice.

> **Risk:** an entry write that locks entries and then a cook in the other order would deadlock with `updateCook`. None exists today: `addEntry` locks recipe then cook before inserting, restore locks the cook after deleting its removed row and before inserting. Mitigation: a race test for each (j), and `cooks.ts`'s lock-order comment updated.

> **Risk:** the web may deploy before the backend. Mitigation: the backend slice merges and deploys first, or the PR merges after the Fly deploy of the same commit is confirmed. A 404 meanwhile shows as the sheet's failure line, harmless.

> **Risk:** shared working tree. Other sessions may be on `TODO.md`, `apps/web/messages/en.json`, `appRules.ts` and `docs/features/*.md`. Rebase over them, never cross-file refactor. Re-stamp `APP_RULES_SOURCES` last, after the doc edits settle.

## i) Docs

- `docs/features/recipes.md`: a new home heading **### Changing a batch** after Logging a batch (what can change, what recomputes, every entry, a date change alone recomputes nothing, last save wins, a batch of a hidden recipe too). Cooks in code: `updateCook` and its locks, restore reading the cook. Services, API table (`PUT /cooks/:id`), the shapes paragraph. Known gaps: remove "A batch cannot be corrected once it is logged.". Where it appears: Day tab and batch sheet lines name Edit batch. Requirements line gains FR-REC-13.
- `docs/features/quick-logging.md`: the restore rule's exception for an entry from a batch.
- `docs/features/days.md`: only if its "figures that stay" text names a batch's entries as fixed. Check and adjust.
- `docs/features/connected-ai.md`: `update_cook` in what an assistant can change and the write tools, `cook.changed` in the action list and in the record of changes.
- `docs/app/batch-sheet.md`: the intro names Edit batch as a fourth way in. A new home heading **### Editing a batch** (what the sheet starts with, the read-only servings and its line, Save, the toast, failures). Route and entry: `cookId` on `CookOpening`, the two reads. Known gaps: remove "A logged batch is changed by an assistant only. The screen has no way to edit one.".
- `docs/app/day.md`, The entry sheet, item 3: Edit batch and the batch line above the row.
- `docs/app/settings.md`, Activity, if it lists actions.
- `docs/features.md`: the Recipes line, "One batch is logged with its own lines and servings, … and a changed line can be reset to the recipe's." gains "A logged batch can be changed, and every entry from it takes its new figures.". The Connected AI line: "logs a batch" becomes "logs and changes a batch".
- `docs/design/link-map.md`: rows for `features/recipes.md#changing-a-batch` ("changing a batch, update_cook, PUT /cooks/:id") and `app/batch-sheet.md#editing-a-batch` ("Edit batch, the batch sheet in edit mode").
- `apps/backend/README.md`: the migration line for `0020`, the route list.
- `apps/backend/src/mcp/appRules.ts`: the texts in g, and re-stamp `recipes.md`, `connected-ai.md`, `quick-logging.md` (and `days.md` if changed) in `APP_RULES_SOURCES`.
- `TODO.md`: close "Recipes: whether correcting a batch changes days already eaten" and "An entry from a batch could show what went into the batch" (Edit batch shows it). Add the FR-REC-13 and FR-AI-07 wordings to the existing wording item, and 0.9 under ready to pick up.

## j) Implementation plan

Each agent logs `[agent STARTED|DONE]` lines to `logs.txt`.

### Slice 1, backend (`backend-engineer`, then `validator`, then `reviewer`)

1. Types: `CookEditBodySchema`, `CookEditResultSchema`, `CookEditLineDraftSchema`, `cook.changed`, `CookEditFieldChangeSchema`, the `cook_change` summary. Unit tests for the schemas (refusals: no lines, 61 lines, a repeated id, a repeated `fromLineId`, servings 0 and 101).
2. Migration `0020` and the schema's CHECK list.
3. `updateCook` and `PUT /cooks/:id`. `restoreEntry` reads the cook's basis.
4. `recordedUpdateCook`, `cookEditChanges`, `update_cook`, registries count, import boundary, `appRules.ts` texts.
5. Docs: `features/recipes.md`, `quick-logging.md`, `connected-ai.md`, backend README, re-stamps.

Acceptance, `*.db.test.ts` on a real Postgres:

- **Shakshuka invariant.** A batch for 2, feta changed to 60 g, one serving eaten on Saturday and one planned on Sunday, plus a plain food entry on each day. Edit feta to 120 g: both servings' figures equal `entryFigures(cook.basis, 1 serving)` of the new basis, which equals `recipeBasis` over the new lines. Each day's eaten and with-plan readings change by exactly the serving's difference. The food entries' rows are byte-equal before and after. Negative: neither serving keeps the old basis, and neither takes the recipe's basis.
- **Servings.** 2 → 3: every entry keeps its servings count and status, and its basis is the new whole divided by 3.
- **Date only.** With an own food on a line edited in between: the entries' basis and `updated_at` are unchanged, and `cooks.date` is the new day.
- **Unchanged.** The same body: `outcome: "unchanged"`, no row's `updated_at` moves.
- **Lines.** A hidden own food kept on its line passes. A new line on a hidden food answers `food_not_found` with its `line`. Past the cap: 400 `recipe_serving_too_large` and nothing written.
- **Scope.** Another user's batch, a non-uuid and a purged batch: 404 `cook_not_found`. An id held by another account's cook line: 409 `ingredient_id_taken`.
- **Recipe untouched.** The recipe's row, lines and planned plain entries are byte-equal before and after.
- **Groceries.** The grocery list for the batch's days answers the same before and after.
- **Restore.** An entry removed before an edit and restored after it carries the new basis. A plain entry's restore is still exact.
- **Races**, in the pattern of `entryRaces.db.test.ts`: edit against restore, edit against remove-then-restore, edit against `addEntry` with `cookId`, edit against `saveCookAsRecipe`. After both commit, every entry from the batch carries `cooks.basis`, and nothing deadlocks.
- **Assistant.** `update_cook` records one `cook.changed` with the summary, a replay by `requestKey` records nothing more and answers the batch now, an `unchanged` call records nothing, a read-only key does not list the tool. `appRules.test.ts` passes within both caps.

### Slice 2, frontend (`frontend-engineer`, then `validator`, then `ui-validator`, then `reviewer`)

1. Extract `cookFailure.ts` and add `CookBatchEntries.tsx` with no behaviour change, so the existing `CookSheet` suites stay green.
2. `lib/api/cooks.ts`, `useCookActions.saveCook`, the `EntryActions` type and the `Pick`s that name `logCook`.
3. `cookDraft.ts`: `editLinesOf`, `readCookEdit`.
4. `useCookSheet` with `cookId`, `CookSheet` edit mode, `EntrySheet`.
5. Activity text, catalog lines.
6. Docs: `app/batch-sheet.md`, `app/day.md`, `app/settings.md`, `docs/features.md`, link map, `TODO.md`.

Acceptance:

- `editLinesOf`: left-out recipe lines in their place, added lines after, a `fromLineId` to a recipe line gone since counts as added. `lineMarks(recipe, editLinesOf(recipe, cook))` equals `cook.diff` for fixtures with a changed, a left-out and an added line.
- The sheet opened on a batch shows its date, servings, lines and marks, its figures equal to `cook.perServing` and `cook.whole` before any change, its servings listed with "Saving changes the figures of all 2 servings.". Save sends one `PUT /cooks/:id` with the kept lines, and no day read for other servings happens. A resend after no answer sends the same body. A line refusal lands under its line.
- `EntrySheet`: a serving from a batch shows the batch line and Edit batch, a plain serving Log a batch. Edit batch does nothing while dirty. Run each new test against the unfixed code and confirm it fails (failure mode 1).
- After a save, both sheets close, the toast says "Saved the batch of Shakshuka.", and the Day tab shows the new figures on every affected day from the answer, with no extra read.
- Activity renders `cook.changed`, and the `default` branch still reads an unknown action as "Made a change".
- `ui-validator`, production build, 320, 375, 390 and 1280, both themes: the entry sheet's date field does not move when it turns dirty and back (across-state), Open recipe and Edit batch share one row at 320, the batch sheet's box and footer hold still through an edit as in log mode, and a phone keyboard leaves Save in view. Then on Artur's iPhone after merge: the three-deep stack (entry sheet, batch sheet, picker).

### Then

The orchestrator invokes `documentation-specialist`, squashes, opens the PR. Backend deploys before or with the web (h, third risk).

## Resolved defaults (architect, 2026-12-18, owner may veto)

- 0.1 An edit reaches every entry from the batch, eaten and past included.
- 0.2 Edit batch lives in the entry sheet only.
- 0.3 Lines or servings changed recompute from foods now. Made on alone recomputes nothing.
- 0.4 The edit sheet adds and attaches no servings. They are listed read-only.
- 0.5 No Undo after saving an edit.
- 0.6 No confirm dialog. One line names how many servings change.
- 0.7 The last save wins.
- 0.8 A batch of a deleted recipe is editable.
- The sheet's title stays "A batch of Shakshuka". The button says Save.
- The toast is "Saved the batch of Shakshuka." with no day count.
- Save with nothing changed closes the sheet and sends nothing.
- "From the batch made on…" moves to its own line above the actions row.
- A restore of an entry from a batch takes the batch's figures now.
- The batch is read fresh for every Edit batch press. The recipe may come from its 30-second copy.
- Lines are replaced whole on save, each keeping its sent id.
- `update_cook` takes the batch whole, as `update_recipe` takes a recipe.

## Deviations (backend-engineer, Slice 1)

- **`lockCookForEdit` lives in `services/recipeValues.ts`**, beside `readCookForEntry`, not in a write module. `recorded/__tests__/screenPath.test.ts` counts every import from a module beside `recorded/` as a write service, so `recordedUpdateCook`'s before-read could not import the lock from `cookEdits.ts` and still call exactly one write service. Both `updateCook` and the before-read call it, so the two take the same locks in the same order.
- **`updateCook` is in `services/writes/cookEdits.ts`** (the split b) allows). `lineRow` and `cookRefused` are exported from `cooks.ts` and shared.
- **Step 9 runs on every recompute, not only when the basis moved.** It locks every entry from the cook in id order and updates the ones whose stored basis differs from the new one (`IS DISTINCT FROM`), so `updated_at` moves only on rows that change, and an entry that ever drifted from its batch is brought back. Same locks, same order.
- **`replayCook` reads the recorded dates of a `cook_change` summary too.** The `update_cook` replay drops its `entries`, so it answers `{ cook, days }` as a first call does.
- **The rules text.** The stored text on 6926a36 differed slightly from the "before" in g (it kept "On screen this is Log a batch." and ended rule 9 with "when the person asks"). The "after" wordings of g were applied as written, and the counts land as g says: `APP_RULES` 11,978, `WRITE_RULES` 3,499. `appRules.test.ts` pinned the old cook sentences and now pins the new ones. The fix batch reworded the cook sentences to say the figures are worked out when the cook is logged or its lines or servings change (a change of the day alone recomputes nothing), trimmed rules 3 and 7 of `WRITE_RULES` and restored "when the person asks" in rule 9: `APP_RULES` 11,988, `WRITE_RULES` 3,479.
- **Lock mode, as a test can see it.** Making the edit's cook lock `FOR SHARE` instead of `FOR NO KEY UPDATE` passed every race test of the slice, because the edit's own `UPDATE cooks` takes the no-key-update lock a moment later. The explicit lock closes the window where two edits both hold SHARE and deadlock on the upgrade. "Two edits parked behind a held own food both finish" stages it: a holder takes the batch's food `FOR UPDATE`, both edits park, and with the cook locked `FOR SHARE` one of them answers 503 after a `40P01`.
- **A line's `fromLineId` is a hint and never a change** (fix batch). `sameLine` ignores it. A body that differs from the stored batch only in hints answers `unchanged` and stores nothing, and a change of the day with a hint changed still writes only the day. A hint is stored when the lines are stored for another change. This is the smaller of the two ways the review allowed: the other, storing the hint in place and answering `changed`, needed a `cook.changed` record whose lines change names nothing.
- **`update_cook` keeps a stored hint** (confirm review). `cookEditChanges` strips `fromLineId` before comparing lines, so a hint alone is never a recorded line change. `CookEditLineDraftSchema.fromLineId` is optional with no default, and `recordedUpdateCook` fills a line sent by a held id with no hint from the batch it read under the locks (`editBody`, in `run`, which `recordedWrite` now hands the before-read). Explicit null clears it, and a new line has none.
- **`checkCookLines` in `writes/cooks.ts`** checks a batch's lines and works out its serving for both `createCook` and `updateCook`. The edit passes the batch's own foods as also known.

## Deviations (frontend)

- Activity text for `cook.changed`: a date change reads inside the batch line, "Made 21 November 2026, was 20 November 2026" (`part.batchMadeWas`), not as a separate line after the line changes.
- In edit mode, `startsInRecipe` decides Leave out against Remove. A batch line whose `fromLineId` names a recipe line deleted since reads as added and is removed, not left out.
- The focus-on-refused-field effect moved out of `CookSheet.tsx` into `useCookFocus.ts`, to keep the sheet under 500 lines (497).
- A new catalog key `recipes.cook.entryRow` ("{day} · {amount} · {status}") draws a row of the read-only servings list.
- Edit batch opens the batch sheet with no `entry` in `CookOpening`. The sheet starts wholly from the batch, so the entry sheet's unsaved values never reach it (Edit batch is dimmed while there are any).
- The edit sheet keeps the batch's lines in their stored order, not the recipe's. A recipe line the batch has none of stands left out before the first batch line that started as a later recipe line. So a save that changes only Made on sends the stored lines back field for field, `fromLineId` included, also one naming a recipe line gone since.
- No shared-shape misfits: `Cook`, `CookEditBody`, `CookEditResult`, `cookDiff` and `recipeBasis` from `packages/types` were used as they are.
- Fix round after validation and review: `recipes.cook.editReaches` is a plain string, "Saving changes the figures of every serving listed here.", with no count, since the rows show servings and the count was of entries. An answer of `unchanged` closes the sheets with no toast. Edit batch with no batch read (offline) is a failed read and never opens the sheet to log. On `ingredient_id_taken` in edit mode only lines new in the edit take new ids. `startState`, `renewLineIds` and `readBatchFields` live in `cookDraft.ts`, and `CookSheet.tsx` stands at 469 lines.
