# Design: rows, kinds, "Log a batch", reset and un-eat (UI feedback of 2026-12-05)

Status: draft, revised after design review 1 (`ui-feedback-rows-review-1.md`, which binds the slices as written)
Branch of this doc: `docs/ui-feedback-design` (from master 589d39c). Each slice in (j) has its own branch from master.
Requested by: Artur, eight notes from using the live app on his iPhone, 2026-12-05. Verbatim copy and two screenshots in the orchestrator's scratchpad (`feedback-2026-12-05.md`, `day-tab-dark.png`, `log-as-made-dark.png`).

Item 7 ("as written" should be optional) was **withdrawn by Artur** during this design: he found he can already leave it out by choosing "None" as the unit, and he holds that keeping the words and the amount in step is the person's job. Nothing in this doc builds anything for it. (f) has a short section of proposals, none built, and `TODO.md` points at it.

## 0. Product decisions the owner may want to veto

The rest of this doc assumes every recommendation below.

| #    | Fork                                                                 | Recommendation, and why                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                          | Cost if flipped                                                                                                                                                                                                                                                |
| ---- | -------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| 0.1  | Kind on a row: a glyph, a word, or type                              | **A small glyph** in ink-muted at the start of the row's amount line, with the kind's word for a screen reader. Artur asked for a _visual_ distinction, seen at a glance down a list. A word costs 40 to 70 px on a line that already holds "2 × Medium piece · 110 g" at 320 px, and "MEAL · 1 meal" says the kind twice. Type (weight, italics) reads as emphasis. The words already in the amount line ("serving", "meal", "Estimate") stay.                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                  | A word instead: `KindMark` renders `section-label` text. One component, its tests, the 320 px checks of slice 3.                                                                                                                                               |
| 0.2  | Glyph on every item row, or only in lists that mix kinds             | **Every row that stands for an entry or a library item.** One rule, no per-list prop to get wrong.                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                               | A `showKind` prop on four row components, false in single-kind lists: six call sites.                                                                                                                                                                          |
| 0.3  | A catalogue food (Fineli or Open Food Facts): its own glyph, or none | **None, and no slot** (built in slice 3's second fix batch, decided by the orchestrator). The catalogue food is the most common row, and the three exceptions are what a glance looks for. An apple, the first draft's choice, read as fruit on "Monihyväsämpylä, Salonen". Fineli foods and products are one kind, as Artur grouped them ("direct food entry (fineli or scan)"). The first build kept an empty 16 + 6 px slot so every amount line started at one x. Measured on a production build at 375 px, that slot wrapped "per 100 g" onto a second line on nearly every food row in search and My foods, 20 px taller than master (Kanan rintafilee 95 to 115, Ruisleipä 95 to 115), in the most-used path, and under a flush second line such as a food's other-language name it read as a stray indent. Without it every catalogue food row has master's height and line breaks at 320 to 1280 (252 rows compared), and in a mixed list a marked row's text starts 22 px right of a catalogue row's. `KindMark` returns nothing for a kind with no glyph, one rule in `KindMark.tsx`. | Keep the empty slot on every row (the earlier choice): every amount line at one x, at the cost above. One line in `KindMark`, the helper `kindSlots.ts` and six suites. An apple (or a barcode for products) in the slot: one icon and one branch in `kindOf`. |
| 0.4  | Own food: keep "Yours" on `FoodRow`, or the own-food glyph           | **The glyph replaces "Yours".** Two marks for one fact would be two systems.                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                     | Keep both: one line.                                                                                                                                                                                                                                           |
| 0.5  | What the wash covers on a row with two press targets                 | **A press on the row's body washes the whole row, edge to edge, the mark's column included. A press on the mark or on "+" washes only that control's 44 px shape.** As in iOS lists, one press never looks like it did two things.                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                               | Not offered: the mark's press lighting the row reads as "opens".                                                                                                                                                                                               |
| 0.6  | From `md`, what "the edge" of a row is                               | **On a page, the column plus 12 px each side. In a sheet or a card, its own edge, at every width.** Text stays on the column's line, and the wash never starts at a letter.                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                      | Not offered: bleeding to the window from `md` runs into the next column.                                                                                                                                                                                       |
| 0.7  | The name for "Log as made"                                           | **"Log a batch"**, with "with changes" only in strings shown while the batch differs (full tables in (f), item 5).                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                               | Alternative B or C in (f): swap the strings. One catalog change, the docs' headings and the link map.                                                                                                                                                          |
| 0.8  | The sheet's submit button                                            | **"Log"**, as on the recipe page. The title already says "batch".                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                | "Log batch": one string.                                                                                                                                                                                                                                       |
| 0.9  | Where Reset sits                                                     | **In the row, where the chevron stands**, the slot Put back uses. One tap, visible.                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                              | In the picker's footer: one more tap.                                                                                                                                                                                                                          |
| 0.10 | What Reset puts back                                                 | **The whole recipe line the row started as**: food, amount, words, note. A swapped food is a change, and the mark names it.                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                      | Amount only: `resetLine` copies two fields, and a swapped line keeps its mark.                                                                                                                                                                                 |
| 0.11 | Swipe actions on rows                                                | **Not built.** (f), item 8. Un-eat and Reset get a visible one-tap control. A long-press menu from the installed library is possible and is filed for Artur, not built.                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                          | A swipe: a new slice larger than all of these together. A long-press menu: a slice of its own (`TODO.md`).                                                                                                                                                     |
| 0.12 | Un-eat: a tap on the eaten check marks the entry planned             | **Yes, with Undo**, the mirror of the circle.                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                    | The check stays an indicator: one branch, one test.                                                                                                                                                                                                            |
| 0.13 | Leave out a batch line in one tap from the row                       | **No, it stays two taps**: open the line, Leave out.                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                             | A Leave out control in the slot of unchanged lines.                                                                                                                                                                                                            |
| 0.14 | The past day's line "N planned entries were never marked eaten."     | **"… were not marked eaten."** One tap now turns an eaten entry back to planned, so "never" can be untrue. "not" is true in both cases and states no judgement.                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                  | Keep "never": one string.                                                                                                                                                                                                                                      |
| 0.15 | The kind's legend                                                    | **The Library segments, the log sheet's kind headings, and the entry sheet's line under its title** ("Recipe", "Saved meal", "Your food", "Food", "Estimate", each with its glyph). The entry sheet is where someone looking at the Day tab goes to ask.                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                         | Drop any of the three: one call site each. The entry sheet's line costs 20 px of its form.                                                                                                                                                                     |

## 1. Requirements validation

Verdict: **aligned**. The renamed screen drifts in wording from FR-REC-11, FR-REC-12 and FR-AI-07, which say "as made". Proposed wording is in `TODO.md` for Artur. The build follows the new screen name meanwhile, since the requirement names a capability the build still has.

| Requirement          | How this design meets it                                                                                                                                                                                                                                                                                                                                                | Note                                   |
| -------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | -------------------------------------- |
| FR-DAY-02, FR-DAY-15 | Every entry row shows its kind. An estimate keeps "≈" on its figures and "Estimate" in its amount line, and its glyph slot holds "≈".                                                                                                                                                                                                                                   |                                        |
| FR-DAY-11            | One tap on the empty circle still marks eaten.                                                                                                                                                                                                                                                                                                                          | Unchanged.                             |
| FR-DAY-12            | "turn an eaten entry back to planned": one tap on the check, with Undo. The entry sheet's choice stays.                                                                                                                                                                                                                                                                 |                                        |
| FR-DAY-13            | A past day still shows which entries are planned, worded "not marked eaten" (0.14).                                                                                                                                                                                                                                                                                     |                                        |
| FR-LOG-03, NFR-UX-03 | The log sheet's lists keep their order, rows and targets. No line is cut mid-word. Recipe and saved meal rows keep one figures line on a phone from 375 (at 320 "protein" leaves whole). Accepted wraps, 20 px each: long food lines at 320 and 375 ("per 100 g" moves whole), "1 serving · batch with changes" at 320 and 375, "Last 2 × Medium piece · 110 g" at 320. | Measured in slice 3 and its fix batch. |
| FR-REC-11, FR-REC-12 | Reset is a new way back to the recipe's line. A reset line is not "changed" (`cookDiff`). The screen calls it "Log a batch".                                                                                                                                                                                                                                            | Wording drift, `TODO.md`.              |
| FR-REC-14            | The entry's line says "with changes" only while the batch differs.                                                                                                                                                                                                                                                                                                      |                                        |
| FR-AI-07, NFR-AI-03  | Un-eat: `set_entries_status` takes `planned`. Reset: an assistant sends the recipe's line in `log_cook`. Kind: `get_day` returns `kind` and `food.source`.                                                                                                                                                                                                              | No new tool.                           |
| NFR-UX-05            | No gesture layer built by hand.                                                                                                                                                                                                                                                                                                                                         |                                        |
| NFR-UX-06            | The wash says which target a press hit (0.5).                                                                                                                                                                                                                                                                                                                           |                                        |
| Hue carries meaning  | Glyphs and wash use ink-muted and surface-raised. The hue allowlist test is untouched.                                                                                                                                                                                                                                                                                  |                                        |
| No judgement words   | No new string states a position.                                                                                                                                                                                                                                                                                                                                        |                                        |

**The problems, stripped of the proposed mechanisms.**

1. _Kind on a row._ Artur cannot tell at a glance a recipe, a saved meal, his own food and a catalogue food apart in a mixed list. Ours: a glyph on the three exceptions (0.1, 0.3).
2. to 4. _Rows to the edge._ Rows look boxed in: the rules stop at the gutter, and the wash stops at the check circle (screenshot: the wash on "Shakshuka" starts at the name's first letter). The row does not read as one thing. Accepted, with 0.5.
3. _The name._ "Log as made" suggests a prepared and an unprepared state. What it logs is one batch, which may or may not differ from the recipe.
4. _No way back from a changed line._ Put back exists for a left-out line only.
5. _Quick actions._ Frequent corrections cost several taps, un-eat above all ("I often log stuff as eaten accidentally"). Mechanism proposed: swipe rows, "if it can be done properly". Tested in (f), item 8: not built.

**Changes proposed that were not asked for:** the glyph legend (0.15), "Yours" removed (0.4), "Log" on the submit (0.8), "not marked eaten" (0.14), the Activity line saying "from a batch" for every batch serving (which settles an older `TODO.md` item one way). Each is an open question in (h).

## a) Overview

Four web changes and one copy change from one afternoon of Artur's real use. One row form makes every list run to the edge of the screen, the sheet or the card, with one wash that shows which target a press hit. A glyph marks recipes, saved meals and own foods, and the estimate's "≈" sits in the same slot. "Log as made" becomes "Log a batch", with "with changes" said only where the batch differs. A changed line in the batch sheet gets Reset beside Put back. The eaten check becomes a one-tap way back to planned. Swipe rows are not built, and (f) says why.

## b) Components and responsibilities

| Component                                                                                                              | Change              | Owns                                                                                                                          | Depends on             |
| ---------------------------------------------------------------------------------------------------------------------- | ------------------- | ----------------------------------------------------------------------------------------------------------------------------- | ---------------------- |
| `components/ui/styles.ts`                                                                                              | modified            | The row recipes: `rowList`, `listRow`, `rowMain`, `rowEdgeStart`, `rowEdgeEnd`, `rowStatic`, `rowControlWash`                 | `globals.css`          |
| `app/globals.css`                                                                                                      | modified            | `--row-bleed-l`, `--row-bleed-r` (default `0px`), and a hover variant gated by `@media (hover: hover)` for the pseudo-element |                        |
| `PageContainer`, the sheet popup recipe (`sheetPopupShape`), `Card`                                                    | modified            | Set the row bleed for what they hold, one site each                                                                           |                        |
| `components/ui/Checkbox.tsx`                                                                                           | modified            | Passes `data-row-main` and the row recipes to its `<label>`                                                                   |                        |
| `day/MarkEatenButton.tsx` → `day/StateMark.tsx`, `day/EntryRow.tsx`                                                    | modified, renamed   | The mark: eaten from the circle, planned from the check                                                                       | `useEntryActions`      |
| `hooks/useEntryActions.ts`                                                                                             | modified            | `unmarkOne`, and `markIds` generalised to `setIds(ids, status, name)`                                                         | `POST /entries/status` |
| `components/items/KindMark.tsx`, `lib/itemKind.ts`                                                                     | new                 | The glyph, its spoken word, and `kindOfEntry`, `kindOfFood`, `kindOfGapItem`, `kindOfRecent`                                  | `Icon.tsx`             |
| `components/Icon.tsx`                                                                                                  | modified            | `kindRecipe`, `kindMeal`, `kindOwnFood`, and a header naming the sets                                                         |                        |
| Row components (table in (f), items 2 to 4)                                                                            | modified            | Each row on the form, each with its `KindMark`                                                                                |                        |
| `recipes/IngredientRows.tsx`, `cookDraft.ts`, `CookIngredients.tsx`, `CookSheet.tsx`                                   | modified            | Reset                                                                                                                         | `lineMarks`            |
| `hooks/useAddActions.ts`                                                                                               | modified            | The batch toast, chosen by the answer's `cook.diff`                                                                           | `cookDiffers`          |
| `apps/web/messages/en.json`                                                                                            | modified            | The strings in (f), Copy                                                                                                      |                        |
| `apps/backend/src/mcp/appRules.ts`, `mcp/tools/recipes.ts`, `mcp/tools/writes/cooks.ts`, `mcp/tools/writes/entries.ts` | modified, text only | The batch wording                                                                                                             |                        |

## c) Data model

No change. No migration. Every field the design reads exists: `Entry.kind`, `.food.source`, `.isEstimate`, `.cook.differs`; `FoodSummary.isOwn`; the recent items' `kind`; `GapItem.kind`; the batch answer's `cook.diff` (`CookSchema.diff`), read by `cookDiffers`; the batch draft's `fromLineId` and the recipe's lines.

## d) API interface

No new endpoint, no changed shape. Un-eat sends `POST /entries/status` with `{ entryIds: [id], status: "planned" }`, which Undo after a mark already sends. The server refuses a status only as `entry_eaten_in_future`, so planned is accepted on any date. Reset changes only the lines `POST /cooks` already takes.

**MCP.** Tool names stay: `log_cook`, `save_cook_as_recipe`, `get_cook`. A rename breaks each connected assistant's learned calls and the one-deploy rule, and tool names are not copy. Text changes, all in slice 2:

- App rules, the section on cooks (`appRules.ts` line 55), replaced by: "A cook is one batch made from a recipe, with its own lines and the servings it gave, while the recipe stays as written. The screen calls logging one **Log a batch**. log_cook records a batch whether it differs from the recipe or was made as written, such as one pot whose servings go on several days. Every entry from a cook carries its figures. They are worked out when the cook is logged, from its foods as they are then. Editing a food or the recipe does not change a cook or its entries. An entry whose cook differs from its recipe as it is now shows it in cook.differs."
- App rules, the write summary (line 78): "… log them and log a batch, …".
- Descriptions: `get_cook` ("One batch logged as made" → "One batch of a recipe"), `log_recipe`'s description and its `cookId` parameter (`writes/entries.ts` lines 84 and 91: "a batch logged as made" → "a batch of this recipe, from log_cook"), `save_cook_as_recipe` (line 76: "Save a batch logged as made" → "Save a batch"), and `log_cook` (line 28: "Log a batch of a recipe: its own lines and the servings it gave, as it was made, whether it came out different from the recipe or as written. The screen calls this Log a batch. …", the rest unchanged).
- Re-stamp `recipes.md` and `connected-ai.md` in `APP_RULES_SOURCES`.

**One-deploy rule.** No slice changes what the web and the server exchange. The Activity record keeps `asMade: true` on the wire. Only the web's words for it change.

## e) Data flow

**Un-eat.** Tap on the check → `unmarkOne(entry)` → `setIds([id], "planned", name)` → `setEntriesStatus` → `apply(res.days)` → the mark becomes the circle → toast "Marked {name} planned." with Undo → Undo sends `eaten` for the ids that changed. Busy, offline, held, failure and Try again are `setIds`'s, shared with marking.

**Reset.** Tap on Reset → `resetLine(recipe, line)` returns the recipe line the row started as, built by the same `cookLineOf` that builds a fresh batch's lines, keeping the draft line's `id`, its `fromLineId` and its `leftOut` (Reset shows only on a line that is in, so it stays in) → the sheet puts it in the line's place → `lineMarks` has no mark for it → the row reads as the recipe's line, with its chevron → the figures follow. Nothing is sent until Log.

**The batch toast.** `logCook` reads `answer.cook.diff`. `cookDiffers(diff)` → "Logged a batch of {name} with changes." Otherwise "Logged a batch of {name}.". Each with ", on {count, number} days" when the batch fed several days.

**Kind.** Pure render. Kinds: `recipe`, `meal`, `ownFood`, `food`, `estimate`. A food entry is `ownFood` when `entry.food.source === "user"`. A food row is `ownFood` when `food.isOwn`.

## f) Frontend architecture

### Items 2 to 4: one row form

**Today.** Seven row components repeat `border-b border-rule` on the `<li>` inside the page or sheet padding and `hover:bg-surface-raised active:bg-surface-raised` on the row's button. So the rules stop at the gutter, and a Day row's wash stops at the mark (screenshot 1). Lists draw their own outer rules on the `<ul>` (`border-t`, `border-y`, `divide-y`), inside the padding too.

**The design.**

- **The container sets the bleed.** `--row-bleed-l` and `--row-bleed-r`, default `0px`:
  - a page (`PageContainer`): below `md`, `--page-pad-left` and `--page-pad-right` (safe areas included). From `md`, `0.75rem` each.
  - a sheet: `--sheet-pad-x` on both sides at every width, set once on the popup (`sheetPopupShape`), where `--sheet-pad-x` applies.
  - a `Card`: the card's own inline padding.
- **`rowList`, on the list** (`<ul>`, a `<table>`, a `<details>`): `-ml-(--row-bleed-l) -mr-(--row-bleed-r)`. The list's box runs edge to edge, so every rule the list or its rows draw runs edge to edge: the `<ul>`'s own `border-t`, `border-y` and `divide-y`, and each row's `border-b`. Which rules a list draws stays as today. Only their reach changes.
- **`listRow`, on the `<li>`**: `relative isolate flex`. The `<li>` spans the list.
- **`rowMain`, on the row's main control** (`data-row-main`): not positioned, so its pseudo-element is placed against the `<li>`. It carries the wash as `::before`:
  - `before:absolute before:inset-0 before:-z-10 before:pointer-events-none`, so it covers the whole `<li>` and changes no hit-testing.
  - pressed: `active:before:bg-surface-raised`. Plain `:active` on the control, which is what washes rows on Artur's phone today.
  - hover: `before:bg-surface-raised` on hover, only under `@media (hover: hover)`, so a phone keeps no wash after a tap.
  - focus: `focus-visible:before:ring-2 before:ring-inset before:ring-focus` on the same pseudo-element, so the ring outlines the row.
  - busy (`aria-busy` on the main control itself, as `FoodRow`'s "the row stays pressed"): the whole row.
  - disabled or `aria-disabled`: no wash on press or hover.
  - The control has no background of its own.
- **`rowEdgeStart` / `rowEdgeEnd`**, on the row's first and last control: inline padding of the bleed, so that control's target grows into the gutter. Every pixel of a row is in exactly one target, or in none for an indicator.
- **A secondary control** (the mark, "+", Put back, Reset) is not `rowMain`. Its own wash sits on an inner 44 by 44 span (`rowControlWash`), round for the mark and square for "+", so the padding that grows its target into the gutter never stretches its shape. Its press does not wash the row (0.5). _Fix batches of slice 1: only round icon controls (the mark, "+") take the 44 px shape (`rowControlShape`). Text buttons keep their own press: Restore meal draws on `rowControlButtonShape`, its outline, and Put back and Reset keep `btnText` with no shape. A second control's send shows only its own ring, and never sets `aria-busy` or `data-busy` on the main control, so `rowMain` washes on its own `aria-busy` only. The `<li>` has no gap: the second control pads its own side, so no strip presses nothing._
- **One-target rows** (checkbox rows, `RecipeRow`'s link, `PortionRow`, a summary): the one control is `rowMain` and spans the row. `Checkbox` carries `data-row-main` on its `<label>`.
- **`rowStatic`**: a `listRow` with no `rowMain`, for rows that do nothing on press. _Fix batch 1 of slice 1 removed the recipe: a static row is written `${listRow} ${rowEdges}` on the `<li>` itself, with no `rowMain`, in every static list. `rowControl` became `rowControlProps(className)`, and `rowControlWash` split into `rowControlShape` (size, centring, focus) and `rowControlWash` (the wash only)._

**Every list in the app, converted or not.**

| Surface                                                                            | Component and file                                                                                       | Form                                                                                                                                                                                             |
| ---------------------------------------------------------------------------------- | -------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| Day tab, entries                                                                   | `EntryList.tsx`, `EntryRow.tsx`                                                                          | mark + body                                                                                                                                                                                      |
| Day tab, the gap's list                                                            | `GapSection.tsx`, `SuggestionRow.tsx`                                                                    | body + "+"                                                                                                                                                                                       |
| Log sheet: Recent, Favourites, Recipes, My meals, My foods, results, Other matches | `RecentList.tsx` and its siblings, `FoodRow.tsx`, `LogRecipeRow` in `RecipeRows.tsx`, `SavedMealRow.tsx` | body, or body + "+"                                                                                                                                                                              |
| Log sheet, Archived meals                                                          | `ArchivedMealsView.tsx`                                                                                  | body                                                                                                                                                                                             |
| Ingredient picker's search and favourites                                          | `FoodRow.tsx`                                                                                            | body                                                                                                                                                                                             |
| A food's view, its portions                                                        | `FoodDetail.tsx`, `PortionRow`                                                                           | one target                                                                                                                                                                                       |
| Own-food sheet, its portions                                                       | `OwnFoodSheet.tsx`                                                                                       | static                                                                                                                                                                                           |
| Library: Recipes, Meals, Foods                                                     | `RecipeRow.tsx`, `SavedMealsSection.tsx`, `OwnFoodsSection.tsx`                                          | one target                                                                                                                                                                                       |
| Recipe page, ingredients                                                           | `IngredientRows.tsx`                                                                                     | static                                                                                                                                                                                           |
| Recipe editor, ingredients                                                         | `IngredientRows.tsx`                                                                                     | one target                                                                                                                                                                                       |
| Batch sheet, ingredients                                                           | `IngredientRows.tsx`                                                                                     | one target, or body + Put back / Reset                                                                                                                                                           |
| Batch sheet, other planned servings                                                | `CookServings.tsx`                                                                                       | one target (checkbox)                                                                                                                                                                            |
| Copy sheet, "All entries" and the entries                                          | `CopyEntriesSheet.tsx`                                                                                   | one target (checkbox). "All entries" becomes the list's first row, in the same `rowList`.                                                                                                        |
| Week sheet, the day rows and the average                                           | `WeekTable.tsx`, `WeekAverageRow.tsx`                                                                    | one target per `<tbody>`. `rowList` on the `<table>`. The day column's `<th>` and the last column's `<td>` carry the edge padding, so the content columns keep their widths and x (see slice 1). |
| Fill and swap sheets (gap slice (d))                                               | their rows                                                                                               | body + controls                                                                                                                                                                                  |
| Settings, targets history and "Earlier"                                            | `TargetsSection.tsx` (`ChangeRow`, the `<details>` and its `<summary>`)                                  | one target. `<summary>` is a `listRow` with `rowMain`, and the `<details>` takes `rowList`, so its rule bleeds too. The `-mx-2` goes.                                                            |
| Settings, connections and past connections                                         | `ConnectionRows.tsx` (`rowClass`), listed by `ConnectedAiSection.tsx`                                    | static, with buttons inside                                                                                                                                                                      |
| Settings, Activity records                                                         | `ConnectionActivitySheet.tsx`                                                                            | static (focusable for focus return, no press)                                                                                                                                                    |
| Log sheet and picker, the lead results (recipes and meals above the foods)         | `RecipeRows.tsx`, `SavedMealList.tsx` under `[data-list]` in the search views                            | body, or body + "+". Added in slice 1: the table above did not name them.                                                                                                                        |
| A barcode's found food                                                             | `BarcodeResult.tsx`, its one `FoodRow`                                                                   | body. Added in slice 1. The list takes `rowList` like every other list of `FoodRow`.                                                                                                             |
| The food finder's near matches (Other matches)                                     | `useFoodFinder.tsx`, the near list                                                                       | body. Added in slice 1.                                                                                                                                                                          |

**Not converted, with the reason:**

| Surface                                                                       | Why it stays                                                                                                   |
| ----------------------------------------------------------------------------- | -------------------------------------------------------------------------------------------------------------- |
| `MacroFigures` (a food's figures), `RecipeFigures` (a recipe's figures table) | Figure tables, not lists of things. Their rules frame figures under a heading, and nothing in them is pressed. |
| The batch sheet's rows of new servings (`ServingsRow` in `CookServings.tsx`)  | Groups of form fields, separated by a rule between groups, not rows.                                           |
| The rail's links (`NavLinks.tsx`)                                             | Navigation, with the accent for the current tab.                                                               |
| `FavouriteButton`, chips, segmented controls                                  | Controls, not rows.                                                                                            |

**Measured properties** (ui-validator, production build, 320 by 568, 375 by 667, 390 by 844, 1280 by 800, both themes):

1. On a phone, every rule of every converted list, the list's own top and bottom rules included, spans x = 0 to the viewport's width.
2. A row's first letter sits at its list heading's x, as today.
3. Body pressed: the washed box equals the `<li>`'s box. The mark's pixels do not change.
4. Mark or "+" pressed: the `<li>` shows no wash. The washed box is 44 by 44 at the control's place.
5. Across states: press, release, hover, focus and busy move no element by a pixel (every row's top and every text box, sampled before, during and after).
6. From `md` on a page: rules and wash span the column's x minus 12 to its right plus 12. From `lg`, the entries' wash stays clear of the summary's column (the gap is 40 px).
7. In a sheet at 1280 wide: rules span the panel's inner edges.
8. A tap in the gutter beside a row hits that row's edge control.
9. After a tap on a phone, no row stays washed.
10. A busy row washes whole. A disabled row does not wash.
11. The week table: every column's x and width, and the shown day's accent bar, are the same before and after the change, at 320 and 1280.
12. Dark and light: wash and rules visible on both.

Artur judges the feel on his phone after the merge, as with every UI change.

### Item 1: what kind a row is

**What the app shows for kind today.** The Library's segments name **Recipes**, **Meals**, **Foods**. The log sheet's headings name **Recipes**, **My meals**, **My foods** and in results **Foods**. `FoodRow` shows "Yours" on an own food. An entry's amount line implies its kind ("1 serving", "1 meal · Foodora", "250 g", "Estimate"), and an estimate's figures start with "≈". A food's view says "My food", "From Fineli" or "From Open Food Facts". So the app names kinds in words everywhere but on the row.

**The design.** `KindMark`, at the start of the amount line of every row that stands for an entry or a library item: a 16 px slot, 6 px before the line's text.

| Kind                                       | In the slot          | Spoken, after the name                           |
| ------------------------------------------ | -------------------- | ------------------------------------------------ |
| recipe                                     | a cooking pot        | "Recipe"                                         |
| saved meal                                 | a fork and knife     | "Saved meal"                                     |
| own food                                   | a person             | "Your food"                                      |
| catalogue food (Fineli or Open Food Facts) | no slot at all       | nothing                                          |
| estimate                                   | "≈" in the mono face | nothing: the amount line already says "Estimate" |

- A row whose kind has a glyph keeps the slot, so every marked row's text starts at the same x. A catalogue food draws no slot and no gap (0.3), so its row is as it was before marks.
- Ink-muted, `aria-hidden`.
- **The icons.** The app's icons are Heroicons v2 outline paths at stroke 1.5. Heroicons has no pot, cutlery or person-as-owner glyph that reads at 16 px, so the three come from Lucide (`cooking-pot`, `utensils`, `user-round`, ISC licence), redrawn as one path each (`Icon` takes one `d`) and matched optically to the Heroicons at 16 px and stroke 1.5. `Icon.tsx`'s header names both sets and their licences.
- **The legend** (0.15): the Library's segments show the glyph before **Recipes**, **Meals** and **Foods**. The log sheet's headings **Recipes**, **My meals** and **My foods** do the same. The entry sheet's line under its title reads the kind's word with its glyph: "Recipe", "Saved meal", "Your food", "Food", or "Estimate". The food view's source line "My food" carries the person.
- `FoodRow` loses "Yours" and its `ownMark` prop.
- Ingredient lines carry no glyph. They are lines of a recipe.

### Item 5: the name

**What the feature does:** it logs one batch of a recipe with the ingredients and servings that batch had, whether it came out different from the recipe or exactly as written, without changing the recipe. Its servings may go on several days.

**The rule for every string** (orchestrator, after review 1): each must be true when nothing was changed. That covers a batch made exactly as written, a batch spread over days, Activity for any entry from a batch, and the sheet's title over an untouched sheet. "with changes" appears only in a string shown while the batch differs from the recipe.

**Where "Log as made" appears.** Catalog: `day.row.asMade`, `entries.sheet.logAsMade`, `recipes.page.logAsMade`, `log.recipe.logAsMade`, `recipes.cook.title`, `recipes.cook.log`, `toast.loggedAsMade`, `toast.loggedAsMadeOnDays`, `…activitySheet…servingsAsMade`. Docs: `docs/app/as-made-sheet.md`, `day.md`, `recipe.md`, `log-sheet.md`, `settings.md`, `features.md`, `features/recipes.md` (`### Logging as made`), `days.md`, `quick-logging.md`, `foods.md`, `connected-ai.md`, `appearance.md`, the link map's five rows, both READMEs. Assistant: the passages and descriptions in (d). Code identifiers (`CookSheet`, `cook`) stay.

**Recommended: the batch family.** The app's docs already call this thing a batch, and "batch" is true whether or not anything changed.

| Where                                                      | When shown                               | String                                                                                               |
| ---------------------------------------------------------- | ---------------------------------------- | ---------------------------------------------------------------------------------------------------- |
| Button (entry sheet, recipe page, log sheet's recipe view) | always                                   | Log a batch                                                                                          |
| Sheet title                                                | always                                   | A batch of {name}                                                                                    |
| Sheet submit                                               | always                                   | Log                                                                                                  |
| Entry's line on the day                                    | while the batch differs (`cook.differs`) | 1 serving · changed batch                                                                            |
| Entry's line on the day                                    | otherwise                                | 1 serving (as today)                                                                                 |
| Entry sheet                                                | always / while it differs                | From the batch made on {day}. / It differs from the recipe. (both as today)                          |
| Toast                                                      | the answer's diff is empty               | Logged a batch of {name}.                                                                            |
| Toast                                                      | the answer's diff is not empty           | Logged a batch of {name} with changes.                                                               |
| Toast, several days                                        | empty / not empty                        | Logged a batch of {name}, on {count} days. / Logged a batch of {name} with changes, on {count} days. |
| Activity, a serving's amount                               | every entry from a batch                 | 2 servings from a batch                                                                              |
| Activity headline                                          | always                                   | Made a batch of {name} (as today)                                                                    |

**Alternative B: keep the verb pair "Log" and "Log with changes"** on the buttons, with batch words wherever the string must hold without a change.

| Where               | When shown               | String                                                                                    |
| ------------------- | ------------------------ | ----------------------------------------------------------------------------------------- |
| Button              | always                   | Log with changes                                                                          |
| Sheet title         | always                   | A batch of {name}                                                                         |
| Sheet submit        | always                   | Log                                                                                       |
| Entry's line        | while it differs         | 1 serving with changes                                                                    |
| Toast               | diff empty / not empty   | Logged a batch of {name}. / Logged {name} with changes.                                   |
| Toast, several days | diff empty / not empty   | Logged a batch of {name}, on {count} days. / Logged {name} with changes, on {count} days. |
| Activity            | every entry from a batch | 2 servings from a batch                                                                   |

Weakness: the button promises changes that a person spreading an untouched pot over three days will not make.

**Alternative C: "Log what went in".**

| Where               | When shown               | String                                                                                                       |
| ------------------- | ------------------------ | ------------------------------------------------------------------------------------------------------------ |
| Button              | always                   | Log what went in                                                                                             |
| Sheet title         | always                   | What went into {name}                                                                                        |
| Sheet submit        | always                   | Log                                                                                                          |
| Entry's line        | while it differs         | 1 serving · changed batch                                                                                    |
| Toast               | diff empty / not empty   | Logged what went into {name}. / Logged what went into {name}, with changes.                                  |
| Toast, several days | diff empty / not empty   | Logged what went into {name}, on {count} days. / Logged what went into {name} with changes, on {count} days. |
| Activity            | every entry from a batch | 2 servings from a batch                                                                                      |

Weakness: vivid on the button, awkward in the title and toast, and it says nothing about servings on days.

Rejected under the rule: "Cooked differently", false for a batch made as written.

**Why the batch family.** "Log" and "Log a batch" sit side by side as a plain pair: one serving of the recipe as written, or one real pot. "A batch of Shakshuka" is true over an untouched sheet. "· changed batch" on the day keeps the noun and appears only when true. Activity's "from a batch" is true for every entry with a cook.

**An older open item this settles.** `TODO.md` records that "as made" on a day's row (only while the batch differs) and in Activity (every serving from a batch) mean two things. Under this design they say two different, true things: "from a batch" in Activity, "changed batch" on the row. That item is updated to keep only what stays open: a row's mark switching on when the recipe is edited after the batch.

### Item 6: Reset a changed line

**Today.** A changed line shows "Changed. Recipe: 60 g" under its amount and opens the picker. A left-out line has Put back in the trailing slot. Nothing puts a changed line back.

**The design.**

- A changed line (`lineMarks` kind `changed`) shows **Reset** in the trailing slot (`rowTrailSlot`, 68 px), where its chevron stood, drawn like Put back (`btnText`). The body still opens the line, as the log sheet's rows with "+" do, which also have no chevron. The page doc says so.
- Reset's accessible name: "Reset {name} to the recipe".
- Reset puts back the whole recipe line the row started as (0.10). `resetLine` keeps the draft line's `id`.
- A note-only change is no difference to `cookDiff`, so such a line shows no mark and no Reset. `resetLine` still handles it, tested as a unit.
- A changed then left-out line shows Put back only. Put back keeps the change, then Reset shows.
- An added line has no Reset. Its picker has Remove ingredient.
- `INGREDIENT_ROW_ATTRIBUTE` sits on the body button in every form of the row, so the picker returns focus to the row's body after Done, and so does Reset from the keyboard.
- Reset sends nothing. Cancel still discards the draft.

**What holds between states.** Reset restores exactly the row the line had before the change: name, amount text, no mark line, the chevron, height and index. Nothing above it moves. Rows under it move back by exactly the mark line's height, to where they were before the change. The figures card's height holds.

**Effect on the changed line's text.** Reset only ever shows the recipe's own line, so it makes the display in the next section no worse.

### Written text and amount out of step: proposals, none built

Item 7 is withdrawn. By Artur's word the current behaviour stands. This answers his curiosity about a cure. It shows in two places:

- **The recipe's own line**, after its amount is edited and the "As written" fields are left: the recipe page reads "5 g · 10 g".
- **A changed line in the batch sheet** keeps the recipe's words beside its new amount: "5 g · 10 g", with "Changed. Recipe: 5 g · 5 g" (Artur's screenshot).

1. **Leave it.** The words as typed, beside the amount, even when they disagree. Cost: none.
2. **Never print words in g or kg beside a counted line's grams.** Both places read "10 g", and the mark "Changed. Recipe: 5 g". Words such as "2 cloves" still show and can still go out of step. Cost: one rule in `useLineAmount`, two tests, no data change.
3. **On a changed batch line, show the amount without the recipe's words.** The batch sheet reads "10 g", with "Changed. Recipe: 5 g · 5 g". The recipe's line is untouched. Cost: one branch in `CookIngredients`, one test. A batch saved as a recipe still carries the old words.
4. **Clear the words when the amount changes in the picker**, in the editor and the batch, with the hint "The recipe's words were cleared, since the amount changed.". Both places read "10 g", and a saved batch is clean. Cost: a picker rule, a hint state, tests. It also clears "2 cloves" when only the grams were refined.

**Which one:** if any, **2**. It removes the case in the screenshot in both places and touches no data. It hides only words that restate or contradict a weight the row already shows. Words in "5 g" beside 10 g do record what the recipe said, and the recipe's editor still shows them. Leaving it (1) is right while Artur is content. Avoid 4: it deletes words to fix a display.

### Item 8: quick actions

**Decision: no swipe, no long-press menu now.** Un-eat and Reset get a visible one-tap control. Two actions already take one tap, and two stay at two.

| Action                 | Taps today                                                   | After this design            |
| ---------------------- | ------------------------------------------------------------ | ---------------------------- |
| Mark eaten             | 1 (the circle)                                               | 1                            |
| Un-eat                 | 3 (open, Planned, Save). Undo covers only the first seconds. | **1 (the check), with Undo** |
| Delete an entry        | 2 (open, Remove entry), with Undo                            | 2                            |
| Put back a batch line  | 1                                                            | 1                            |
| Reset a batch line     | none                                                         | **1**                        |
| Leave out a batch line | 2 (open, Leave out)                                          | 2                            |

> **Assumption:** delete and leave out are rare next to marking and un-eating. Nothing in the app measures it, and Artur listed both. If he finds himself deleting often, the long-press menu below is the route.

**What was weighed.**

- **A swipe row.** Base UI 1.8.0 has none (its package lists accordion to tooltip, and `swipe` is only in drawer, toast and internals). The React swipe-row packages found (`react-swipeable-list` and its forks, `react-swipe-to-reveal-actions`) are single-maintainer components with their own stylesheets. The general gesture libraries, `motion`'s drag with direction lock and `@use-gesture/react`, are maintained, but a swipe row on either is still assembled by hand: the reveal, rubber-banding, scroll lock, reduced motion and coexistence with the sheets' drag. That is a hand-built interaction under NFR-UX-05, the kind finanssi replaced within a week.
- **A long-press menu, Base UI `ContextMenu`.** It ships in the installed 1.8.0. Its trigger opens on a 500 ms long press on touch, sets `WebkitTouchCallout: none`, cancels on a move (so it yields to a scroll and to a sheet's drag), and has `Menu`'s keyboard and focus semantics. It is the library-backed answer to "if the ui libs used allow for it". It is not built now: a long press is as hidden as a swipe until someone finds it, every action in it still needs its visible path, and once un-eat and Reset take one tap it would save one tap on delete and leave out. On an iPhone a long press near text also needs `select-none` on the row. `TODO.md` names it for Artur, with what it would hold and its cost.
- **Every action needs a visible path anyway.** VoiceOver, a mouse and a keyboard need one, so either gesture duplicates controls.

**Un-eat, designed.** `MarkEatenButton` becomes `StateMark`:

- planned on today or a past day: the empty circle, a button, "Mark {name} eaten". Unchanged.
- eaten: the filled check, **now a button**, "Mark {name} planned". A tap marks the entry planned, with "Marked {name} planned." and Undo. While it is sent, the busy ring turns in the same 44 px box.
- planned on a future day: the dashed circle, an indicator. Unchanged.
- Two named buttons, not a `role="checkbox"`: the press writes, shows a toast and offers Undo, and a named action says what it will do. Tests pin both names.
- A press from the keyboard leaves focus on the mark, which is a button in both states. `focusOnEaten` goes.
- The row's height and every other pixel stay put.

**What un-eat does, case by case.**

- **Today.** The entry becomes planned, Eaten falls and Planned holds it. A planned entry dated today follows later edits of its own food, saved meal or recipe, as every planned entry from today on does, so an un-eaten entry joins that set until it is marked again. An entry from a batch carries the batch's figures, which no edit changes, as before.
- **A past day.** The entry becomes planned. Eaten falls. The line about unmarked entries appears or counts it, worded "N planned entries were not marked eaten." (0.14), since "never" is untrue for an entry marked once. **Mark all eaten** appears in the Entries row, and **Copy** stays where it is. Nothing else reads as a judgement or as a wrong plan: a past day already shows planned entries this way.
- **A future day.** Nothing is ever eaten there, so the check never shows.
- **Recent items and the last amount.** Only eaten entries count. Un-eating an entry takes it out: if it was the food's latest eaten entry, the food falls back in recent items and its last amount becomes the one before. That is the repair Artur wants from an accidental mark.
- **Undo is not exact.** Undo marks it eaten again, which records the time of that mark, so the entry counts as eaten most recently: it moves to the front of recent items and its amount becomes the last amount, as `quick-logging.md` already says of any re-mark. On today this matches what was there. On a past day it moves an old food to the front. Accepted: carrying the old eaten time back needs a server change for a rare double correction.
- **Batch entries and estimates** are ordinary entries for status. Un-eat works on both the same way. An estimate is never a recent item.

### Copy

Every new or changed catalog string. English, no em dashes, no semicolons, no judgement words.

| Key                                                   | Today                                                                                         | New                                                                                         | Slice |
| ----------------------------------------------------- | --------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------- | ----- |
| `day.row.unmark`                                      | (new)                                                                                         | Mark {name} planned                                                                         | 5     |
| `day.summary.unmarked`                                | {count, plural, one {# planned entry was} other {# planned entries were}} never marked eaten. | {count, plural, one {# planned entry was} other {# planned entries were}} not marked eaten. | 5     |
| `items.kind.recipe`                                   | (new)                                                                                         | Recipe                                                                                      | 3     |
| `items.kind.meal`                                     | (new)                                                                                         | Saved meal                                                                                  | 3     |
| `items.kind.ownFood`                                  | (new)                                                                                         | Your food                                                                                   | 3     |
| `items.kind.food`                                     | (new)                                                                                         | Food (the entry sheet's line only)                                                          | 3     |
| `items.kind.estimate`                                 | (new)                                                                                         | Estimate (the entry sheet's line only)                                                      | 3     |
| `foods.row.yours`                                     | Yours                                                                                         | (removed)                                                                                   | 3     |
| `day.row.asMade` → `changedBatch`                     | {amount} as made                                                                              | {amount} · changed batch                                                                    | 2     |
| `entries.sheet.logAsMade` → `logBatch`                | Log as made                                                                                   | Log a batch                                                                                 | 2     |
| `recipes.page.logAsMade` → `logBatch`                 | Log as made                                                                                   | Log a batch                                                                                 | 2     |
| `log.recipe.logAsMade` → `logBatch`                   | Log as made                                                                                   | Log a batch                                                                                 | 2     |
| `recipes.cook.title`                                  | Log {name} as made                                                                            | A batch of {name}                                                                           | 2     |
| `recipes.cook.log`                                    | Log as made                                                                                   | Log                                                                                         | 2     |
| `recipes.cook.logging`                                | Logging…                                                                                      | Logging… (unchanged)                                                                        |       |
| `toast.loggedAsMade` → `loggedBatch`                  | Logged {name} as made.                                                                        | Logged a batch of {name}.                                                                   | 2     |
| `toast.loggedBatchChanged`                            | (new)                                                                                         | Logged a batch of {name} with changes.                                                      | 2     |
| `toast.loggedAsMadeOnDays` → `loggedBatchOnDays`      | Logged {name} as made, on {count, number} days.                                               | Logged a batch of {name}, on {count, number} days.                                          | 2     |
| `toast.loggedBatchChangedOnDays`                      | (new)                                                                                         | Logged a batch of {name} with changes, on {count, number} days.                             | 2     |
| `…activitySheet…servingsAsMade` → `servingsFromBatch` | {count, plural, one {# serving as made} other {# servings as made}}                           | {count, plural, one {# serving from a batch} other {# servings from a batch}}               | 2     |
| `recipes.editor.reset`                                | (new)                                                                                         | Reset                                                                                       | 4     |
| `recipes.editor.resetNamed`                           | (new)                                                                                         | Reset {name} to the recipe                                                                  | 4     |

`toast.plannedOne` ("Marked {name} planned.") and `toast.undo` are reused. Old keys go in the same slice, so the orphan-key test stays green.

Every row checked against the three cases. _Nothing changed_: the button, the title, "Log", "Logged a batch of {name}." and "from a batch" are true, and no "changed" string shows. _Only the servings changed_: the diff is not empty, so "with changes" and "changed batch" are true. _The recipe edited since to match the batch_: the day's line follows `cook.differs` as now, so "changed batch" goes away, and the toast and Activity, which describe the moment of logging and the record, stay true.

## g) Constraints and decisions

- **Hue.** Glyphs and wash use ink, ink-muted and surface-raised. The macro hue allowlist test is untouched.
- **One mount site.** The container sets the bleed, the list carries it, and the row wears recipes. No row knows where it sits, and no list has a responsive copy.
- **No `:has()`.** The wash is the main control's own `::before`, washed by its own `:active`, `:hover`, `:focus-visible` and busy state. That is the mechanism today's rows already use on Artur's phone, placed against the `<li>` instead of the button. Hit-testing is unchanged (`pointer-events: none`).
- **Hover is gated** to `(hover: hover)`.
- **Tool names stay.**
- **Icons**: three paths redrawn from Lucide next to the Heroicons set, a deliberate and stated exception. No icon dependency for three glyphs.

### Rejected alternatives

| Alternative                                                                          | Why it was rejected                                                                                                                                                               |
| ------------------------------------------------------------------------------------ | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Kind as a hue                                                                        | The macro hues and the accent are taken. Against the product rule.                                                                                                                |
| Kind as a small-caps word                                                            | Repeats the unit, costs 40 to 70 px at 320, slower to scan. The flip of 0.1.                                                                                                      |
| A glyph for catalogue foods (an apple)                                               | An apple reads as fruit on bread and meat. The flip of 0.3.                                                                                                                       |
| A glyph before the name                                                              | Moves every name off the heading's line.                                                                                                                                          |
| The wash through `:has(:active)` on the `<li>`                                       | Depends on iOS applying a child's `:active` to a parent selector, which could not be checked before the merge. The pseudo-element does the same with the control's own `:active`. |
| Bleed on each `<li>`                                                                 | The list's own top and bottom rules would stay inset under rows that bleed.                                                                                                       |
| A swipe row from a package (`react-swipeable-list`, `react-swipe-to-reveal-actions`) | Single maintainer, own CSS, and every action still needs a visible control.                                                                                                       |
| A swipe row on `motion` or `@use-gesture/react`                                      | Maintained libraries, but the row itself is assembled by hand. NFR-UX-05.                                                                                                         |
| Base UI `ContextMenu` on long press                                                  | Deferred, not rejected. Hidden until found, and after slices 4 and 5 it saves one tap on two actions. `TODO.md`.                                                                  |
| Base UI `Menu` per row ("…")                                                         | A third control on every row and two taps for every action. Finanssi replaced per-row menus on phones.                                                                            |
| Reset in the picker only                                                             | Two taps, and the way back is hidden.                                                                                                                                             |
| `role="checkbox"` for the state mark                                                 | The press writes and offers Undo. A named action says what it will do. Optional per review, not taken.                                                                            |
| Renaming `log_cook`                                                                  | Breaks assistants' habits and the one-deploy rule. Tool names are not copy.                                                                                                       |
| "Log with changes" as the name                                                       | False for a batch made as written, spread over days, and in Activity. Kept as alternative B with batch words where it must hold.                                                  |

### Non-questions

- Tool names stay.
- Item 7 is out (owner, 2026-12-05).
- No server change in any slice.
- Every list of rows takes the form. The ones that stay are named with their reason in (f).

## h) Open questions and risks

Open questions for Artur, each with the assumption the build starts on:

1. _Which accident does un-eat repair?_ "I often log stuff as eaten accidentally" may be a stray tap on the circle, or the log sheet logging eaten by default on today and past days when he meant to plan. **Assumption:** both happen. Un-eat on the check repairs either after the fact, so slice 5 is built either way. Whether the log sheet's Eaten default on today should change is his call, filed in `TODO.md`. The orchestrator asks him.
2. _The glyph legend on the Library segments, the log sheet's headings and the entry sheet_ (0.15, not asked for). **Assumption:** yes.
3. _"Yours" removed_ (0.4). **Assumption:** removed.
4. _The own-food glyph is a person_, which can read as "account". **Assumption:** next to "Your food" in the entry sheet and "Foods" on the segment, it reads as "mine". He judges it in the app.
5. _The submit "Log"_ (0.8). **Assumption:** "Log".
6. _"not marked eaten"_ (0.14). **Assumption:** changed.
7. _A long-press menu_ (item 8). **Assumption:** not built until he asks after using slices 4 and 5.

> **Risk 1:** the gap's slice (b) (`GapSection`, `SuggestionRow`) merges first. Slices 1 and 3 edit `SuggestionRow` and branch from master after it.

> **Risk 2:** the gap's slice (c) edits `appRules.ts`, `connected-ai.md`, `changeText.ts` and `en.json`, as slice 2 does. Whichever lands second rebases and re-stamps `APP_RULES_SOURCES`.

> **Risk 3:** the gap's slice (d) adds fill and swap rows and edits `GapSection.tsx`, `DayTab.tsx` and `hooks/useEntryActions.ts`. Slice 5 edits `useEntryActions.ts` (and `DayTab.tsx` only if the actions' wiring needs it), slice 1 `GapSection.tsx`, slices 1 and 3 the rows. If (d) lands first, slices 1 and 3 add its rows to their lists and slice 5 rebases. If after, (d) builds on `listRow`, `KindMark` and `setIds` from the start. The orchestrator says which in each brief.

> **Risk 4:** the week table's columns are measured to the pixel (`day.md`). `rowList` on the `<table>` with edge padding on its first and last cells must leave every column's x and width unchanged. Property 11 measures it. If automatic table layout widens a column, the engineer keeps the table in the padding and draws the row wash with the same pseudo-element on the `<th>`, offset to the sheet's edges, and says so.

> **Risk 5:** the batch sheet's refusal line under a line must stay on the text's x. It lives inside the row's padding box. Property 2 covers it.

## i) Docs

| Doc                                                                       | Change                                                                                                                                                                                      | Slice      |
| ------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ---------- |
| `docs/app/shell.md`                                                       | New `### Rows` (the form, the bleed by container, the wash on each target, busy and disabled) and `### What kind a row is` (the glyphs and the legend)                                      | 1, 3       |
| `docs/design/link-map.md`                                                 | Rows for the two new headings. The five "as made" rows repointed                                                                                                                            | 1, 2, 3    |
| `docs/app/colors.md`                                                      | `ink-muted` lists the kind glyphs among its uses. `surface-raised` lists the row wash                                                                                                       | 1, 3       |
| `docs/app/day.md`                                                         | The marks (check marks planned), the unmarked line's wording, rows to the edge, the glyph, "· changed batch", the entry sheet's kind line, the week rows                                    | 1, 2, 3, 5 |
| `docs/app/as-made-sheet.md` → `docs/app/batch-sheet.md`, titled "A batch" | Renamed. Reset, and a changed row without its chevron                                                                                                                                       | 2, 4       |
| `docs/app/recipe.md`, `log-sheet.md`, `recipes.md`, `settings.md`         | Button names, "Yours" replaced, rows to the edge, the legend, Activity's "from a batch"                                                                                                     | 1, 2, 3    |
| `docs/features/recipes.md`                                                | `### Logging as made` → `### Logging a batch`. Reset                                                                                                                                        | 2, 4       |
| `docs/features/quick-logging.md`, `days.md`                               | Un-eat in one tap, the Undo note, the batch wording                                                                                                                                         | 2, 5       |
| `docs/features/connected-ai.md`, `foods.md`, `appearance.md`              | The batch wording, links to the renamed heading                                                                                                                                             | 2          |
| `docs/features.md`                                                        | The Recipes line and the Pages line (slice 2). Quick logging's line gains un-eat in one tap (slice 5)                                                                                       | 2, 5       |
| `apps/web/README.md`                                                      | `StateMark.tsx` (5), `FoodRow.tsx` without "Yours", `KindMark.tsx`, `itemKind.ts`, `Icon.tsx` (3), `IngredientRows.tsx` with Reset (4), `styles.ts` row recipes (1), "as made" mentions (2) | 1 to 5     |
| `apps/backend/README.md`                                                  | "as made" mentions                                                                                                                                                                          | 2          |
| `apps/backend/src/mcp/appRules.ts`                                        | (d), and each slice that edits a `features/*.md` re-stamps                                                                                                                                  | 2, 4, 5    |
| `TODO.md`                                                                 | The items listed in the Resolved defaults footer                                                                                                                                            | this doc   |

## j) Implementation plan

Five slices, each its own branch from master and its own PR, each usable alone. All web-only, except slice 2's backend text. Review 1's findings bind each slice as written in `ui-feedback-rows-review-1.md`, and each is folded below as an instruction.

**Shared files.**

| Slice    | Shares with the gap's (c)                                    | Shares with the gap's (d)                         | Shares with other slices                                                                                                      |
| -------- | ------------------------------------------------------------ | ------------------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------- |
| 1 rows   | `en.json` (none in practice)                                 | `GapSection.tsx`, its rows                        | 3: every row component. 5: `EntryRow.tsx`, `StateMark.tsx`. 2: `day.md`, `log-sheet.md`, `recipe.md`, `settings.md`, link map |
| 2 name   | `appRules.ts`, `connected-ai.md`, `changeText.ts`, `en.json` | `en.json`                                         | 1, 3, 5: docs and `en.json`                                                                                                   |
| 3 kinds  | `en.json`                                                    | its rows                                          | 1: row components. 5: `EntryRow.tsx`                                                                                          |
| 4 reset  | `en.json`                                                    |                                                   | 1: `IngredientRows.tsx`. 2: the page doc's name                                                                               |
| 5 un-eat | `en.json`                                                    | `useEntryActions.ts`, `DayTab.tsx` if wired there | 1 and 3: `EntryRow.tsx`                                                                                                       |

**Order.**

1. **Wave 1, in parallel:** slice 5 (un-eat), slice 2 (name), slice 1 (rows). Merge in that order: 5 first (smallest, the sharpest pain), then 2, then 1. Slice 1 rebases onto `StateMark` (one file) and onto slice 2's docs.
2. **Wave 2, in parallel, after slice 1:** slice 3 (kinds) and slice 4 (reset). Slice 4 also after slice 2 for the page doc's name. If slice 2 is held, slice 4 writes into `as-made-sheet.md` and slice 2 renames it.
3. **The gap's (c)** may land before or after slice 2. The second rebases and re-stamps. **The gap's (d)** is best after slices 1, 3 and 5, so it builds on them.

### Slice 5: un-eat from the check. `feat/uneat-from-check`

Usable alone: a tap on the check marks an entry planned again, with Undo.

- **Files.** `day/MarkEatenButton.tsx` → `day/StateMark.tsx`, `day/EntryRow.tsx`, `hooks/useEntryActions.ts`, `DayTab.tsx` only if the wiring needs it, `en.json`. Docs: `day.md`, `quick-logging.md`, `features.md`, `apps/web/README.md`, the app rules re-stamp for `quick-logging.md`.
- **Instructions.** Generalise `markIds` to `setIds(ids, status, name)`: one path for busy, offline, held, failure and Try again. Keep two named buttons (review finding 13, optional, not taken).
- **Tests.**
  - The check is a button named "Mark Shakshuka planned". A tap sends `status: "planned"` for that id, shows "Marked Shakshuka planned." with Undo, and Undo sends `eaten`.
  - The circle still sends `eaten`. Negative assertion: neither sends the other's status.
  - The future-day dashed circle is not a button.
  - Offline, held and failure as for marking.
  - A past day: after un-eat, the unmarked line reads "1 planned entry was not marked eaten." and Mark all eaten shows. Pin the clock to the fixture's day.
  - Across states: the row's height and its main button's position are the same eaten and planned.
  - Run the check-is-a-button test on the unfixed code: it must fail.
- **ui-validator.** Two quick taps on a check (planned, then the circle in its place) each do what they say, with each toast. The busy ring sits in the same box. The unmarked line at 320 on a past day keeps its room.

### Slice 2: the name. `feat/log-a-batch`

Usable alone: the batch name everywhere a person or an assistant reads it.

- **Files.** `en.json` (slice 2's rows in Copy). Call sites: `entryMeta.ts`, `EntrySheet.tsx`, `RecipePage.tsx`, `RecipeView.tsx`, `CookSheet.tsx`, `useCookSheet.tsx`, `useAddActions.ts` (the toast by `cookDiffers(answer.cook.diff)`), `entryActions.ts`, `changeText.ts`. Backend text: `mcp/appRules.ts`, `mcp/tools/recipes.ts`, `mcp/tools/writes/cooks.ts` (lines 28 and 76), `mcp/tools/writes/entries.ts` (lines 84 and 91). Docs in (i). `TODO.md`: update the item on "as made" meaning two things.
- **Tests.**
  - `entryMeta`: a differing batch reads "1 serving · changed batch". A batch that does not differ reads "1 serving".
  - The toast: an answer with an empty diff says "Logged a batch of Shakshuka.", one with a changed line says "… with changes.", and one with only the servings changed says "… with changes.". Negative assertion: an empty diff never shows "changes".
  - Activity: an entry with `asMade: true` reads "2 servings from a batch".
  - The catalog and orphan-key tests. The app rules stamps.
  - `log_cook`, `save_cook_as_recipe` and `get_cook` are still registered under those names.
  - A grep test over `apps/backend/src/mcp` and `apps/web/messages/en.json` for "as made", which must find nothing.
- **ui-validator.** At 320: "A batch of Home pizza, ham and mushroom" as a title wraps without clipping. **Log a batch** fits beside **Open recipe** in the log sheet's recipe view and beside **Log** on the recipe page. The toasts fit three lines.
- **Docs.** As (i). `pnpm docs:check` on each changed doc. No link to `as-made-sheet.md` or `#logging-as-made` left.

### Slice 1: one row form. `feat/full-bleed-rows`

Usable alone: every list's rows reach the edge, with the one wash.

- **Files.** `ui/styles.ts`, `app/globals.css`, `ui/PageContainer.tsx`, `ui/Card.tsx`, `ui/Checkbox.tsx`, the popup recipe in `styles.ts`. `day/EntryList.tsx`, `EntryRow.tsx`, `StateMark.tsx`, `GapSection.tsx`, `SuggestionRow.tsx`, `WeekTable.tsx`, `WeekAverageRow.tsx`. `foods/FoodRow.tsx`, `FoodDetail.tsx` (`PortionRow`), `OwnFoodSheet.tsx`. `log/SavedMealRow.tsx`, `RecipeRows.tsx`, `RecentList.tsx` and the other log lists, `ArchivedMealsView.tsx`. `recipes/RecipeRow.tsx`, `IngredientRows.tsx`, `CookServings.tsx`, `SavedMealsSection.tsx`, `OwnFoodsSection.tsx`. `entries/CopyEntriesSheet.tsx`. Settings: `TargetsSection.tsx`, `ConnectionRows.tsx`, `ConnectedAiSection.tsx`, `ConnectionActivitySheet.tsx`. The row tests of each.
- **Instructions.**
  - The wash is `rowMain`'s `::before` against a `relative isolate` `<li>`, as (f). No `:has()`.
  - The mark's and "+"'s own wash sits on an inner 44 by 44 span (finding 6).
  - The bleed is set once on the sheet popup, not per body (finding 14).
  - `Checkbox` passes `data-row-main` to its `<label>`.
  - Busy washes the whole row. Disabled and `aria-disabled` wash nothing.
  - The week table: `rowList` on the `<table>`, edge padding on the first and last cells, the shown day's bar at its x today. Risk 4 if that fails.
- **Tests.**
  - Each row component renders exactly one `data-row-main`, and its list carries `rowList`.
  - A two-target row: the secondary control is not `data-row-main` and holds a 44 px wash span.
  - Busy: `FoodRow` with `busy` sets the busy state on `rowMain`. Disabled: a disabled `CookServings` row's main has no wash class active.
  - Layout itself is the ui-validator's.
- **ui-validator.** Properties 1 to 12 in (f), across states, not only per state.
- **Docs.** `shell.md` `### Rows`, `colors.md`, `day.md`, `log-sheet.md`, `recipes.md`, `recipe.md`, `settings.md`, `apps/web/README.md`, the link map.

### Slice 3: what kind a row is. `feat/row-kind-marks`

Usable alone: a glyph on recipes, saved meals and own foods in every list, and the legend.

- **Files.** `components/Icon.tsx`, `components/items/KindMark.tsx`, `lib/itemKind.ts`. `EntryRow.tsx`, `SuggestionRow.tsx`, `FoodRow.tsx`, `SavedMealRow.tsx`, `RecipeRows.tsx`, `RecipeRow.tsx`, `CopyEntriesSheet.tsx`, `RecentList.tsx`, `OwnFoodsSection.tsx`, `RecipesTab.tsx` (segments), the log sheet's headings, `EntrySheet.tsx` (the kind line), `FoodSourceLine.tsx` (the person by "My food"). `en.json`. Docs: `shell.md`, `colors.md`, `day.md`, `log-sheet.md`, `recipes.md`, `apps/web/README.md`, link map.
- **Instructions.** Redraw the three Lucide glyphs as single paths, optically matched to Heroicons at 16 px and stroke 1.5. Name both sets and licences in `Icon.tsx`'s header (finding 7).
- **Tests.**
  - `itemKind`: each kind maps as the table says. Sources `fineli` and `open_food_facts` are `food`, `user` is `ownFood`. Negative assertions: an Open Food Facts food is never `ownFood`, an own food is never `food`.
  - A catalogue food's row renders no slot element at all and no spoken kind word. A marked row renders exactly one slot, first in its line, and the marked rows of a list share one slot class.
  - An estimate's row: "≈" in the slot, "≈" before both figures, and no spoken kind word (the amount line says "Estimate").
  - `FoodRow` renders no "Yours".
  - The entry sheet shows the kind's word with its glyph.
- **ui-validator.** At 320, 375 and 390 in both themes: every marked row's text in a list starts at one x, and every catalogue food row has master's height and line breaks. No line is cut mid-word. Every recipe and saved meal row keeps one figures line from 375 (a saved meal's basis "per meal" shows from `md`, as a recipe's "per serving" does). The accepted wraps are an own food's figures line at 320 and 375, with "per 100 g" moving down whole, an archived meal's protein figure moving to a second line at 320 beside Restore, "1 serving · batch with changes" at 320 and 375, and "Last 2 × Medium piece · 110 g" on an own food at 320, with "· 110 g" moving down whole. Any other row that grows is a finding. No amount line newly truncates at 320 with the longest fixtures ("2 × Medium piece · 110 g", a meal with a long source). The Library segments fit at 320 with their glyphs. The entry sheet's measured heights in `day.md` are re-measured and updated for the kind line.

### Slice 4: Reset a changed line. `feat/batch-line-reset`

Usable alone: Reset beside a changed line in the batch sheet.

- **Files.** `recipes/cookDraft.ts` (`resetLine`), `IngredientRows.tsx`, `CookIngredients.tsx`, `CookSheet.tsx`, `en.json`. Docs: `batch-sheet.md` (or `as-made-sheet.md` if slice 2 is held) `### Ingredients`, `features/recipes.md`, `apps/web/README.md`, app rules re-stamp.
- **Instructions** (finding 11): `INGREDIENT_ROW_ATTRIBUTE` on the body button in every form. The changed row's missing chevron is named in the page doc. A note-only change shows no Reset.
- **Tests.**
  - `resetLine` for a changed grams, portion, food and note: each returns the recipe's line with the same `id`, and `lineMarks` has no mark for it.
  - Across states: record the row's text and every row's index, change the line through the picker, press Reset, assert both equal the record. Negative assertion: after Reset no mark line and no Reset.
  - Changed then left out: Put back, no Reset. After Put back: Reset.
  - An added line: no Reset.
  - Open, change, Done: focus on that row's body. Reset from the keyboard: focus on the body.
  - The across-state test fails on the unfixed code.
- **ui-validator.** At 320 and 390: the row's top and height after Reset equal those before the change. Rows above do not move. Reset and Put back occupy the same slot box.

| Step | Agent                    | Invoked by                               | Work                                                   | Exit check                                               |
| ---- | ------------------------ | ---------------------------------------- | ------------------------------------------------------ | -------------------------------------------------------- |
| 0    | reviewer                 | orchestrator                             | Design review, round 2                                 | No open critical or major findings                       |
| 1    | frontend-engineer        | orchestrator, after gap slice (b) merges | Slices 5, 2 (backend text included) and 1, in parallel | Each slice's across-state test fails on the unfixed code |
| 2    | frontend-engineer        | orchestrator, after slice 1              | Slices 3 and 4, in parallel                            | As step 1                                                |
| 3    | validator                | each engineer                            | Validate against section 1                             | Pass, or at most 2 fix cycles, then escalate             |
| 4    | ui-validator             | validator, every slice                   | A real browser at four sizes                           | The properties in (f) and (j)                            |
| 5    | reviewer                 | ui-validator                             | Diff review, docs included                             | No open critical or major findings                       |
| 6    | documentation-specialist | orchestrator                             | Catalog, feature and page docs, link map               | `pnpm docs:check` reports zero findings                  |

Every agent logs `[agent STARTED|DONE]` to `logs.txt`.

## Review 1, answered

| #   | Finding                               | Answer                                                                                                                                                                                                                            |
| --- | ------------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| 1   | "with changes" false without a change | Taken. The batch family, with "with changes" only on diff-dependent strings (f, item 5). App rules reworded (d).                                                                                                                  |
| 2   | The iPhone gate cannot run            | Taken: the wash is a pseudo-element of the main control. No `:has()`, no fallbacks, no ordering.                                                                                                                                  |
| 3   | A second row form remains             | Taken: `rowList` on the list, every pressable row named, file names fixed, busy and disabled stated, the complete table of lists.                                                                                                 |
| 4   | Long-press menu missed                | Taken: weighed in (f) and (g), gesture libraries named, the assumption marked, `TODO.md` item. No swipe stands.                                                                                                                   |
| 5   | Which accident un-eat fixes           | Taken: open question 1, and every case stated in (f). One line of copy changes (0.14).                                                                                                                                            |
| 6   | The mark's wash shape                 | Slice 1 instruction, property 4.                                                                                                                                                                                                  |
| 7   | Icons, legend, estimate, 320          | Slice 3 instructions. The catalogue glyph is now none (0.3), a vetoable default.                                                                                                                                                  |
| 8   | Two assistant strings                 | Slice 2's file list and grep test.                                                                                                                                                                                                |
| 9   | Overlaps                              | The shared-files table in (j), Risk 3.                                                                                                                                                                                            |
| 10  | Slice 5 waits                         | Slice 5 is in wave 1 and merges first.                                                                                                                                                                                            |
| 11  | Reset details                         | Slice 4 instructions and tests. Accessible name shortened.                                                                                                                                                                        |
| 12  | READMEs                               | (i) and each slice's docs.                                                                                                                                                                                                        |
| 13  | StateMark semantics                   | Kept as two named buttons, with the reason, and tests.                                                                                                                                                                            |
| 14  | Nits                                  | Proposal 2's claim reworded. The 0.14 row about rule 8 dropped with item 7's other text. FR-REC-11, FR-REC-12 and FR-AI-07 wording proposed in `TODO.md`. The bleed is set once on the popup. `Checkbox` carries `data-row-main`. |

No finding is disputed.

## Resolved defaults (architect, 2026-12-05, owner may veto)

- Kind is a glyph (0.1), on every item row (0.2), none for catalogue foods (0.3), the person replacing "Yours" (0.4), with its legend on the segments, the log sheet's headings and the entry sheet (0.15).
- A body press washes the whole row, a control's press only its 44 px shape (0.5).
- From `md` a page's rows bleed 12 px past the column. In a sheet or a card, to its edge (0.6).
- "Log a batch", "A batch of {name}", "Log" on the submit, "with changes" only while the batch differs (0.7, 0.8).
- Reset in the row's slot, putting back the whole recipe line (0.9, 0.10).
- No swipe, no long-press menu now (0.11). Un-eat on the check with Undo (0.12). Leave out stays two taps (0.13).
- "not marked eaten" on a past day (0.14).
- Tool names stay.
- Item 7 dropped, per the owner. Proposal 2 if he wants a cure.
- `TODO.md` holds: the written text and amount, the UI feedback defaults, the long-press menu, the log sheet's Eaten default, the requirement wording for FR-REC-11, FR-REC-12 and FR-AI-07, and the updated "as made" item.
