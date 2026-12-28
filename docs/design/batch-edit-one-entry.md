# Design: Edit batch changes one entry

Status: built, then set aside the same day. **Edit batch changes the whole batch again.** Read [What now holds](#what-now-holds) first. The rest of this doc describes the change for one entry, which stands on the server alone.
Branch: `fix/batch-edit-one-entry`
Requested by: Artur, 2026-12-28: "when I edit a logged batch, I want to edit that entry only. The whole idea of logging a batch is that batch is unique. So I'm not understanding how and why would editing one change other log entries?"

This replaces decisions 0.1, 0.4 (the read-only list) and 0.6 of `edit-logged-batch.md`, and its section e "Saving". The rest of that doc stands. **Verdict: build.** The rule is settled. Only the mechanism is decided here.

**The rule.** Edit batch changes the entry it was opened from and no other entry, ever. When that entry's batch feeds another entry, the entry gets a batch of its own holding what was sent, and the old batch and its other entries stay byte-equal. When the entry is the batch's only one, the batch is changed in place. Logging one pot on several days stays as it is.

## What now holds

Artur, 2026-12-28, after this was live: "I think we need to return the 'whole batch' update, and not individual 'portions'." He had not known that one pot's servings can stand on several days. He had read "changes all its servings" as separate batches of one recipe changing each other. They never did, and never may.

- **A change of a batch reaches every entry from it**, eaten and planned, on every day, and no entry of any other batch. `PUT /cooks/:id` and `updateCook` are the way to do it, for good. Edit batch and `update_cook` both use them. `update_cook` takes `cookId`, and its record lists every entry. Decisions 0.1, 0.4 and 0.6 of `edit-logged-batch.md` hold again. Tests: `cookEdits.db.test.ts` and `cookEditTool.db.test.ts` pin both halves, the reach and the batch beside it.
- **`PUT /entries/:id/cook` and `updateEntryCook` stay, unused by the current web app and the assistant.** Installed web apps loaded while this design was live call the route until they update. It also waits for a later feature he asked for: choosing at the edit whether it is for this serving or the whole batch. The same goes for adding servings from a batch already logged. Neither is built, and both are in `TODO.md`. Do not remove the route as dead code.
- **What stays of this design, because it does not depend on one entry.** The body is compared without line ids or `fromLineId`s (section 3). A line id is kept only when the batch holds it, and the server gives any other (section 2), so `ingredient_id_taken` cannot happen on a change of a batch. A line counted in a portion removed since is the same line as its stored grams. The assistant's missing `fromLineId` is found by the line's id among the person's batches of the same recipe (`storedHints`), which an entry split off by the route still needs. The record pairs a line with a new id by its recipe line, then by content (`underHeldIds`).
- **What went.** `update_cook` by `entryId`, `replayUpdateCook`, and the pairing by the ids the lines were sent with: a batch changed in place keeps the ids it holds, so the stored ids say the same. A later choice for the assistant brings the last one back from `73dde31`.
- **Records made meanwhile** name one entry. `cook.changed` keeps its shape, so they still read right. A retry of such a call is refused by the tool's input schema and changes nothing.
- **The mark for removal on `PUT /cooks/:id` (section 2) no longer holds.** Both routes answer the web app from before and from after.

## 0. Choices the owner may flip

| #   | Fork                                           | Taken, and why                                                                                    | If flipped                                                                                                 |
| --- | ---------------------------------------------- | ------------------------------------------------------------------------------------------------- | ---------------------------------------------------------------------------------------------------------- |
| 0.1 | A word on screen about the other days          | **None.** The app does what he expects, so there is nothing to warn of                            | One catalog line. The answer would have to carry the old batch's count                                     |
| 0.2 | A change of Made on alone, on a shared batch   | **It moves this entry's day only**, by the same rule. Figures are copied, not worked out again    | A second rule for one field, against his words                                                             |
| 0.3 | An installed old web app, which names no entry | **Its call works as today**, all servings, as its own screen says. It goes at the clean-up (TODO) | Refuse it with 409 while the batch is shared: that app then cannot save, with a line that explains nothing |

**A cost he may not have seen, for the report.** One pot logged on Monday, Tuesday and Wednesday with a mistake in it now takes three edits. After the first, the other two keep the wrong figures and nothing on screen says so, a leftover still planned for Wednesday included. It is built as he asked. If it bites, the fix is an extra choice at Save for a shared batch, never a return to the silent rewrite. Nothing here blocks that.

## 1. Requirements

FR-REC-13 today says the opposite ("apply one cook's changes to every entry that comes from that cook"). Artur's word of today settles it, so this is drift to reword, not a conflict to escalate. Proposed wordings, for `TODO.md`, verbatim:

- **FR-REC-13**, replacing the text: "The system shall let a user change the batch a logged entry came from, its day, its ingredients and the servings it gave, and shall apply the change to that entry only. Every other entry from the same batch keeps its batch and its figures."
- **FR-AI-07**, on top of the wording already proposed: "log a batch of a recipe" becomes "log a batch of a recipe, change the batch of one entry".
- **FR-DAY-07**, replacing the clarification already proposed: "The system shall keep the totals of a past day unchanged when a food, recipe or saved meal used on it is later edited or deleted. An entry the user attaches to a batch takes that batch's figures, and a change to the batch of an entry works out that entry's figures again, and no other entry's, from the batch's foods as they are then."

FR-REC-11, 12, 14 and FR-GROC-01 hold as built. No table changes, no migration, no new error code.

## 2. API

| Method | Path                | Body                                                 | Answers                                                                                                                                                                     |
| ------ | ------------------- | ---------------------------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| PUT    | `/entries/:id/cook` | `CookEditBody` as it is: `{ date, servings, lines }` | 200 `CookEditResult` as it is: `cook` is the entry's batch after the write (a new `id` after a split), `days` is the entry's one day, `outcome` is `changed` or `unchanged` |
| PUT    | `/cooks/:id`        | unchanged                                            | Unchanged, for web apps that have not updated: every entry from the batch. Marked for removal in code and in `TODO.md`                                                      |

Refusals of the new route: 404 `entry_not_found` (unknown, another user's, not a uuid, removed). 400 `entry_kind_mismatch` for an entry from no batch. The body and line refusals `PUT /cooks/:id` has, less `ingredient_id_taken`, which can no longer happen.

**Why a route on the entry and not `entryId` in the old body.**

- **A repeat needs no memory.** The resource is "the batch of this entry". After a split whose answer was lost, the same request finds the entry on its new batch, which already holds what was sent, and answers `unchanged`. With `PUT /cooks/A { entryId }` the entry is no longer on A, and the server would have to guess whether that is a repeat.
- **The new web on the old server is safe.** The old body schema strips unknown keys, so `entryId` would be dropped and every entry rewritten without a word. An unknown path answers 404: nothing changes, the footer says "Something went wrong. Try again.", and the same press works minutes later.

**Line ids.** Nothing points at a batch line, so ids are the server's to give. A sent line keeps its id only when the batch being changed in place holds that id. Every other line gets a new one, and after a split all of them do. The person's sheet may hold ids of the old batch for as long as it likes. Both routes share this rule, so the shared code has no second branch (the old route then answers 200 where it answered `ingredient_id_taken`).

`CookEditBodySchema`, `CookEditResultSchema` and `CookEditLineDraftSchema` keep their shapes. Only their doc comments change.

## 3. What counts as the same

The body is compared with the batch the entry is on now, under its lock: date, servings, and the lines in order by food or name, amount, written amount and note. **The line's id and its `fromLineId` are not compared** (`sameLine` drops `line.id`).

| Sent, against the entry's batch | The batch feeds no other entry                                                   | It feeds another                                                                                                                                 |
| ------------------------------- | -------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------ |
| The same                        | `unchanged`, nothing written                                                     | `unchanged`, nothing written, **no split**                                                                                                       |
| Only the date differs           | `cooks.date` in place                                                            | New batch: the new date, and the servings, basis and line rows copied as stored. No food is read. The entry gets only `cook_id` and `updated_at` |
| Servings or a line differ       | Figures from the foods now, batch and lines rewritten, the entry takes the basis | New batch with the lines sent and figures from the foods now. The entry takes `cook_id` and the basis                                            |

**"Feeds another"** is one statement, so a removal or restore in flight is seen on exactly one side: another row in `entries` with this `cook_id`, or **any** row still in `removed_entries` with it, whatever its age. Not filtering at ten minutes is the predicate `orphanCook` uses. A stale row costs one split nobody sees, where a cutoff would race a restore that began a moment earlier.

A counted line still keeps a food the entry's batch or the recipe holds, hidden or retired since.

## 4. Server

- **`lockCookOfEntry(tx, ctx, entryId)`** in `recipeValues.ts`, beside `lockCookForEdit` (`screenPath.test.ts` forbids it in a write module). Read the entry's `cook_id` and `recipe_id` with no lock, take the recipe `FOR SHARE` (hidden too), take the cook `FOR NO KEY UPDATE`, then read the entry's `cook_id` again in a new statement. If it moved, or the cook is gone, repeat with the cook it names now.
- **`updateEntryCook(ctx, entryId, body)`** in `cookEdits.ts`: user key share, `lockCookOfEntry`, compare, then in place or split. It shares the compare, check and line writing with `updateCook`.
- **The entry is written last**, by `UPDATE entries … WHERE id = :entry AND user_id = :user AND cook_id = :locked`. No row means it was removed meanwhile: throw `entry_not_found`, and the whole transaction rolls back, new batch included.
- Answer: `getCook` and `getDay`, read after the commit, as today. An `unchanged` answer reads the entry's current batch.

**Lock order, unchanged:** user, recipe share, cook no key update, own foods share in id order, entry. The one new case is two cooks in one transaction: a retry of the loop holds the old batch and takes the newer. An entry only ever moves to a batch made in that moment, so the wait always runs from older to newer and cannot form a cycle.

| Race                                               | What holds                                                                                                                                         |
| -------------------------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------- |
| Two entries of one batch edited at once            | The second waits, then finds its entry alone and changes the batch in place, or splits too with a third there. Neither touches the other's entry   |
| One entry edited twice at once                     | The second waits, finds the entry on its new batch, and is judged against that. The same body: `unchanged`. Another: the last save wins. One split |
| Another serving restored                           | It is a removed row before and an entry after, so the edit splits either way. The restore takes the batch's figures, which are its own             |
| This entry removed                                 | Edit first: the removal keeps the new batch, and Undo returns it. Removal first: the edit answers `entry_not_found` and leaves no batch behind     |
| Servings added from the batch (`cookId` on an add) | The add holds the batch `FOR SHARE`. Add first: the edit counts it and splits. Edit first: the add takes the batch as it then is                   |
| Purge                                              | A batch with an entry is never an orphan. An old batch fed only by removed rows goes with the next purge after they do                             |
| Save as recipe                                     | Holds the batch `FOR SHARE`: it copies the batch before or after, never between                                                                    |

## 5. The assistant

**`update_cook` takes `entryId` in place of `cookId`.** Required, so "left out while the batch feeds several" cannot arise. A client holding the old tool shape is refused by the input schema and changes nothing.

- Description: "Change the batch one entry came from, given whole as get_cook answers it: the day it was made, the servings it gave and its lines. Only this entry changes. When other entries came from the same batch, this entry gets a batch of its own, with a new id and new line ids, and the others stay as they were. The entry takes new figures, worked out from the batch's foods now. Changing only the day changes no figures. The recipe stays as written. Answers the entry's batch and its day."
- `entryId`: "The entry's id, from get_day or from entries in get_cook. The entry must come from a batch."
- `lines`: as it is. `destructive: true` stays, with the comment "It rewrites the figures of the entry, an eaten one on a past day included."
- `get_cook`, `log_cook`, `log_recipe` and `save_cook_as_recipe` keep their texts. All four stay true.

**The record.** `recordedUpdateCook(ctx, via, entryId, args)`: `before` takes `lockCookOfEntry` and reads `getCook`. Action `cook.changed`, `entityIds: [the batch after, the entry]`, the `cook_change` summary with `entries` holding this entry alone. The Activity text needs no change, and older rows still list several entries. For the record only, each line after takes the id it was sent with when the batch before held it, else the id of the first unclaimed identical line before, as `keepingIds` does for recipes. Without that a split reads as every line removed and added.

**Replay** by `requestKey`: `replayCook` as it is. It reads the batch after the split by its id and answers `{ cook, days }`. A second call with a new key and the same body is `unchanged` and records nothing.

**Rule texts.** In section 9 of `APP_RULES`, "That reaches all its entries, past ones too. Editing a food or the recipe does not." becomes "A change reaches one entry, never the others. Editing a food or the recipe reaches none.": **11,987** of 12,000. It names no write tool, since a read-only key reads it too. `WRITE_RULES` does not change: **3,492** of 3,500. `appRules.test.ts` line 177 pins the old sentence and takes the new one.

## 6. The screen

**Goes in edit mode:** the section "Servings from this batch" and the line "Saving changes all its servings.". **Stays:** the title, Made on, It gave, Ingredients with their marks, Figures, Cancel and Save, the toast "Saved the batch of Shakshuka.". **New copy: none.** Logging a batch does not change at all.

Unused, so deleted:

- `CookBatchEntries.tsx`, and the catalog keys `recipes.cook.editReaches`, `entryRow` and `tryAgainSave`. `fromBatch` stays, for logging.
- `FormSheet`'s `footerNote` and its `footerLineId`, `FormError`'s `note`, `id` and `data-form-note`, `FormSheetActions`' `submitDescribedBy`, and `footerNote` in `ui/styles/fields.ts`. The batch sheet was their only user.
- `renewLineIds`' `cook` parameter: only a new batch can meet a taken line id.

Changed:

- `EntrySheet` opens Edit batch with `entry` beside `cookId`. `CookTarget` requires `entry` with `cook`. `CookSheet` uses it in edit mode for its id and its date, nothing else.
- `CookEditRequest` is `{ entryId, date, body, name }`. `saveCook` counts against that one day, caches the answer under `queryKeys.cook(answer.cook.id)`, and after no answer reads that one day again. `lib/api/cooks.ts` has `updateEntryCook(entryId, body)` in place of `updateCook`.
- **After a save that got no answer, Cancel closes the entry sheet too**, through the built `storedEarlier` path, and Save sends even when the fields are back where they started. Needed now: the entry may be on a new batch, and the entry sheet's copy would open the old one again and save it over the first edit. This closes the `TODO.md` item on old figures after such a Cancel.

## 7. Every other reader

A batch still has one set of figures that all its entries carry, so readers that rely on it stay right. They now meet more batches with one entry each.

| Reader                                                                   | Effect                                                                                                                                                                        |
| ------------------------------------------------------------------------ | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Entry sheet's line and "It differs from the recipe.", the day row's mark | Read the entry's own batch. Two servings of one pot can now say different days and marks, which is the point                                                                  |
| Save as recipe                                                           | Copies the batch it is given: after a split, the entry's new id                                                                                                               |
| Groceries                                                                | Leave out any entry with a batch. A split changes no list                                                                                                                     |
| Recents, last servings, last on a day                                    | Read the entry's recipe, servings and date. Unchanged                                                                                                                         |
| Copying                                                                  | Plans the recipe again. Unchanged                                                                                                                                             |
| Food in use                                                              | Any batch line counts. A split adds lines on the same foods                                                                                                                   |
| `cook.entries`                                                           | `get_cook` lists the entries still on that batch. `sameBatch`, for a repeated log, says "already logged as it was first sent" if one was split off meanwhile: right, and rare |
| `cook.servings`                                                          | Two batches may each say "gave 3" for one pot. Nothing adds batches up                                                                                                        |

## 8. Docs and `TODO.md` (in the slices, not now)

- `features/recipes.md`: Changing a batch rewritten to the rule above. A serving removed in the last ten minutes counts as another serving, so it comes back as it was. Cooks in code, the API table (new row, `PUT /cooks/:id` "for installed apps that have not updated yet"), the answer's `days`. `features/days.md` line 59, last sentence. `features/connected-ai.md`: `update_cook`, and `entity_ids` for `cook.changed`. `features/quick-logging.md`: true as it is, re-read only.
- `app/batch-sheet.md`: Editing a batch, Route and entry, the measured paragraph on the line above Save. `app/shell.md`: the sentences on a footer line that describes Save. `docs/features.md`: the Recipes, Connected AI and batch sheet lines. `link-map.md`: add `PUT /entries/:id/cook` to the changing-a-batch row. `apps/backend/README.md`: `cookEdits.ts` and the race suite. Re-stamp `APP_RULES_SOURCES` last.
- `TODO.md`, delete: the wording of the line above Save (line 9), whether eaten and past servings keep their figures (116), the alert region (190), the old figures after Cancel (194). Reword: 117 to the FR-REC-13 and FR-AI-07 texts above, 140 to the FR-DAY-07 text above, 119 ("Two have items of their own above" loses 0.2, now settled: one entry only), 191 (the entry is gone, not the batch), 447 (`APP_RULES` is 13 short). Add, ready to pick up: remove `PUT /cooks/:id`, `updateCook`, `rewriteEntries` and `lockCookForEdit` once installed apps have updated.

## 9. Rejected

| Alternative                                           | Why not                                                                                                                                |
| ----------------------------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------- |
| `entryId` on `PUT /cooks/:id`                         | Section 2: ambiguous repeats, and a silent rewrite of every entry on the old server                                                    |
| Always make a new batch, never in place               | One branch fewer, but every edit leaves an orphan batch until the next removal, and a batch id an assistant holds goes stale each time |
| One batch per entry at logging                        | Changes logging, which stays, and its answer, its record and its replay                                                                |
| Figures per entry on a shared batch                   | Breaks the one basis that the day read, `getCook` and a restore rely on                                                                |
| `update_cook` with `cookId` and an optional `entryId` | A refusal to word and a case to test for something required input prevents                                                             |
| `GET /entries/:id/cook` for the sheet                 | A second read of the same thing. The Cancel rule in 6 covers the one case that needed it                                               |

## 10. Plan

**Step 0, shared shapes, one small commit:** the doc comments in `packages/types/src/cooks.ts` and `assistantChanges.ts` say one entry. No schema changes, so both slices start at once from section 2.

**Slice 1, `backend-engineer`:** sections 2 to 5, the feature docs, the backend README, the stamps. Real Postgres, each new test seen failing without the change:

1. One pot on three days, the first eaten and past. Edit the second entry's feta. The other two entry rows, the old `cooks` row and its line rows are **byte-equal**, `updated_at` included, and so are both readings of the other two days. The edited entry's figures equal the new basis, and its day's readings move by exactly that difference. Negative: no other entry carries the new `cook_id` or basis.
2. The same body again, twice and at once: one new batch in all, `unchanged` after the first, line ids of the old batch accepted. Then a further edit still sent with the old line ids: 200, in place, no third batch.
3. The same batch sent for a shared entry: `unchanged`, the row count of `cooks` the same.
4. The date alone on a shared batch, with a line's own food edited since: this entry's batch has the new date and the old figures, the others keep their date.
5. An only entry: same batch id, in place. With a serving removed just before: a split, and the restored serving comes back exactly as it was.
6. Every race in section 4, in the pattern of `cookEditRaces.db.test.ts`, asserting the other entries' rows and that nothing deadlocks. Every entry still carries its batch's basis.
7. A line refused, a serving past the cap, the entry removed mid-way: nothing written, and no batch without an entry.
8. `PUT /cooks/:id`: its suites stay green, but for `ingredient_id_taken` and the kept id of a new line. The grocery list reads the same before and after a split.
9. `update_cook`: one record naming one entry, a changed line recorded as changed and not as removed and added, a replay after a split, a read-only key without the tool, both rule texts within their caps.

**Slice 2, `frontend-engineer`, in parallel, against `cookServer.ts` taught the split:** section 6, the page docs, `docs/features.md`, link map, `TODO.md`. Checks: the edit sheet shows no list and no line above Save. One `PUT /entries/:id/cook` goes out for the entry it was opened from. The other day in the cache keeps its rows and readings. After no answer, a second press closes as saved, and Cancel closes both sheets. The log sheet's suites pass untouched.

`ui-validator`, 320, 375, 390 and 1280, both themes: the edit sheet's box, footer and buttons hold still between states with the note gone, a one-line refusal moves no button, the room under Figures is that of any last section, and two servings of one pot, one edited, each read right on their day.

Then `validator` and `reviewer` per slice, `documentation-specialist`, and one PR. Every agent logs to `logs.txt`. Real-device check: Edit batch from a shared pot on Artur's phone after the merge.

## 11. Risks

> **Risk:** the web lands before the server. Edit batch then says "Something went wrong. Try again." for some minutes and changes nothing. Accepted.

> **Risk:** an installed old app still rewrites every serving, as it says on screen, until it updates. Say so in the report: he should close and reopen the app before he tries it.

> **Risk:** batches an old edit has already rewritten stay rewritten. Nothing stored the figures from before.

> **Assumption:** entries rewritten by the rule until today are not repaired, and he does not expect it.

## Resolved defaults (architect, 2026-12-28, owner may veto)

- `PUT /entries/:id/cook` names the entry. `PUT /cooks/:id` stays for old apps until a clean-up.
- A removed serving still in the table counts as another serving. Line ids are never compared and are the server's to give.
- Made on alone splits a shared batch and works out no figures again.
- `update_cook` takes `entryId`, required. `WRITE_RULES` does not change.
- No word on screen about other days. No new copy.
- Not asked for: Cancel after an unanswered save closes the entry sheet too (6).
